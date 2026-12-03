import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";
import { sendOrderConfirmationEmail, sendWholesalerDispatchEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const { paymentIntentId, guestEmail, productTitle, quantity, totalAmount, trackingNumber, shippingAddress } =
      await req.json();

    if (!paymentIntentId) {
      return NextResponse.json({ success: false, error: "Missing paymentIntentId" }, { status: 400 });
    }

    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json({ success: false, error: "Missing STRIPE_SECRET_KEY" }, { status: 500 });
    }

    const stripe = new Stripe(secretKey);
    const pi = await stripe.paymentIntents.retrieve(paymentIntentId);

    if (pi.status !== "succeeded") {
      return NextResponse.json(
        { success: false, error: `Payment not completed (status: ${pi.status})` },
        { status: 400 }
      );
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const adminSupabase =
      supabaseUrl && serviceKey ? createClient(supabaseUrl, serviceKey) : null;

    let order: any = null;

    if (adminSupabase) {
      // Idempotency check: only transition pending_settlement -> paid once so webhook + client never double-send
      const { data: updatedOrders } = await adminSupabase
        .from("orders")
        .update({
          payment_status: "paid",
          updated_at: new Date().toISOString(),
        })
        .eq("stripe_payment_intent_id", pi.id)
        .neq("payment_status", "paid")
        .select("*, products(id, title, sku, stock, wholesaler_id), shipments(tracking_number, label_url, carrier)");

      order = updatedOrders?.[0] || null;

      if (order?.product_id) {
        const prodRow = Array.isArray(order.products) ? order.products[0] : order.products;
        const currentStock = Number(prodRow?.stock ?? 0);
        const qtyOrdered = Math.max(1, Number(order.quantity || quantity || 1));
        if (currentStock > 0) {
          await adminSupabase
            .from("products")
            .update({ stock: Math.max(0, currentStock - qtyOrdered) })
            .eq("id", order.product_id);
        }
      }
    }

    const resolvedEmail =
      order?.guest_email ||
      guestEmail ||
      pi.receipt_email ||
      pi.metadata?.guest_email;

    let emailResult: any = { sent: false, reason: "No valid recipient email found" };
    if (resolvedEmail && String(resolvedEmail).includes("@") && (order || guestEmail)) {
      const shipment = Array.isArray(order?.shipments) ? order.shipments[0] : order?.shipments;
      const product = Array.isArray(order?.products) ? order.products[0] : order?.products;

      emailResult = await sendOrderConfirmationEmail({
        to: String(resolvedEmail).trim(),
        orderNumber:
          order?.order_number ||
          (order?.id ? String(order.id).slice(0, 8).toUpperCase() : pi.id.slice(-8).toUpperCase()),
        productTitle:
          product?.title ||
          productTitle ||
          pi.metadata?.productTitle ||
          "SupplyBridge Wholesale Order",
        quantity: Number(order?.quantity || quantity || pi.metadata?.quantity || 1),
        totalAmount: Number(order?.total_amount ?? totalAmount ?? pi.amount / 100),
        trackingNumber: shipment?.tracking_number || trackingNumber || pi.metadata?.trackingNumber || undefined,
        trackingUrl: shipment?.label_url || undefined,
        carrier: shipment?.carrier || "Shippo Multi-Carrier",
        shippingAddress: order?.shipping_address || shippingAddress || undefined,
      });
    }

    let wholesalerEmailResult = null;
    if (adminSupabase && order) {
      const prodRow = Array.isArray(order.products) ? order.products[0] : order.products;
      const shipment = Array.isArray(order.shipments) ? order.shipments[0] : order.shipments;
      const wholesalerId = order.wholesaler_id || prodRow?.wholesaler_id;
      if (wholesalerId) {
        const { data: whProfile } = await adminSupabase
          .from("profiles")
          .select("email")
          .eq("id", wholesalerId)
          .maybeSingle();
        if (whProfile?.email) {
          wholesalerEmailResult = await sendWholesalerDispatchEmail({
            to: whProfile.email,
            orderNumber: order.order_number || pi.id.slice(-8).toUpperCase(),
            productTitle: prodRow?.title || productTitle || "Wholesale SKU",
            sku: prodRow?.sku || undefined,
            quantity: Number(order.quantity || quantity || 1),
            wholesalePayout: Number(order.wholesale_cut || 0),
            trackingNumber: shipment?.tracking_number || trackingNumber || undefined,
            labelUrl: shipment?.label_url || undefined,
            carrier: shipment?.carrier || "Shippo Multi-Carrier",
            shippingAddress: order.shipping_address || shippingAddress || undefined,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      status: pi.status,
      emailSentTo: resolvedEmail || null,
      emailResult,
      wholesalerEmailResult,
    });
  } catch (err: any) {
    console.error("Order confirmation error:", err);
    return NextResponse.json({ success: false, error: err.message || "Confirmation failed" }, { status: 500 });
  }
}
