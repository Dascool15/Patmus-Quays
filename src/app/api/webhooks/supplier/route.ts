import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const event = await req.json();
    const { source, eventType, payload } = event;

    if (!source || !eventType) {
      return NextResponse.json(
        { error: "Missing source or eventType" },
        { status: 400 }
      );
    }

    const adminSupabase = createAdminSupabaseClient();

    if (eventType === "inventory.updated" && payload?.sku) {
      const { error } = await adminSupabase
        .from("products")
        .update({ stock: Number(payload.stock), updated_at: new Date().toISOString() })
        .eq("sku", payload.sku);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        received: true,
        action: "stock_synced",
        sku: payload.sku,
        newStock: payload.stock,
      });
    }

    if (eventType === "tracking.updated" && payload?.trackingNumber) {
      const { error } = await adminSupabase
        .from("shipments")
        .update({ status: payload.status, updated_at: new Date().toISOString() })
        .eq("tracking_number", payload.trackingNumber);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({
        received: true,
        action: "shipment_status_updated",
        trackingNumber: payload.trackingNumber,
        status: payload.status,
      });
    }

    return NextResponse.json({ received: true, eventType });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
