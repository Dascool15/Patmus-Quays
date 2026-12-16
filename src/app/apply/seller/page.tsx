"use client";
import React, { useState } from "react";
import Link from "next/link";
import { Store, TrendingUp, CheckCircle2, ArrowLeft, Truck, Wallet } from "lucide-react";

export default function SellerApplyPage() {
  const [form, setForm] = useState({
    storeName: "",
    salesChannel: "SupplyBridge Storefront",
    storeUrl: "",
    country: "United Kingdom",
    monthlyVolume: "1-50 orders/mo",
    categories: "",
    contactName: "",
    email: "",
    phone: "",
    notes: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/apply/seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Submission failed");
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
              <span className="text-[11px] text-[#C29545] font-medium">SupplyBridge Retailer Portal</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/" className="hidden md:inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white">
              <ArrowLeft className="w-3.5 h-3.5" /> Home
            </Link>
            <Link href="/login" className="text-xs bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 rounded-lg font-semibold">Seller Login</Link>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div className="bg-slate-900 text-white rounded-2xl p-8 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-emerald-600/30 text-emerald-300 border border-emerald-500/40">
              <Store className="w-3.5 h-3.5" /> Zero-Inventory B2B2C Retail Network
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40">
              £0 Onboarding &amp; Storefront Setup Fees
            </span>
          </div>
          <h1 className="text-3xl font-extrabold">Sell Verified Wholesale Stock Without Holding Inventory</h1>
          <p className="text-slate-300 text-sm max-w-2xl">
            Join for free with <strong>£0 onboarding fees</strong>. Curate verified UK &amp; global wholesale SKUs, set your own retail margins, and let supplier warehouses dispatch directly to your buyers with automated Shippo tracking and Stripe Connect payouts.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <TrendingUp className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span><strong>Custom Retail Margins:</strong> Control your retail pricing and preview net profit live.</span>
            </div>
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <Truck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span><strong>Hands-Free Fulfillment:</strong> Wholesalers ship directly with automated courier labels.</span>
            </div>
            <div className="bg-slate-800/80 p-3.5 rounded-xl border border-slate-700 flex items-start gap-2.5">
              <Wallet className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span><strong>Automated Split Payouts:</strong> Net retail profit routes straight to your Stripe account.</span>
            </div>
          </div>
        </div>

        {submitted ? (
          <div className="bg-white p-8 rounded-2xl border border-emerald-200 shadow-sm text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
            <h2 className="text-2xl font-bold text-slate-900">Retailer Partner Application Received</h2>
            <p className="text-sm text-slate-600 max-w-lg mx-auto">
              We sent a welcome guide to <strong>{form.email}</strong>. Create your Seller portal account now to browse wholesale catalogs, run margin simulations, and start curating listings.
            </p>
            <div className="pt-2 flex justify-center gap-3">
              <Link href="/signup" className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold">Create Retailer Account →</Link>
              <Link href="/shop" className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-5 py-2.5 rounded-xl text-sm font-semibold">Explore Live Storefront</Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="bg-white p-8 rounded-2xl border border-slate-200 shadow-sm space-y-5">
            <h2 className="text-xl font-bold text-slate-900">Retailer &amp; Creator Partner Intake</h2>
            {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Store or Brand Name *</label><input required value={form.storeName} onChange={(e) => setForm({ ...form, storeName: e.target.value })} placeholder="e.g., Apex Home & Tech" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Primary Sales Channel</label><select value={form.salesChannel} onChange={(e) => setForm({ ...form, salesChannel: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"><option value="SupplyBridge Storefront">SupplyBridge Storefront</option><option value="TikTok Shop">TikTok Shop</option><option value="eBay">eBay</option><option value="Shopify / WooCommerce">Shopify / WooCommerce</option><option value="Instagram / Social Commerce">Instagram / Social Commerce</option></select></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Existing Store / Social URL (Optional)</label><input value={form.storeUrl} onChange={(e) => setForm({ ...form, storeUrl: e.target.value })} placeholder="https://tiktok.com/@yourstore" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Operating Country</label><input value={form.country} onChange={(e) => setForm({ ...form, country: e.target.value })} placeholder="e.g., United Kingdom" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Your Name *</label><input required value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} placeholder="Full Name" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Email Address *</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@brand.com" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Estimated Monthly Volume</label><select value={form.monthlyVolume} onChange={(e) => setForm({ ...form, monthlyVolume: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"><option value="Launching new store">Launching new store</option><option value="1-50 orders/mo">1-50 orders/mo</option><option value="50-250 orders/mo">50-250 orders/mo</option><option value="250+ orders/mo">250+ orders/mo</option></select></div>
              <div><label className="block text-xs font-semibold text-slate-700 mb-1">Target Niches / Categories</label><input value={form.categories} onChange={(e) => setForm({ ...form, categories: e.target.value })} placeholder="e.g., Audio, Homeware, Fitness" className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
            </div>
            <div><label className="block text-xs font-semibold text-slate-700 mb-1">Tell us about your audience or storefront goals</label><textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Share how you plan to market products (TikTok, eBay, SEO, paid ads)..." className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" /></div>
            <button type="submit" disabled={submitting} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-sm disabled:opacity-50">{submitting ? "Submitting Retailer Application..." : "Apply to Sell on SupplyBridge"}</button>
          </form>
        )}
      </main>
    </div>
  );
}
