import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      storeName,
      salesChannel = "SupplyBridge Storefront",
      storeUrl = "",
      country = "United Kingdom",
      monthlyVolume = "1-50 orders/mo",
      categories = "",
      contactName,
      email,
      phone = "",
      notes = "",
    } = body;

    if (!storeName || !contactName || !email || !String(email).includes("@")) {
      return NextResponse.json(
        { success: false, error: "Store name, contact name, and a valid email are required." },
        { status: 400 }
      );
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const adminSupabase = createAdminSupabaseClient();
    const { data: existingProfile } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("email", normalizedEmail)
      .maybeSingle();

    if (existingProfile?.id) {
      await adminSupabase
        .from("profiles")
        .update({
          full_name: String(contactName).trim(),
          company_name: String(storeName).trim(),
          role: "seller",
        })
        .eq("id", existingProfile.id);
    } else {
      const { data: createdAuth } = await adminSupabase.auth.admin.createUser({
        email: normalizedEmail,
        email_confirm: true,
        user_metadata: {
          full_name: String(contactName).trim(),
          company_name: String(storeName).trim(),
          role: "seller",
        },
      });
      const newUserId = createdAuth?.user?.id;
      if (newUserId) {
        await adminSupabase.from("profiles").upsert({
          id: newUserId,
          email: normalizedEmail,
          full_name: String(contactName).trim(),
          company_name: String(storeName).trim(),
          role: "seller",
          kyb_verified: false,
        });
      }
    }

    const apiKey = process.env.RESEND_API_KEY;
    const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "").replace(/[\r\n\t]/g, "").replace(/^["']+|["']+$/g, "").trim();
    const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
    const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Partner Team <orders@updates.patmusquays.com>";
    const mdEmail = (process.env.ADMIN_NOTIFY_EMAIL || "orders@updates.patmusquays.com").trim();

    if (apiKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [String(email).trim()],
          subject: `Welcome to SupplyBridge — Retailer Partner Application (${storeName})`,
          html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"><div style="background:#0f172a;color:#fff;padding:20px 24px;"><h2 style="margin:0;font-size:18px;">SupplyBridge Retailer Partner Program</h2><p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Zero-Inventory B2B2C Storefront &amp; Automated Fulfillment</p></div><div style="padding:24px;"><p>Hi <strong>${contactName}</strong>,</p><p>We have received your retailer partner application for <strong>${storeName}</strong> (${salesChannel}).</p><p style="margin:16px 0;padding:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;font-size:13px;"><strong>Start Selling Immediately:</strong> <a href="https://www.patmusquays.co.uk/signup" style="color:#15803d;font-weight:bold;">Create your Retailer account</a> to browse verified wholesale SKUs, model margins, and connect Stripe Payouts.</p></div></div>`,
        }),
      }).catch(() => {});

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [mdEmail],
          subject: `New Retailer Application: ${storeName} (${salesChannel})`,
          html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;padding:24px;"><h2 style="margin-top:0;">New Retailer Partner Application</h2><ul style="font-size:14px;line-height:1.6;"><li><strong>Store / Brand:</strong> ${storeName}</li><li><strong>Primary Channel:</strong> ${salesChannel} ${storeUrl ? `(${storeUrl})` : ""}</li><li><strong>Country:</strong> ${country}</li><li><strong>Est. Volume:</strong> ${monthlyVolume}</li><li><strong>Target Categories:</strong> ${categories || "All categories"}</li><li><strong>Contact:</strong> ${contactName} (${email} / ${phone || "No phone"})</li><li><strong>Notes:</strong> ${notes || "None"}</li></ul><p><a href="https://www.patmusquays.co.uk/dashboard" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;">Open SupplyBridge Dashboard</a></p></div>`,
        }),
      }).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Application failed" }, { status: 500 });
  }
}
