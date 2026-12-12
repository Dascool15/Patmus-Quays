import Link from "next/link";
import { ArrowRight, Building2, Store, ShoppingBag, Truck, ShieldCheck } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3">
            <div className="bg-[#F5F4F0] px-2.5 py-1 rounded-lg border border-[#C29545]/60 shadow-sm flex items-center">
              <img
                src="/brand/patmus-quays-sig.png"
                alt="Patmus Quays"
                className="h-8 w-auto object-contain"
              />
            </div>
            <div className="hidden sm:block border-l border-slate-700 pl-3">
              <span className="font-bold text-base tracking-tight block leading-none">SupplyBridge</span>
              <span className="text-[11px] text-[#C29545] font-medium">by Patmus Quays Ltd</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/track" className="text-sm font-medium text-slate-300 hover:text-white px-2.5 py-2">Track Order</Link>
            <Link href="/apply/seller" className="text-sm font-semibold text-emerald-300 hover:text-emerald-200 px-2.5 py-2">Sell on SupplyBridge</Link>
            <Link
              href="/apply/wholesaler"
              className="hidden sm:inline-flex items-center gap-1.5 text-sm font-medium text-amber-300 hover:text-amber-200 px-3 py-2"
            >
              <Building2 className="w-4 h-4" />
              Become a Wholesaler
            </Link>
            <Link
              href="/login"
              className="text-sm font-medium text-slate-300 hover:text-white px-3 py-2"
            >
              Sign In
            </Link>
            <Link
              href="/signup"
              className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-16">
        <div className="text-center max-w-3xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold bg-blue-100 text-blue-800 px-3 py-1 rounded-full">
              <ShieldCheck className="w-4 h-4" />
              Connected B2B2C Commerce, Banking & Courier Infrastructure
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full">
              £0 Onboarding Fees • Free for Retailers &amp; Suppliers
            </span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold text-slate-900 tracking-tight">
            Connect Wholesalers, Sellers & Buyers on One Automated Rail
          </h1>
          <p className="text-lg text-slate-600">
            Bridge existing supplier ERPs and courier logistics with curated seller storefronts and instant multi-party split payouts via banks, remittance rails, and cards.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link
              href="/shop"
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3.5 rounded-xl flex items-center gap-2 shadow-sm"
            >
              Browse Public Storefront
              <ShoppingBag className="w-4 h-4" />
            </Link>
            <Link
              href="/signup"
              className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3.5 rounded-xl flex items-center gap-2 shadow-sm"
            >
              Create Business or Buyer Account
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/apply/wholesaler"
              className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold px-6 py-3.5 rounded-xl flex items-center gap-2 shadow-sm"
            >
              Apply as a Wholesaler
              <Building2 className="w-4 h-4" />
            </Link>
            <Link
              href="/dashboard"
              className="bg-white hover:bg-slate-100 text-slate-900 border border-slate-300 font-semibold px-6 py-3.5 rounded-xl"
            >
              Open Workspace
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              title: "Wholesalers",
              desc: "Sync existing SAP, Shopify, or warehouse APIs and receive automated wholesale settlements.",
              icon: Building2,
            },
            {
              title: "Sellers",
              desc: "Pick discounted wholesale SKUs, set retail margins, and launch a click-to-buy storefront.",
              icon: Store,
            },
            {
              title: "Customers",
              desc: "Enter delivery address and pay in one click via direct bank link, remittance, or card.",
              icon: ShoppingBag,
            },
            {
              title: "Logistics",
              desc: "Automated Shippo/DHL/FedEx waybills and live end-to-end delivery milestone updates.",
              icon: Truck,
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                {item.title === "Wholesalers" && (
                  <Link
                    href="/apply/wholesaler"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 pt-1"
                  >
                    Apply for KYB Onboarding →
                  </Link>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}
