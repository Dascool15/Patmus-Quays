import { NextRequest, NextResponse } from "next/server";
import { sendOrderConfirmationEmail } from "@/lib/email";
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
  }

  if (event.type === "payment_intent.succeeded" && supabaseAdmin) {
    const pi = event.data.object as Stripe.PaymentIntent;
    await supabaseAdmin
      .from("orders")
      .update({
        payment_status: "paid",
        updated_at: new Date().toISOString(),
      })
      .eq("stripe_payment_intent_id", pi.id);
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
  }

  if (event.type === "checkout.session.completed" && supabaseAdmin) {
    const session = event.data.object as Stripe.Checkout.Session;
    const orderId = session.metadata?.order_id;
    if (orderId) {
      await supabaseAdmin
        .from("orders")
        .update({
          payment_status: "paid",
          stripe_payment_intent_id: String(session.payment_intent || ""),
          updated_at: new Date().toISOString(),
        })
        .eq("id", orderId);
    }
  }

  return NextResponse.json({ received: true, type: event.type });
}
