import { NextRequest, NextResponse } from "next/server";
import { sendOrderConfirmationEmail } from "@/lib/email";
import Stripe from "stripe";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder", {
  apiVersion: "2024-10-28.acacia" as any,
});

export async function POST(req: NextRequest) {
  try {
    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const body = await req.json();
    const {
      productId,
      wholesalerId,
      sellerId,
      productTitle,
      quantity = 1,
      retailPrice,
      wholesalePrice,
      paymentMethod,
      deliveryAddress,
      carrier = "Shippo Multi-Carrier",
    } = body;

    // 1. Create Shippo Shipment & capture actual courier label rate first
    let trackingNumber = `TRK-${Math.floor(100000 + Math.random() * 900000)}`;
    let shippoShipmentId: string | null = null;
    let labelUrl: string | null = null;
    let shippoDebug: string | null = null;
    let resolvedCarrier: string = carrier;
    let labelCost = Number(process.env.DEFAULT_LABEL_COST_GBP || 3.6);
    const customerShippingFee = Number(process.env.CUSTOMER_SHIPPING_FEE_GBP || 4.5);

    if (process.env.SHIPPO_API_KEY && !process.env.SHIPPO_API_KEY.includes("...")) {
      const shippoRes = await fetch("https://api.goshippo.com/shipments/", {
        method: "POST",
        headers: {
          Authorization: `ShippoToken ${process.env.SHIPPO_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          address_from: {
            name: "Wholesale Dispatch Hub",
            street1: "Unit 4 Industrial Estate",
            city: "Birmingham",
            zip: "B1 1AA",
            country: "GB",
          },
          address_to: {
            name: deliveryAddress.fullName,
            street1: deliveryAddress.street1,
            city: deliveryAddress.city,
            zip: deliveryAddress.postalCode,
            country: deliveryAddress.countryCode || "GB",
          },
          parcels: [
            {
              length: "25",
              width: "20",
              height: "15",
              distance_unit: "cm",
              weight: "2",
              mass_unit: "kg",
            },
          ],
          async: false,
        }),
      });
      if (shippoRes.ok) {
        const shipmentData = await shippoRes.json();
        shippoShipmentId = shipmentData.object_id || null;
        const rates = Array.isArray(shipmentData.rates) ? shipmentData.rates : [];
        const rate = rates.find((r: any) => r.attributes?.includes("CHEAPEST")) || rates[0];
        if (rate?.amount) {
          labelCost = Number(Number(rate.amount).toFixed(2));
        }
        if (rate?.provider) {
          resolvedCarrier = [rate.provider, rate.servicelevel?.name].filter(Boolean).join(" ");
        }
        if (rate?.object_id) {
          const txRes = await fetch("https://api.goshippo.com/transactions/", {
            method: "POST",
            headers: {
              Authorization: `ShippoToken ${process.env.SHIPPO_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ rate: rate.object_id, label_file_type: "PDF", async: false }),
          });
          if (txRes.ok) {
            const tx = await txRes.json();
            if (tx.tracking_number) trackingNumber = tx.tracking_number;
            if (tx.label_url) labelUrl = tx.label_url;
            if (tx.status !== "SUCCESS") {
              shippoDebug = JSON.stringify(tx.messages || tx.status);
            }
          } else {
            shippoDebug = `transaction_http_${txRes.status}`;
          }
        } else {
          shippoDebug = JSON.stringify(shipmentData.messages || "no_rates_returned");
        }
      }
    }

    // 2. Calculate cash-positive multi-party splits (retaining label cost + platform fee)
    const itemSubtotal = Number((retailPrice * quantity).toFixed(2));
    const totalAmount = Number((itemSubtotal + customerShippingFee).toFixed(2));
    const wholesaleCut = Number((wholesalePrice * quantity).toFixed(2));
    const platformFeePercent = Number(process.env.PLATFORM_FEE_PERCENT || 8);
    const grossPlatformTake = Number((itemSubtotal * (platformFeePercent / 100)).toFixed(2));
    const shippingMargin = Number((customerShippingFee - labelCost).toFixed(2));
    const platformFee = Number((grossPlatformTake + Math.max(0, shippingMargin)).toFixed(2));
    const sellerMargin = Math.max(
      0,
      Number((totalAmount - wholesaleCut - labelCost - platformFee).toFixed(2))
    );

    const totalAmountCents = Math.round(totalAmount * 100);
    const wholesaleCutCents = Math.round(wholesaleCut * 100);
    const sellerMarginCents = Math.round(sellerMargin * 100);

    // 2. Create Stripe PaymentIntent
    const transferGroup = `ORD_${Date.now()}`;
    let paymentIntentId: string | null = null;
    let clientSecret: string | null = null;

    if (process.env.STRIPE_SECRET_KEY && !process.env.STRIPE_SECRET_KEY.includes("...")) {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: totalAmountCents,
        currency: "gbp",
        payment_method_types:
          paymentMethod === "bank_transfer" ? ["customer_balance"] : ["card"],
        transfer_group: transferGroup,
        metadata: {
          productTitle,
          quantity: String(quantity),
          wholesaleCutCents: String(wholesaleCutCents),
          sellerMarginCents: String(sellerMarginCents),
          trackingNumber,
        },
      });
      paymentIntentId = paymentIntent.id;
      clientSecret = paymentIntent.client_secret;
    }

    // 3. Persist Order & Shipment to Supabase with explicit diagnostics
    let savedOrder = null;
    let dbDebug: string | null = null;

    if (!user && !deliveryAddress?.email) {
      dbDebug = "Guest email required when not authenticated";
    } else if (!productId || !wholesalerId) {
      dbDebug = `Missing IDs (productId=${productId}, wholesalerId=${wholesalerId})`;
    } else if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      dbDebug = "Missing SUPABASE_SERVICE_ROLE_KEY";
    } else {
      const adminSupabase = createAdminSupabaseClient();
      const providerLabels: Record<string, string> = {
        bank_transfer: "Open Banking / Direct Bank Rail",
        remittance: "Wise Cross-Border Remittance",
        card: "Stripe Connect Split Card",
      };

      const { data: orderRow, error: orderError } = await adminSupabase
        .from("orders")
        .insert({
          customer_id: user ? user.id : null,
          guest_email: deliveryAddress?.email || user?.email || null,
          seller_id: sellerId || wholesalerId,
          wholesaler_id: wholesalerId,
          product_id: productId,
          quantity,
          total_amount: totalAmount,
          wholesale_cut: wholesaleCut,
          seller_margin: sellerMargin,
          platform_fee: platformFee,
          payment_method: paymentMethod,
          payment_provider: providerLabels[paymentMethod] || "Stripe Connect",
          payment_status: paymentMethod === "card" ? "pending_settlement" : "paid",
          stripe_payment_intent_id: paymentIntentId,
          transfer_group: transferGroup,
          shipping_address: deliveryAddress,
        })
        .select()
        .single();

      if (orderError) {
        console.error("Order insert failed:", orderError);
        dbDebug = `orders insert error: ${orderError.message}`;
      } else if (orderRow) {
        savedOrder = orderRow;
        const { error: shipError } = await adminSupabase.from("shipments").insert({
          order_id: orderRow.id,
          carrier: resolvedCarrier,
          shippo_shipment_id: shippoShipmentId,
          tracking_number: trackingNumber,
          label_url: labelUrl,
          status: "label_generated",
        });
        if (shipError) {
          console.error("Shipment insert failed:", shipError);
          dbDebug = `shipments insert error: ${shipError.message}`;
        }
      }
    }

    try {
      const buyerEmail = savedOrder?.guest_email || savedOrder?.email || savedOrder?.customer_email;
      if (buyerEmail && String(buyerEmail).includes("@")) {
        await sendOrderConfirmationEmail({
          to: String(buyerEmail).trim(),
          orderNumber:
            savedOrder?.order_number ||
            (savedOrder?.id ? String(savedOrder.id).slice(0, 8).toUpperCase() : Date.now().toString(36).toUpperCase()),
          productTitle: savedOrder?.product_title || productTitle || "SupplyBridge Order",
          quantity: Number(savedOrder?.quantity || quantity || 1),
          totalAmount: Number(savedOrder?.total_amount ?? totalAmount ?? 0),
          trackingNumber: savedOrder?.tracking_number || trackingNumber || undefined,
          trackingUrl: savedOrder?.tracking_url || labelUrl || undefined,
          carrier: savedOrder?.carrier || resolvedCarrier || "Shippo Multi-Carrier",
          shippingAddress: savedOrder?.shipping_address || undefined,
        });
      }
    } catch (mailErr) {
      console.error("Non-blocking checkout receipt error:", mailErr);
    }

    return NextResponse.json({
      success: true,
      order: savedOrder,
      dbDebug,
      transferGroup,
      trackingNumber,
      labelUrl,
      shippoDebug,
      clientSecret,
      publishableKey: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || process.env.STRIPE_PUBLISHABLE_KEY || null,
      splitBreakdown: {
        total: totalAmount,
        wholesalerPayout: wholesaleCut,
        sellerMargin,
        platformFee,
      },
    });
  } catch (error: any) {
return NextResponse.json(
      { success: false, error: error.message || "Checkout initialization failed" },
      { status: 500 }
    );
  }
}
