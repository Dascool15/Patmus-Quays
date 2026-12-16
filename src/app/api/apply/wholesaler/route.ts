import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/server";

async function verifyUkCompaniesHouse(companyNumber: string) {
  const apiKey = (process.env.COMPANIES_HOUSE_API_KEY || "").trim();
  const cleanNum = companyNumber.replace(/\s+/g, "").toUpperCase();
  if (!apiKey || !/^[A-Z0-9]{6,8}$/.test(cleanNum)) {
    return { checked: false, active: false, summary: "Manual UK KYB review queued" };
  }
  try {
    const auth = Buffer.from(`${apiKey}:`).toString("base64");
    const res = await fetch(`https://api.company-information.service.gov.uk/company/${encodeURIComponent(cleanNum)}`, {
      headers: { Authorization: `Basic ${auth}`, Accept: "application/json" },
    });
    if (!res.ok) {
      return { checked: true, active: false, summary: `Companies House lookup returned HTTP ${res.status} — queued for manual check` };
    }
    const data = await res.json();
    const isActive = data.company_status === "active";
    const addr = data.registered_office_address
      ? [data.registered_office_address.address_line_1, data.registered_office_address.locality, data.registered_office_address.postal_code].filter(Boolean).join(", ")
      : "Registered address on file";
    return {
      checked: true,
      active: isActive,
      officialName: data.company_name || "",
      status: data.company_status || "unknown",
      address: addr,
      summary: isActive
        ? `Verified Active on UK Companies House (${data.company_name} • ${addr})`
        : `Companies House Status: ${data.company_status} (Requires MD Review)`,
    };
  } catch {
    return { checked: false, active: false, summary: "Companies House API unreachable — queued for manual review" };
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      jurisdiction = "UK",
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

    const isUk = String(jurisdiction).toUpperCase() === "UK";
    const kybCheck = isUk && companiesHouseNumber
      ? await verifyUkCompaniesHouse(String(companiesHouseNumber))
      : { checked: false, active: false, summary: `Global KYB Review (${jurisdiction})` };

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
          company_name: String(companyName).trim(),
          role: "wholesaler",
          kyb_verified: false,
        })
        .eq("id", existingProfile.id);
    } else {
      const { data: createdAuth } = await adminSupabase.auth.admin.createUser({
        email: normalizedEmail,
        email_confirm: true,
        user_metadata: {
          full_name: String(contactName).trim(),
          company_name: String(companyName).trim(),
          role: "wholesaler",
        },
      });
      const newUserId = createdAuth?.user?.id;
      if (newUserId) {
        await adminSupabase.from("profiles").upsert({
          id: newUserId,
          email: normalizedEmail,
          full_name: String(contactName).trim(),
          company_name: String(companyName).trim(),
          role: "wholesaler",
          kyb_verified: false,
        });
      }
    }

    const apiKey = process.env.RESEND_API_KEY;
    const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "").replace(/[\r\n\t]/g, "").replace(/^["']+|["']+$/g, "").trim();
    const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
    const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Onboarding <orders@updates.patmusquays.com>";
    const mdEmail = (process.env.ADMIN_NOTIFY_EMAIL || "orders@updates.patmusquays.com").trim();

    if (apiKey) {
      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [String(email).trim()],
          subject: `Wholesaler Application Received — SupplyBridge (${companyName})`,
          html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;"><div style="background:#0f172a;color:#fff;padding:20px 24px;"><h2 style="margin:0;font-size:18px;">SupplyBridge Supplier Onboarding</h2><p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Jurisdiction: ${jurisdiction} • KYB Review Queued</p></div><div style="padding:24px;"><p>Hi <strong>${contactName}</strong>,</p><p>Thank you for applying to supply inventory on <strong>SupplyBridge</strong> on behalf of <strong>${companyName}</strong> (${jurisdiction}).</p><p>Our compliance team is reviewing your credentials (${companiesHouseNumber || "Pending Reg #"}) and dispatch hub (${warehouseLocation || "Primary Hub"}).</p><p style="margin:16px 0;padding:12px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;"><strong>Next Step:</strong> <a href="https://www.patmusquays.co.uk/signup">Create your Wholesaler account</a> now to stage your product feed using our Qwen AI Catalogue Builder while we complete KYB verification.</p></div></div>`,
        }),
      }).catch(() => {});

      await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromEmail,
          to: [mdEmail],
          subject: `New ${jurisdiction} Wholesaler Application: ${companyName}${kybCheck.active ? " [Companies House Active]" : ""}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;padding:24px;"><h2 style="margin-top:0;">New Wholesaler KYB Application (${jurisdiction})</h2><p style="padding:10px;background:${kybCheck.active ? "#f0fdf4" : "#fffbeb"};border:1px solid ${kybCheck.active ? "#bbf7d0" : "#fde68a"};border-radius:8px;font-size:13px;"><strong>Automated KYB Check:</strong> ${kybCheck.summary}</p><ul style="font-size:14px;line-height:1.6;"><li><strong>Company:</strong> ${companyName}</li><li><strong>Jurisdiction:</strong> ${jurisdiction}</li><li><strong>Registration / Entity #:</strong> ${companiesHouseNumber || "Not provided"}</li><li><strong>VAT / Tax / EORI #:</strong> ${vatNumber || "Not provided"}</li><li><strong>Contact:</strong> ${contactName} (${email} / ${phone || "No phone"})</li><li><strong>Warehouse Hub:</strong> ${warehouseLocation || "Not specified"}</li><li><strong>Categories &amp; SLA:</strong> ${categories || "General"} (${dispatchSla})</li><li><strong>Notes:</strong> ${catalogueNotes || "None"}</li></ul><p><a href="https://www.patmusquays.co.uk/dashboard" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;">Open Executive Governance Panel</a></p></div>`,
        }),
      }).catch(() => {});
    }

    return NextResponse.json({ success: true, kybCheck });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || "Application submission failed" }, { status: 500 });
  }
}
