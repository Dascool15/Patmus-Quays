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

    const [{ data: products, error }, { data: overrides }] = await Promise.all([
      supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .gt("stock", 0)
        .order("created_at", { ascending: false }),
      sellerId
        ? supabase.from("seller_storefronts").select("product_id, retail_price").eq("seller_id", sellerId)
        : Promise.resolve({ data: [] as any[] }),
    ]);

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    const priceMap = new Map<string, number>();
    for (const row of overrides || []) {
      if (row?.product_id && Number(row.retail_price) > 0) {
        priceMap.set(String(row.product_id), Number(row.retail_price));
      }
    }

    const headers = [
      "SKU",
      "Title",
      "Description",
      "Category",
      "Condition",
      "Price_GBP",
      "Wholesale_Cost_GBP",
      "Estimated_Profit_GBP",
      "Stock_Quantity",
      "Image_URL",
      "Product_URL",
      "Dispatch_Hub",
      "Dispatch_SLA",
    ];

    const lines = [headers.join(",")];

    for (const p of products || []) {
      const wholesale = Number(p.wholesale_price || 0);
      const retail = priceMap.get(String(p.id)) ?? Number(p.retail_price || p.msrp || (wholesale * 1.35).toFixed(2));
      const profit = Math.max(0, retail - wholesale).toFixed(2);
      const sku = p.sku || `SB-${String(p.id).slice(0, 8).toUpperCase()}`;
      const row = [
        sku,
        p.title || "SupplyBridge Verified Product",
        p.description || `${p.title} — Dispatched from verified UK/Global wholesale warehouse.`,
        p.category || "General Merchandise",
        "New",
        retail.toFixed(2),
        wholesale.toFixed(2),
        profit,
        Number(p.stock || 0),
        p.image_url || `${siteUrl}/opengraph-image`,
        `${siteUrl}/shop`,
        p.warehouse_location || "UK Central Hub",
        p.dispatch_sla || "24-48 hours",
      ].map(csvCell);
      lines.push(row.join(","));
    }

    return new NextResponse(lines.join("\r\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="supplybridge-tiktok-ebay-feed.csv"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "CSV export failed" }, { status: 500 });
  }
}
