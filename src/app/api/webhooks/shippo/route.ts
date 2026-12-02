import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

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
      .select("tracking_events")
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
    return NextResponse.json({ received: true, trackingNumber, status, eventCount: nextEvents.length });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
