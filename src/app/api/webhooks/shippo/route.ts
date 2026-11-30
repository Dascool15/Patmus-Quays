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
    const rawStatus = data?.tracking_status?.status;
    if (!trackingNumber || !rawStatus) return NextResponse.json({ received: true });

    const status = STATUS_MAP[rawStatus] || "in_transit";
    const adminSupabase = createAdminSupabaseClient();
    const { error } = await adminSupabase
      .from("shipments")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("tracking_number", trackingNumber);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ received: true, trackingNumber, status });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
