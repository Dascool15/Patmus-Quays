import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      companyName,
      companiesHouseNumber,
      vatNumber,
      contactName,
      email,
      phone,
      warehouseLocation,
      categories,
      dispatchSla = "24-48 hours",
      catalogueNotes,
    } = body;

    if (!companyName || !contactName || !email || !String(email).includes("@")) {
      return NextResponse.json(
        { success: false, error: "Company name, contact name, and valid email are required." },
        { status: 400 }
      );
    }

    const adminSupabase = createAdminSupabaseClient();

    // Check if user already has a profile; if so, attach company details for MD review
    const { data: existingProfile } = await adminSupabase
      .from("profiles")
      .select("id")
      .eq("email", String(email).trim().toLowerCase())
      .maybeSingle();

    if (existingProfile?.id) {
      await adminSupabase
        .from("profiles")
        .update({
          company_name: String(companyName).trim(),
          role: "wholesaler",
          kyb_verified: false,
        })
        .eq("id", existingProfile.id);
    }

    const apiKey = process.env.RESEND_API_KEY;
    const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "")
      .replace(/[\r\n\t]/g, "")
      .replace(/^["']+|["']+$/g, "")
      .trim();
    const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
    const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Onboarding <orders@updates.patmusquays.com>";
    const mdEmail = (process.env.ADMIN_NOTIFY_EMAIL || "orders@updates.patmusquays.com").trim();

    if (apiKey) {
      // Applicant confirmation
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [String(email).trim()],
          subject: `Wholesaler Application Received — SupplyBridge (${companyName})`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
              <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
                <h2 style="margin:0;font-size:18px;">SupplyBridge Supplier Onboarding</h2>
                <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">KYB &amp; Catalogue Review Queued</p>
              </div>
              <div style="padding:24px;">
                <p>Hi <strong>${contactName}</strong>,</p>
                <p>Thank you for applying to supply inventory on <strong>SupplyBridge</strong> on behalf of <strong>${companyName}</strong>.</p>
                <p>Our compliance team is reviewing your company credentials (${companiesHouseNumber || "Pending Reg #"}) and warehouse profile (${warehouseLocation || "UK Hub"}).</p>
                <p style="margin:16px 0;padding:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;">
                  <strong>Next Step:</strong> You can <a href="https://patmus-quays.vercel.app/signup">create your Wholesaler account</a> now to stage your product feed using our Qwen AI Catalogue Builder while we complete your KYB approval.
                </p>
              </div>
            </div>
          `,
        }),
      }).catch(() => {});

      // Managing Director alert
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [mdEmail],
          subject: `New Wholesaler Application: ${companyName} (${companiesHouseNumber || "No Reg #"})`,
          html: `
            <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;padding:24px;">
              <h2 style="margin-top:0;">New Wholesaler KYB Application</h2>
              <ul style="font-size:14px;line-height:1.6;">
                <li><strong>Company:</strong> ${companyName}</li>
                <li><strong>Companies House #:</strong> ${companiesHouseNumber || "Not provided"}</li>
                <li><strong>VAT #:</strong> ${vatNumber || "Not provided"}</li>
                <li><strong>Contact:</strong> ${contactName} (${email} / ${phone || "No phone"})</li>
                <li><strong>Warehouse Hub:</strong> ${warehouseLocation || "Not specified"}</li>
                <li><strong>Categories &amp; SLA:</strong> ${categories || "General"} (${dispatchSla})</li>
                <li><strong>Catalogue Notes:</strong> ${catalogueNotes || "None"}</li>
              </ul>
              <p><a href="https://patmus-quays.vercel.app/dashboard" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;">Open Executive Governance Panel</a></p>
            </div>
          `,
        }),
      }).catch(() => {});
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Application submission failed" },
      { status: 500 }
    );
  }
}
