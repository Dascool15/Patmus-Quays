import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder", {
  apiVersion: "2024-10-28.acacia" as any,
});

export async function POST(req: NextRequest) {
  const sig = req.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  let event: Stripe.Event;

  try {
    const rawBody = await req.text();
    event = webhookSecret && sig
      ? stripe.webhooks.constructEvent(rawBody, sig, webhookSecret)
      : (JSON.parse(rawBody) as Stripe.Event);
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }

  if (event.type === "payment_intent.succeeded") {
    const pi = event.data.object as Stripe.PaymentIntent;
    const adminSupabase = createAdminSupabaseClient();
    const { data: order } = await adminSupabase
      .from("orders")
      .select("id, order_number, wholesaler_id, seller_id, wholesale_cut, seller_margin, transfer_group")
      .eq("stripe_payment_intent_id", pi.id)
      .single();

    if (order) {
      await adminSupabase.from("orders").update({ payment_status: "paid" }).eq("id", order.id);
      const { data: profiles } = await adminSupabase
        .from("profiles")
        .select("id, stripe_connect_account_id")
        .in("id", [order.wholesaler_id, order.seller_id]);

      const whAcct = profiles?.find((p) => p.id === order.wholesaler_id)?.stripe_connect_account_id;
      const slAcct = profiles?.find((p) => p.id === order.seller_id)?.stripe_connect_account_id;
      const chargeId = typeof pi.latest_charge === "string" ? pi.latest_charge : undefined;

      if (whAcct && Number(order.wholesale_cut) > 0) {
        await stripe.transfers.create({
          amount: Math.round(Number(order.wholesale_cut) * 100),
          currency: "gbp",
          destination: whAcct,
          transfer_group: order.transfer_group || undefined,
          source_transaction: chargeId,
          metadata: { order_number: order.order_number, split_role: "wholesaler" },
        });
      }
      if (slAcct && Number(order.seller_margin) > 0 && slAcct !== whAcct) {
        await stripe.transfers.create({
          amount: Math.round(Number(order.seller_margin) * 100),
          currency: "gbp",
          destination: slAcct,
          transfer_group: order.transfer_group || undefined,
          source_transaction: chargeId,
          metadata: { order_number: order.order_number, split_role: "seller" },
        });
      }
    }
  }
  return NextResponse.json({ received: true });
}
