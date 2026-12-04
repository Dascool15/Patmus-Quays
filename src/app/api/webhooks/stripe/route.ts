import { NextRequest, NextResponse } from "next/server";
import { sendOrderConfirmationEmail } from "@/lib/email";
import { sendSlackAlert } from "@/lib/slack";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!secretKey) {
    return NextResponse.json({ error: "Missing STRIPE_SECRET_KEY" }, { status: 500 });
  }

  const stripe = new Stripe(secretKey);
  const rawBody = await req.text();
  const signature = req.headers.get("stripe-signature");

  let event: Stripe.Event;
  try {
    if (webhookSecret && signature) {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } else {
      event = JSON.parse(rawBody) as Stripe.Event;
    }
  } catch (err: any) {
    return NextResponse.json({ error: `Webhook signature verification failed: ${err.message}` }, { status: 400 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseAdmin =
    supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey) : null;

  if (event.type === "account.updated" && supabaseAdmin) {
    const acct = event.data.object as Stripe.Account;
    const isVerified = Boolean(acct.charges_enabled && acct.payouts_enabled);
    await supabaseAdmin
      .from("profiles")
      .update({ kyb_verified: isVerified, updated_at: new Date().toISOString() })
      .eq("stripe_connect_account_id", acct.id);

    if (isVerified) {
      await sendSlackAlert({
        emoji: ":white_check_mark:",
        title: "Supplier KYB Verified",
        fields: [
          { label: "Connect Account", value: acct.id },
          { label: "Email", value: acct.email || "N/A" },
        ],
        footer: "Stripe Connect • SupplyBridge Ops",
      });
    }
  }

  if (event.type === "payment_intent.succeeded" && supabaseAdmin) {
    const pi = event.data.object as Stripe.PaymentIntent;
    const { data: paidOrders } = await supabaseAdmin
      .from("orders")
      .update({
        payment_status: "paid",
        updated_at: new Date().toISOString(),
      })
      .eq("stripe_payment_intent_id", pi.id)
      .select("*, products(title), shipments(tracking_number, label_url, carrier)");

    const order = paidOrders?.[0];
    const buyerEmail =
      order?.guest_email ||
      order?.email ||
      order?.customer_email ||
      pi.receipt_email ||
      pi.metadata?.guest_email ||
      pi.metadata?.email;

    const shipment = Array.isArray(order?.shipments) ? order.shipments[0] : order?.shipments;
    const product = Array.isArray(order?.products) ? order.products[0] : order?.products;
    const orderNumber =
      order?.order_number ||
      (order?.id ? String(order.id).slice(0, 8).toUpperCase() : pi.id.slice(-8).toUpperCase());
    const productTitle =
      order?.product_title ||
      product?.title ||
      pi.metadata?.product_title ||
      "SupplyBridge Wholesale Order";
    const quantity = Number(order?.quantity || pi.metadata?.quantity || 1);
    const totalAmount = Number(order?.total_amount ?? pi.amount / 100);

    await sendSlackAlert({
      emoji: ":moneybag:",
      title: `New Paid Order #${orderNumber}`,
      fields: [
        { label: "Product", value: `${productTitle} (x${quantity})` },
        { label: "Amount", value: `£${totalAmount.toFixed(2)}` },
        { label: "Buyer", value: String(buyerEmail || "Guest") },
        { label: "Carrier", value: order?.carrier || shipment?.carrier || "Shippo Multi-Carrier" },
      ],
      footer: "Stripe PaymentIntent • SupplyBridge Ops",
    });

    if (buyerEmail && String(buyerEmail).includes("@")) {
      try {
        await sendOrderConfirmationEmail({
          to: String(buyerEmail).trim(),
          orderNumber,
          productTitle,
          quantity,
          totalAmount,
          trackingNumber: order?.tracking_number || shipment?.tracking_number || undefined,
          trackingUrl: order?.tracking_url || shipment?.label_url || undefined,
          carrier: order?.carrier || shipment?.carrier || "Shippo Multi-Carrier",
          shippingAddress: order?.shipping_address || pi.metadata?.shipping_address || undefined,
        });
      } catch (mailErr) {
        console.error("Webhook order confirmation email error:", mailErr);
      }
    }
  }

  if (event.type === "payment_intent.payment_failed" && supabaseAdmin) {
    const pi = event.data.object as Stripe.PaymentIntent;
    await supabaseAdmin
      .from("orders")
      .update({
        payment_status: "failed",
        updated_at: new Date().toISOString(),
      })
      .eq("stripe_payment_intent_id", pi.id);

    await sendSlackAlert({
      emoji: ":warning:",
      title: "Stripe Payment Failed",
      fields: [
        { label: "PaymentIntent", value: pi.id },
        { label: "Amount", value: `£${(pi.amount / 100).toFixed(2)}` },
        { label: "Reason", value: pi.last_payment_error?.message || "Card declined" },
      ],
      footer: "Stripe Webhook • SupplyBridge Ops",
    });
  }

  if (event.type === "checkout.session.completed" && supabaseAdmin) {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id;
    if (orderId) {
      const { data: paidOrders } = await supabaseAdmin
        .from("orders")
        .update({
          payment_status: "paid",
          stripe_payment_intent_id: String(session.payment_intent || ""),
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId)
        .select("*, products(title), shipments(tracking_number, label_url, carrier)");

      const order = paidOrders?.[0];
      const buyerEmail =
        order?.guest_email ||
        order?.email ||
        order?.customer_email ||
        session.customer_details?.email ||
        session.customer_email;

      const shipment = Array.isArray(order?.shipments) ? order.shipments[0] : order?.shipments;
      const product = Array.isArray(order?.products) ? order.products[0] : order?.products;
      const orderNumber =
        order?.order_number ||
        (order?.id ? String(order.id).slice(0, 8).toUpperCase() : orderId.slice(0, 8).toUpperCase());
      const productTitle = order?.product_title || product?.title || "SupplyBridge Wholesale Order";
      const quantity = Number(order?.quantity || 1);
      const totalAmount = Number(order?.total_amount ?? (session.amount_total ? session.amount_total / 100 : 0));

      await sendSlackAlert({
        emoji: ":moneybag:",
        title: `New Checkout Order #${orderNumber}`,
        fields: [
          { label: "Product", value: `${productTitle} (x${quantity})` },
          { label: "Amount", value: `£${totalAmount.toFixed(2)}` },
          { label: "Buyer", value: String(buyerEmail || "Guest") },
          { label: "Carrier", value: order?.carrier || shipment?.carrier || "Shippo Multi-Carrier" },
        ],
        footer: "Stripe Checkout • SupplyBridge Ops",
      });

      if (buyerEmail && String(buyerEmail).includes("@")) {
        try {
          await sendOrderConfirmationEmail({
            to: String(buyerEmail).trim(),
            orderNumber,
            productTitle,
            quantity,
            totalAmount,
            trackingNumber: order?.tracking_number || shipment?.tracking_number || undefined,
            trackingUrl: order?.tracking_url || shipment?.label_url || undefined,
            carrier: order?.carrier || shipment?.carrier || "Shippo Multi-Carrier",
            shippingAddress: order?.shipping_address || undefined,
          });
        } catch (mailErr) {
          console.error("Webhook checkout session email error:", mailErr);
        }
      }
    }
  }

  return NextResponse.json({ received: true, type: event.type });
}
