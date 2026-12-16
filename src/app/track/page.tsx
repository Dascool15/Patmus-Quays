"use client";
import React, { useState } from "react";
import Link from "next/link";
import { PackageSearch, Truck, CheckCircle2, Clock, MapPin, ArrowLeft, ShieldCheck, ExternalLink } from "lucide-react";

const MILESTONES = [
  { key: "pending_dispatch", label: "Order Confirmed" },
  { key: "label_generated", label: "Waybill Created" },
  { key: "in_transit", label: "In Transit" },
  { key: "delivered", label: "Delivered" },
];

export default function OrderTrackingPage() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/orders/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Order not found");
      setResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const st = result?.shipment?.status || "pending_dispatch";
  const stageIdx = st === "delivered" ? 3 : st === "in_transit" || st === "out_for_delivery" ? 2 : st === "label_generated" ? 1 : 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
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
              <span className="text-[11px] text-[#C29545] font-medium">SupplyBridge Parcel Tracking</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/shop" className="inline-flex items-center gap-1.5 text-xs text-slate-300 hover:text-white font-medium">
              <ArrowLeft className="w-3.5 h-3.5" /> Storefront
            </Link>
            <Link href="/" className="text-xs text-slate-300 hover:text-white font-medium">Home</Link>
          </div>
        </div>
      </header>
      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-12 space-y-8">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center mx-auto"><PackageSearch className="w-6 h-6" /></div>
          <h1 className="text-3xl font-extrabold text-slate-900">Track Your Order</h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">Enter your Order Number or Shippo Tracking Number and checkout email to view live courier milestones.</p>
        </div>
        <form onSubmit={handleLookup} className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Order or Tracking Number *</label>
              <input required value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g., ORD-1042 or TRK-482910" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Checkout Email Address *</label>
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm" />
            </div>
          </div>
          {error && <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">{error}</div>}
          <button type="submit" disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 rounded-xl text-sm disabled:opacity-50">{loading ? "Checking Live Carrier Scans..." : "Track Shipment"}</button>
        </form>
        {result && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-slate-900 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs uppercase tracking-wider text-slate-400 font-semibold">Order #{result.order.orderNumber}</span>
                <h2 className="text-lg font-bold mt-0.5">{result.order.productTitle} (×{result.order.quantity})</h2>
                <p className="text-xs text-slate-300 mt-1">Destination: {result.order.destinationCity} {result.order.destinationPostcode} • Paid £{result.order.totalAmount.toFixed(2)}</p>
              </div>
              <div className="text-left sm:text-right space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"><Truck className="w-3.5 h-3.5" />{result.shipment.carrier}</span>
                <div className="font-mono text-xs text-slate-200">{result.shipment.trackingNumber}</div>
              </div>
            </div>
            <div className="p-6 border-b border-slate-100 grid grid-cols-4 gap-2">
              {MILESTONES.map((m, idx) => (
                <div key={m.key} className="space-y-1.5">
                  <div className={`h-2 rounded-full ${idx <= stageIdx ? "bg-emerald-500" : "bg-slate-200"}`} />
                  <p className={`text-[11px] font-semibold ${idx <= stageIdx ? "text-slate-900" : "text-slate-400"}`}>{m.label}</p>
                </div>
              ))}
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">Shippo Courier Scan History</h3>
                {result.shipment.labelUrl && <a href={result.shipment.labelUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">Waybill Reference <ExternalLink className="w-3 h-3" /></a>}
              </div>
              <div className="space-y-4">
                {result.shipment.events.map((ev: any, idx: number) => (
                  <div key={idx} className="flex items-start gap-3 text-sm">
                    <div className="mt-0.5">{idx === 0 ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <Clock className="w-4 h-4 text-slate-400" />}</div>
                    <div className="flex-1">
                      <p className="font-semibold text-slate-900">{ev.details || ev.status}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-0.5">
                        {ev.location && <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3" /> {ev.location}</span>}
                        {ev.occurred_at && <span>{new Date(ev.occurred_at).toLocaleString("en-GB")}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400"><ShieldCheck className="w-4 h-4" /> Real-time Shippo &amp; SupplyBridge Fulfillment Telemetry</div>
      </main>
    </div>
  );
}
