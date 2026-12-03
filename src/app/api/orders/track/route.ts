import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

function mapShippoCarrierCode(carrierName: string): string {
  const c = (carrierName || "").toLowerCase();
  if (c.includes("royal mail")) return "royal_mail";
  if (c.includes("evri") || c.includes("hermes")) return "hermes_uk";
  if (c.includes("dpd")) return "dpd_uk";
  if (c.includes("dhl")) return "dhl_express";
  if (c.includes("ups")) return "ups";
  if (c.includes("fedex")) return "fedex";
  if (c.includes("yodel")) return "yodel";
  return "shippo";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawRef = String(body.reference || "").trim();
    const rawEmail = String(body.email || "").trim().toLowerCase();

    if (!rawRef || !rawEmail || !rawEmail.includes("@")) {
      return NextResponse.json(
        { success: false, error: "Enter both your order/tracking number and email." },
        { status: 400 }
      );
    }

    const adminSupabase = createAdminSupabaseClient();
    const needle = rawRef.replace(/^#/, "").trim().toLowerCase();

    const { data: orders, error: orderErr } = await adminSupabase
      .from("orders")
      .select("id, order_number, guest_email, quantity, total_amount, payment_status, shipping_address, created_at, products(title, sku, origin_warehouse)")
      .order("created_at", { ascending: false })
      .limit(100);

    if (orderErr) return NextResponse.json({ success: false, error: orderErr.message }, { status: 500 });

    const emailMatched = (orders || []).filter((o: any) => {
      const g = String(o.guest_email || "").trim().toLowerCase();
      const s = String(o.shipping_address?.email || "").trim().toLowerCase();
      return g === rawEmail || s === rawEmail;
    });

    if (emailMatched.length === 0) {
      return NextResponse.json({ success: false, error: "No orders found for that email address." }, { status: 404 });
    }

    const { data: shipments } = await adminSupabase
      .from("shipments")
      .select("*")
      .in("order_id", emailMatched.map((o: any) => o.id));

    const shipMap = new Map<string, any>();
    (shipments || []).forEach((s: any) => shipMap.set(s.order_id, s));

    const matched = emailMatched.find((o: any) => {
      const ship = shipMap.get(o.id);
      return (
        String(o.order_number || "").toLowerCase() === needle ||
        String(o.id || "").slice(0, 8).toLowerCase() === needle ||
        String(o.id || "").toLowerCase() === needle ||
        String(ship?.tracking_number || "").toLowerCase() === needle
      );
    });

    if (!matched) {
      return NextResponse.json({ success: false, error: "Order reference did not match records for this email." }, { status: 404 });
    }

    const shipment = shipMap.get(matched.id) || null;
    const prod = Array.isArray(matched.products) ? matched.products[0] : matched.products;
    let events: any[] = Array.isArray(shipment?.tracking_events) ? shipment.tracking_events : [];
    let liveStatus = shipment?.status || "pending_dispatch";

    const shippoKey = (process.env.SHIPPO_API_KEY || "").trim();
    if (shippoKey && !shippoKey.includes("...") && shipment?.tracking_number && !String(shipment.tracking_number).startsWith("TRK-")) {
      const slug = mapShippoCarrierCode(shipment.carrier || "");
      try {
        const res = await fetch(`https://api.goshippo.com/tracks/${encodeURIComponent(slug)}/${encodeURIComponent(shipment.tracking_number)}`, {
          headers: { Authorization: `ShippoToken ${shippoKey}`, "Content-Type": "application/json" },
        });
        if (res.ok) {
          const live = await res.json();
          if (Array.isArray(live.tracking_history) && live.tracking_history.length > 0) {
            events = live.tracking_history.map((h: any) => ({
              status: h.status || "TRANSIT",
              details: h.status_details || h.status || "Carrier scan recorded",
              location: h.location ? [h.location.city, h.location.country].filter(Boolean).join(", ") : null,
              occurred_at: h.status_date || new Date().toISOString(),
            }));
          }
          const st = live.tracking_status?.status;
          if (st === "DELIVERED") liveStatus = "delivered";
          else if (st === "TRANSIT") liveStatus = "in_transit";
          else if (st === "PRE_TRANSIT") liveStatus = "label_generated";
        }
      } catch {}
    }

    if (events.length === 0) {
      events = [{
        status: liveStatus.toUpperCase(),
        details: liveStatus === "label_generated" ? "Courier shipping label generated." : "Order confirmed at fulfillment warehouse.",
        location: prod?.origin_warehouse || "UK Fulfillment Hub",
        occurred_at: shipment?.created_at || matched.created_at,
      }];
    }

    return NextResponse.json({
      success: true,
      order: {
        orderNumber: matched.order_number || String(matched.id).slice(0, 8).toUpperCase(),
        productTitle: prod?.title || "SupplyBridge Order",
        quantity: matched.quantity,
        totalAmount: Number(matched.total_amount || 0),
        destinationCity: matched.shipping_address?.city || "",
        destinationPostcode: matched.shipping_address?.postalCode || "",
      },
      shipment: {
        carrier: shipment?.carrier || "Shippo Multi-Carrier",
        trackingNumber: shipment?.tracking_number || "Pending Allocation",
        status: liveStatus,
        labelUrl: shipment?.label_url || null,
        events,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Lookup failed" }, { status: 500 });
  }
}
