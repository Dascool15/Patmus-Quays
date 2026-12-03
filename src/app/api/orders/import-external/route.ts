import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";
import { sendWholesalerDispatchEmail } from "@/lib/email";

export async function POST(req: NextRequest) {
  try {
    const { sellerId, orders: rows } = await req.json();
    if (!Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json({ success: false, error: "No order rows provided." }, { status: 400 });
    }

    const adminSupabase = createAdminSupabaseClient();
    const { data: products, error: prodErr } = await adminSupabase
      .from("products")
      .select("id, sku, title, wholesale_price, retail_price, msrp, stock, wholesaler_id");

    if (prodErr) {
      return NextResponse.json({ success: false, error: prodErr.message }, { status: 500 });
    }

    const bySku = new Map<string, any>();
    for (const p of products || []) {
      if (p.sku) bySku.set(String(p.sku).trim().toUpperCase(), p);
      bySku.set(`SB-${String(p.id).slice(0, 8).toUpperCase()}`, p);
    }

    let imported = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const rawSku = String(r.sku || "").trim().toUpperCase();
      const prod = bySku.get(rawSku);
      if (!prod) {
        errors.push(`Row ${i + 1}: Unknown SKU "${r.sku || ""}"`);
        continue;
      }

      const qty = Math.max(1, Number(r.quantity || 1));
      const currentStock = Number(prod.stock || 0);
      if (currentStock < qty) {
        errors.push(`Row ${i + 1} (${rawSku}): Insufficient stock (${currentStock} left)`);
        continue;
      }

      const wholesaleUnit = Number(prod.wholesale_price || 0);
      const retailUnit = Number(r.retailPrice || prod.retail_price || prod.msrp || (wholesaleUnit * 1.35).toFixed(2));
      const totalAmount = Number((retailUnit * qty).toFixed(2));
      const wholesaleCut = Number((wholesaleUnit * qty).toFixed(2));
      const platformFee = Number((totalAmount * 0.05).toFixed(2));
      const sellerMargin = Number(Math.max(0, totalAmount - wholesaleCut - platformFee).toFixed(2));
      const channel = String(r.channel || "TikTok / eBay").trim();
      const extRef = String(r.externalOrderId || `EXT-${Date.now().toString().slice(-6)}-${i + 1}`).trim();
      const orderNumber = `${channel.slice(0, 3).toUpperCase()}-${extRef}`;

      const shippingAddress = {
        fullName: String(r.buyerName || "Marketplace Buyer").trim(),
        email: String(r.buyerEmail || "").trim(),
        street1: String(r.street1 || "").trim(),
        city: String(r.city || "").trim(),
        postalCode: String(r.postalCode || "").trim(),
        countryCode: String(r.countryCode || "GB").trim().toUpperCase(),
      };

      const { data: inserted, error: insErr } = await adminSupabase
        .from("orders")
        .insert({
          guest_email: shippingAddress.email || null,
          seller_id: sellerId || prod.wholesaler_id,
          wholesaler_id: prod.wholesaler_id,
          product_id: prod.id,
          quantity: qty,
          total_amount: totalAmount,
          wholesale_cut: wholesaleCut,
          seller_margin: sellerMargin,
          platform_fee: platformFee,
          payment_method: "external_marketplace",
          payment_provider: `${channel} External Sync`,
          payment_status: "paid",
          order_number: orderNumber,
          shipping_address: shippingAddress,
        })
        .select("id, order_number")
        .single();

      if (insErr) {
        errors.push(`Row ${i + 1} (${rawSku}): ${insErr.message}`);
        continue;
      }

      await adminSupabase
        .from("products")
        .update({ stock: Math.max(0, currentStock - qty) })
        .eq("id", prod.id);

      imported++;

      if (prod.wholesaler_id) {
        const { data: wh } = await adminSupabase
          .from("profiles")
          .select("email")
          .eq("id", prod.wholesaler_id)
          .maybeSingle();
        if (wh?.email) {
          await sendWholesalerDispatchEmail({
            to: wh.email,
            orderNumber: inserted?.order_number || orderNumber,
            productTitle: prod.title || rawSku,
            sku: prod.sku || rawSku,
            quantity: qty,
            wholesalePayout: wholesaleCut,
            shippingAddress: [shippingAddress.fullName, shippingAddress.street1, shippingAddress.city, shippingAddress.postalCode, shippingAddress.countryCode].filter(Boolean).join(", "),
          }).catch(() => {});
        }
      }
    }

    return NextResponse.json({ success: true, imported, failed: errors.length, errors });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "External import failed" }, { status: 500 });
  }
}
