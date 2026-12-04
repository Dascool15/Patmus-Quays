import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { sendCustomerTrackingEmail } from "@/lib/email";
import { sendSlackAlert } from "@/lib/slack";

function resolveOriginAddress(warehouse?: string) {
  const hub = (warehouse || "").toLowerCase();
  if (hub.includes("london")) {
    return {
      name: "London Fulfillment Hub",
      street1: "Unit 12 Docklands Park",
      city: "London",
      zip: "E16 1AA",
      country: "GB",
    };
  }
  if (hub.includes("manchester")) {
    return {
      name: "Manchester Logistics Hub",
      street1: "Trafford Park Way",
      city: "Manchester",
      zip: "M17 1AB",
      country: "GB",
    };
  }
  if (hub.includes("rotterdam")) {
    return {
      name: "Rotterdam Euro Hub",
      street1: "Wilhelminakade 173",
      city: "Rotterdam",
      zip: "3072 AP",
      country: "NL",
    };
  }
  return {
    name: warehouse || "Birmingham Wholesale Hub",
    street1: "Unit 4 Industrial Estate",
    city: "Birmingham",
    zip: "B1 1AA",
    country: "GB",
  };
}

export async function POST(req: NextRequest) {
  try {
    const { orderId } = await req.json();
    if (!orderId) {
      return NextResponse.json({ success: false, error: "orderId is required" }, { status: 400 });
    }

    const shippoKey = (process.env.SHIPPO_API_KEY || "").trim();
    if (!shippoKey || shippoKey.includes("...")) {
      return NextResponse.json(
        { success: false, error: "SHIPPO_API_KEY is not configured in environment variables." },
        { status: 503 }
      );
    }

    const adminSupabase = createAdminSupabaseClient();
    const { data: order, error: orderErr } = await adminSupabase
      .from("orders")
      .select("*, products(title, origin_warehouse)")
      .eq("id", orderId)
      .single();

    if (orderErr || !order) {
      return NextResponse.json(
        { success: false, error: orderErr?.message || "Order not found" },
        { status: 404 }
      );
    }

    const prod = Array.isArray(order.products) ? order.products[0] : order.products;
    const addr = order.shipping_address || {};
    const addressFrom = resolveOriginAddress(prod?.origin_warehouse);
    const addressTo = {
      name: addr.fullName || "SupplyBridge Customer",
      street1: addr.street1 || "10 Downing Street",
      city: addr.city || "London",
      zip: addr.postalCode || "SW1A 2AA",
      country: addr.countryCode || "GB",
      email: addr.email || order.guest_email || undefined,
      phone: addr.phone || undefined,
    };

    const shippoRes = await fetch("https://api.goshippo.com/shipments/", {
      method: "POST",
      headers: {
        Authorization: `ShippoToken ${shippoKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        address_from: addressFrom,
        address_to: addressTo,
        parcels: [
          {
            length: "25",
            width: "20",
            height: "15",
            distance_unit: "cm",
            weight: String(Math.max(1, Number(order.quantity || 1) * 1.5)),
            mass_unit: "kg",
          },
        ],
        async: false,
      }),
    });

    if (!shippoRes.ok) {
      const errText = await shippoRes.text();
      return NextResponse.json(
        { success: false, error: `Shippo shipment error (${shippoRes.status}): ${errText}` },
        { status: 502 }
      );
    }

    const shipmentData = await shippoRes.json();
    const rates = Array.isArray(shipmentData.rates) ? shipmentData.rates : [];
    const rate = rates.find((r: any) => r.attributes?.includes("CHEAPEST")) || rates[0];

    if (!rate?.object_id) {
      return NextResponse.json(
        {
          success: false,
          error: "Shippo returned no purchasable courier rates for this address pair.",
          messages: shipmentData.messages || [],
        },
        { status: 422 }
      );
    }

    const txRes = await fetch("https://api.goshippo.com/transactions/", {
      method: "POST",
      headers: {
        Authorization: `ShippoToken ${shippoKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rate: rate.object_id,
        label_file_type: "PDF",
        async: false,
      }),
    });

    const tx = await txRes.json();
    if (!txRes.ok || tx.status !== "SUCCESS") {
      return NextResponse.json(
        {
          success: false,
          error: "Shippo label purchase failed",
          messages: tx.messages || tx,
        },
        { status: 502 }
      );
    }

    const resolvedCarrier = [rate.provider, rate.servicelevel?.name].filter(Boolean).join(" ") || "Shippo Carrier";
    const trackingNumber = tx.tracking_number;
    const labelUrl = tx.label_url;

    const { data: existingShip } = await adminSupabase
      .from("shipments")
      .select("id")
      .eq("order_id", order.id)
      .maybeSingle();

    if (existingShip?.id) {
      await adminSupabase
        .from("shipments")
        .update({
          carrier: resolvedCarrier,
          shippo_shipment_id: shipmentData.object_id || null,
          tracking_number: trackingNumber,
          label_url: labelUrl,
          status: "label_generated",
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingShip.id);
    } else {
      await adminSupabase.from("shipments").insert({
        order_id: order.id,
        carrier: resolvedCarrier,
        shippo_shipment_id: shipmentData.object_id || null,
        tracking_number: trackingNumber,
        label_url: labelUrl,
        status: "label_generated",
      });
    }

    // Resolve customer email and send automated tracking notification
    let customerEmail = order.guest_email || addr.email || null;
    if (!customerEmail && order.customer_id) {
      const { data: custProfile } = await adminSupabase
        .from("profiles")
        .select("email")
        .eq("id", order.customer_id)
        .maybeSingle();
      customerEmail = custProfile?.email || null;
    }

    const formattedAddress = [addr.street1, addr.city, addr.postalCode, addr.countryCode]
      .filter(Boolean)
      .join(", ");

    let trackingEmailResult: any = { sent: false, reason: "No customer email on order" };
    if (customerEmail && String(customerEmail).includes("@")) {
      trackingEmailResult = await sendCustomerTrackingEmail({
        to: String(customerEmail).trim(),
        orderNumber: order.order_number || String(order.id).slice(0, 8).toUpperCase(),
        productTitle: prod?.title || "SupplyBridge Order",
        quantity: Number(order.quantity || 1),
        carrier: resolvedCarrier,
        trackingNumber,
        trackingUrl: labelUrl || undefined,
        shippingAddress: formattedAddress || undefined,
      });
    }

    await sendSlackAlert({
      emoji: ":label:",
      title: `Shipping Label Purchased #${order.order_number || String(order.id).slice(0, 8).toUpperCase()}`,
      fields: [
        { label: "Product", value: `${prod?.title || "SupplyBridge Order"} (x${Number(order.quantity || 1)})` },
        { label: "Carrier", value: resolvedCarrier },
        { label: "Tracking", value: trackingNumber },
        { label: "Rate", value: `${rate.currency || "GBP"} ${rate.amount}` },
      ],
      footer: "Shippo Label API • SupplyBridge Ops",
    });

    return NextResponse.json({
      success: true,
      carrier: resolvedCarrier,
      trackingNumber,
      labelUrl,
      rateAmount: rate.amount,
      currency: rate.currency || "GBP",
      customerEmailSentTo: trackingEmailResult.sent ? customerEmail : null,
      trackingEmailResult,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Failed to generate Shippo label" },
      { status: 500 }
    );
  }
}
