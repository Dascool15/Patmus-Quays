"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Building2, ShieldCheck, CheckCircle2, ArrowLeft, Truck, Sparkles, Globe2 } from "lucide-react";

const JURISDICTION_META: Record<string, { regLabel: string; regPlaceholder: string; taxLabel: string; taxPlaceholder: string; hint: string }> = {
  UK: {
    regLabel: "Companies House Number *",
    regPlaceholder: "e.g., 12345678",
    taxLabel: "UK VAT Number",
    taxPlaceholder: "e.g., GB123456789",
    hint: "UK entities undergo automated Companies House status checks when available.",
  },
  EU: {
    regLabel: "National Trade Registry / Company # *",
    regPlaceholder: "e.g., HRB 123456 or KVK 12345678",
    taxLabel: "EU VAT / EORI Number",
    taxPlaceholder: "e.g., DE123456789 or NL123456789B01",
    hint: "EU suppliers onboard with valid EU VAT/EORI and Stripe Connect cross-border settlement.",
  },
  US: {
    regLabel: "State Entity / Registration # *",
    regPlaceholder: "e.g., DE-7654321",
    taxLabel: "US Federal EIN",
    taxPlaceholder: "e.g., 12-3456789",
    hint: "US wholesalers settle in GBP/USD via Stripe Connect with international carrier waybills.",
  },
  INTL: {
    regLabel: "National Business Registration # *",
    regPlaceholder: "Local corporate registration ID",
    taxLabel: "Tax ID / Customs EORI",
    taxPlaceholder: "Local tax or export ID",
    hint: "International suppliers are verified via manual KYB compliance review without UK restrictions.",
  },
};

export default function WholesalerApplyPage() {
  const [form, setForm] = useState({
    jurisdiction: "UK",
    companyName: "",
    companiesHouseNumber: "",
    vatNumber: "",
    contactName: "",
    email: "",
    phone: "",
    warehouseLocation: "Birmingham Hub #2",
    categories: "",
    dispatchSla: "24-48 hours",
    catalogueNotes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [kybSummary, setKybSummary] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const meta = JURISDICTION_META[form.jurisdiction] || JURISDICTION_META.UK;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/apply/wholesaler", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Submission failed");
      setKybSummary(data.kybCheck?.summary || null);
      setSubmitted(true);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="bg-[#F5F4F0] px-2.5 py-1 rounded-lg border border-[#C29545]/60 shadow-sm flex items-center">
              <img
                src="/brand/patmus-quays-sig.png"
                alt="Patmus Quays"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="hidden sm:block border-l border-slate-700 pl-3">
              <span className="font-bold text-base tracking-tight block leading-none">Patmus Quays</span>
              <span className="text-[11px] text-[#C29545] font-medium">SupplyBridge Wholesaler Portal</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/" className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white">
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
            <Link href="/login" className="text-xs bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg font-semibold">Partner Login</Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div className="bg-slate-900 text-white rounded-2xl p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-blue-600/30 text-blue-300 border border-blue-500/40">
              <Building2 className="w-3.5 h-3.5" /> Verified UK &amp; Global Supplier Network
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
              £0 Onboarding &amp; Catalogue Listing Fees
            </span>
          </div>
          <h1 className="text-3xl font-extrabold">Supply Your Wholesale Stock to Active Retailers</h1>
          <p className="text-slate-300 text-sm max-w-2xl">
            Open to UK, EU, US, and international wholesalers with <strong>£0 onboarding fees</strong> and zero catalogue upload charges. Convert raw price sheets via our Qwen AI Catalogue Builder, receive automated Shippo dispatch waybills, and get paid via Stripe Connect split settlements.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span><strong>AI Feed Ingestion:</strong> Convert raw CSVs or PDFs into live SKUs in seconds.</span>
            </div>
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Direct Hub Dispatch:</strong> Ship from UK or international warehouses with pre-linked labels.</span>
            </div>
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Jurisdiction-Aware KYB:</strong> Fast-track UK Companies House or global tax verification.</span>
            </div>
          </div>
        </div>

        {submitted ? (
          <div className="bg-white p-8 rounded-2xl border border-emerald-200 shadow-sm text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-2xl font-bold text-slate-900">Application Submitted for KYB Review</h2>
            {kybSummary && <div className="inline-block px-3.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">{kybSummary}</div>}
            <p className="text-sm text-slate-600 max-w-lg mx-auto">We have sent a confirmation email to <strong>{form.email}</strong> and notified our Managing Director team. Create your Wholesaler portal account now to stage your initial catalogue.</p>
            <div className="pt-2 flex justify-center gap-3">
              <Link href="/signup" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold">Create Wholesaler Account →</Link>
              <Link href="/shop" className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-5 py-2.5 rounded-xl text-sm font-semibold">Browse Live Storefront</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-slate-900">Supplier KYB &amp; Warehouse Intake Form</h2>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500"><Globe2 className="w-4 h-4 text-blue-600" /> UK &amp; Cross-Border Entities Welcome</span>
            </div>
            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <label className="block text-xs font-bold text-slate-700">Registration Country / Jurisdiction *</label>
              <select value={form.jurisdiction} onChange={(e) => setForm({ ...form, jurisdiction: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white font-medium">
                <option value="UK">United Kingdom (Companies House)</option>
                <option value="EU">European Union (EU Member State)</option>
                <option value="US">United States (US Entity / EIN)</option>
                <option value="INTL">International / Rest of World</option>
              </select>
              <p className="text-[11px] text-slate-500">{meta.hint}</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Registered Company Name *</label><input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="e.g., Midlands Trade Distribution Ltd" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">{meta.regLabel}</label><input required value={form.companiesHouseNumber} onChange={(e) => setForm({ ...form, companiesHouseNumber: e.target.value })} placeholder={meta.regPlaceholder} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">{meta.taxLabel}</label><input value={form.vatNumber} onChange={(e) => setForm({ ...form, vatNumber: e.target.value })} placeholder={meta.taxPlaceholder} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Primary Dispatch Warehouse &amp; Country</label><input value={form.warehouseLocation} onChange={(e) => setForm({ ...form, warehouseLocation: e.target.value })} placeholder="e.g., Birmingham Hub #2, UK or Rotterdam, NL" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Primary Contact Name *</label><input required value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder="Full Name" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Business Email *</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="ops@supplier.com" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Telephone</label><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+44 7700 900000" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Dispatch SLA</label><select value={form.dispatchSla} onChange={(e) => setForm({ ...form, dispatchSla: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"><option value="Same-day (cut-off 2pm)">Same-day (cut-off 2pm)</option><option value="24-48 hours">24-48 hours</option><option value="48-72 hours">48-72 hours</option></select></div>
            </div>
            <div><label className="block text-xs font-semibold text-slate-700 mb-1">Product Categories &amp; Compliance Notes (UKCA/CE, Brand Authorization)</label><textarea rows={3} value={form.catalogueNotes} onChange={(e) => setForm({ ...form, catalogueNotes: e.target.value })} placeholder="Describe your SKU count, main categories, and compliance certifications..." className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
            <button type="submit" disabled={submitting} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-50">{submitting ? "Verifying & Submitting Application..." : "Submit Wholesaler Application for KYB Review"}</button>
          </form>
        )}
      </main>
    </div>
  );
}
