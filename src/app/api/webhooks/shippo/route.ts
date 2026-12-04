import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { sendCustomerTrackingEmail } from "@/lib/email";
import { sendSlackAlert } from "@/lib/slack";

const STATUS_MAP: Record<string, string> = {
  PRE_TRANSIT: "label_generated",
  TRANSIT: "in_transit",
  DELIVERED: "delivered",
  RETURNED: "exception",
  FAILURE: "exception",
};

export async function POST(req: NextRequest) {
  try {
    const payload = await req.json();
    const data = payload?.data || payload;
    const trackingNumber = data?.tracking_number;
    const trackingStatus = data?.tracking_status;
    const rawStatus = trackingStatus?.status;
    if (!trackingNumber || !rawStatus) {
      return NextResponse.json({ received: true, ignored: "missing_tracking_or_status" });
    }

    const status = STATUS_MAP[rawStatus] || "in_transit";
    const adminSupabase = createAdminSupabaseClient();

    const { data: existing } = await adminSupabase
      .from("shipments")
      .select("order_id, carrier, label_url, status, tracking_events")
      .eq("tracking_number", trackingNumber)
      .maybeSingle();

    const prevEvents = Array.isArray(existing?.tracking_events) ? existing.tracking_events : [];
    const nextEvents = [
      ...prevEvents,
      {
        status: rawStatus,
        mapped_status: status,
        details: trackingStatus?.status_details || "",
        location: trackingStatus?.location || null,
        occurred_at: trackingStatus?.status_date || new Date().toISOString(),
      },
    ];

    const { error } = await adminSupabase
      .from("shipments")
      .update({
        status,
        tracking_events: nextEvents,
        ...(status === "delivered" ? { delivered_at: new Date().toISOString() } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("tracking_number", trackingNumber);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let buyerEmailSentTo: string | null = null;
    const shouldNotifyDispatch =
      status === "in_transit" &&
      existing?.status !== "in_transit" &&
      existing?.status !== "delivered" &&
      existing?.order_id;

    if (shouldNotifyDispatch) {
      const { data: order } = await adminSupabase
        .from("orders")
        .select("id, order_number, quantity, guest_email, customer_id, shipping_address, products(title)")
        .eq("id", existing.order_id)
        .maybeSingle();

      if (order) {
        const addr = (order.shipping_address || {}) as Record<string, any>;
        let customerEmail = order.guest_email || addr.email || null;
        if (!customerEmail && order.customer_id) {
          const { data: custProfile } = await adminSupabase
            .from("profiles")
            .select("email")
            .eq("id", order.customer_id)
            .maybeSingle();
          customerEmail = custProfile?.email || null;
        }

        if (customerEmail && String(customerEmail).includes("@")) {
          const prod = Array.isArray(order.products) ? order.products[0] : order.products;
          const formattedAddress = [addr.street1, addr.city, addr.postalCode, addr.countryCode]
            .filter(Boolean)
            .join(", ");

          const emailRes = await sendCustomerTrackingEmail({
            to: String(customerEmail).trim(),
            orderNumber: order.order_number || String(order.id).slice(0, 8).toUpperCase(),
            productTitle: prod?.title || "SupplyBridge Order",
            quantity: Number(order.quantity || 1),
            carrier: existing.carrier || data?.carrier || "Shippo Carrier",
            trackingNumber,
            trackingUrl: existing.label_url || undefined,
            shippingAddress: formattedAddress || undefined,
          });
          if (emailRes?.sent) buyerEmailSentTo = String(customerEmail).trim();
        }
      }
    }

    if (["in_transit", "delivered", "exception"].includes(status)) {
      const emojiMap: Record<string, string> = {
        in_transit: ":truck:",
        delivered: ":package:",
        exception: ":rotating_light:",
      };
      const titleMap: Record<string, string> = {
        in_transit: "Shipment Dispatched (In Transit)",
        delivered: "Shipment Delivered",
        exception: "Shipment Delivery Exception",
      };
      await sendSlackAlert({
        emoji: emojiMap[status] || ":truck:",
        title: titleMap[status] || `Shipment Update: ${status}`,
        fields: [
          { label: "Tracking", value: trackingNumber },
          { label: "Carrier", value: existing?.carrier || data?.carrier || "Shippo Carrier" },
          { label: "Details", value: trackingStatus?.status_details || rawStatus },
        ],
        footer: "Shippo Webhook • SupplyBridge Ops",
      });
    }

    return NextResponse.json({
      received: true,
      trackingNumber,
      status,
      eventCount: nextEvents.length,
      buyerEmailSentTo,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
