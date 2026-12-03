import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

function csvCell(val: unknown): string {
  const s = val == null ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(req: NextRequest) {
  try {
    const sellerId = req.nextUrl.searchParams.get("sellerId") || "";
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://patmus-quays.vercel.app").replace(/\/$/, "");
    const supabase = createAdminSupabaseClient();

    let query = supabase
      .from("orders")
      .select("id, order_number, seller_id, quantity, payment_provider, shipping_address, created_at, products(title, sku), shipments(carrier, tracking_number, label_url, status, updated_at)")
      .order("created_at", { ascending: false });

    if (sellerId) {
      query = query.eq("seller_id", sellerId);
    }

    const { data: orders, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const headers = [
      "External_Order_ID",
      "SupplyBridge_Order_Number",
      "Channel",
      "SKU",
      "Product_Title",
      "Quantity",
      "Buyer_Name",
      "Postal_Code",
      "Carrier",
      "Tracking_Number",
      "Shipment_Status",
      "Tracking_URL",
      "Order_Date",
    ];

    const lines = [headers.join(",")];

    for (const o of orders || []) {
      const ship = Array.isArray(o.shipments) ? o.shipments[0] : o.shipments;
      const prod = Array.isArray(o.products) ? o.products[0] : o.products;
      const addr = (o.shipping_address || {}) as Record<string, any>;
      const rawOrderNum = String(o.order_number || String(o.id).slice(0, 8).toUpperCase());
      const extOrderId = rawOrderNum.replace(/^[A-Z]{3}-/, "");
      const channel = String(o.payment_provider || "SupplyBridge").replace(/\s+External Sync$/i, "");
      const trackingNum = ship?.tracking_number || "";
      const trackingUrl = ship?.label_url || (trackingNum ? `${siteUrl}/track?tracking=${encodeURIComponent(trackingNum)}` : "");

      const row = [
        extOrderId,
        rawOrderNum,
        channel,
        prod?.sku || "",
        prod?.title || "SupplyBridge Product",
        Number(o.quantity || 1),
        addr.fullName || "",
        addr.postalCode || "",
        ship?.carrier || "Shippo Multi-Carrier",
        trackingNum,
        ship?.status || (trackingNum ? "label_created" : "awaiting_dispatch"),
        trackingUrl,
        o.created_at ? new Date(o.created_at).toISOString().slice(0, 10) : "",
      ].map(csvCell);

      lines.push(row.join(","));
    }

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="supplybridge-dispatch-tracking.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Tracking export failed" }, { status: 500 });
  }
}
