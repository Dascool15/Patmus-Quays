"use client";

import React, { useState, useEffect } from "react";
import { Calculator, ChevronDown, ChevronUp, AlertTriangle, CheckCircle2 } from "lucide-react";

interface ProductOption {
  id: string;
  sku: string;
  title: string;
  wholesalePrice: number;
  retailPrice?: number;
  msrp: number;
}

export default function MarginSplitSimulator({
  products = [],
  perspective = "seller",
}: {
  products?: ProductOption[];
  perspective?: "wholesaler" | "seller";
}) {
  const [open, setOpen] = useState(false);
  const [selectedSkuId, setSelectedSkuId] = useState<string>("");
  const [wholesalePrice, setWholesalePrice] = useState<number>(24.0);
  const [retailPrice, setRetailPrice] = useState<number>(39.99);
  const [quantity, setQuantity] = useState<number>(2);
  const [platformFeePercent, setPlatformFeePercent] = useState<number>(8);
  const [customerShippingFee, setCustomerShippingFee] = useState<number>(4.5);
  const [shippoLabelCost, setShippoLabelCost] = useState<number>(3.6);

  useEffect(() => {
    if (!selectedSkuId && products.length > 0) {
      const first = products[0];
      setSelectedSkuId(first.id);
      setWholesalePrice(Number(first.wholesalePrice || 24));
      setRetailPrice(Number(first.retailPrice || first.msrp || 39.99));
    }
  }, [products, selectedSkuId]);

  const handleSelectProduct = (id: string) => {
    setSelectedSkuId(id);
    const found = products.find((p) => p.id === id);
    if (found) {
      setWholesalePrice(Number(found.wholesalePrice || 0));
      setRetailPrice(Number(found.retailPrice || found.msrp || 0));
    }
  };

  // Exact /api/checkout split math
  const itemSubtotal = Number((retailPrice * quantity).toFixed(2));
  const totalCollected = Number((itemSubtotal + customerShippingFee).toFixed(2));
  const wholesalerPayout = Number((wholesalePrice * quantity).toFixed(2));
  const grossPlatformTake = Number((itemSubtotal * (platformFeePercent / 100)).toFixed(2));
  const shippingMargin = Number((customerShippingFee - shippoLabelCost).toFixed(2));
  const platformFee = Number((grossPlatformTake + Math.max(0, shippingMargin)).toFixed(2));
  const rawRetailerMargin = Number(
    (totalCollected - wholesalerPayout - shippoLabelCost - platformFee).toFixed(2)
  );
  const retailerMargin = Math.max(0, rawRetailerMargin);
  const shortfall = rawRetailerMargin < 0 ? Math.abs(rawRetailerMargin) : 0;

  const retailerNetPct = itemSubtotal > 0 ? ((retailerMargin / itemSubtotal) * 100).toFixed(1) : "0.0";
  const denom = Math.max(totalCollected, 0.01);
  const whPct = Math.min(100, (wholesalerPayout / denom) * 100);
  const retPct = Math.min(100 - whPct, (retailerMargin / denom) * 100);
  const shipPct = Math.min(100 - whPct - retPct, (shippoLabelCost / denom) * 100);
  const platPct = Math.max(0, 100 - whPct - retPct - shipPct);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-6 py-4 flex items-center justify-between text-left hover:bg-slate-50 transition"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-sm sm:text-base">
              Interactive Margin &amp; Stripe Connect Split Simulator
            </h2>
            <p className="text-xs text-slate-500">
              {perspective === "wholesaler"
                ? "Model your exact wholesale payout, suggested MSRP, and Shippo label deductions before publishing."
                : "Simulate net retailer profit after wholesale cost, 8% platform fee, and Shippo courier dispatch."}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-lg">
          {open ? "Hide Simulator" : "Open Calculator"}
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="px-6 pb-6 pt-2 border-t border-slate-100 space-y-5">
          {/* Quick SKU selector & presets */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <label className="text-xs font-semibold text-slate-600 whitespace-nowrap">
                Load Catalog SKU:
              </label>
              <select
                value={selectedSkuId}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white text-slate-900"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.title} (Wh: £{Number(p.wholesalePrice).toFixed(2)} / Retail: £
                    {Number(p.retailPrice || p.msrp).toFixed(2)})
                  </option>
                ))}
                {products.length === 0 && <option value="">Custom Product Simulation</option>}
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setQuantity(1);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-medium text-slate-700"
              >
                Single Unit (1×)
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuantity(5);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-medium text-slate-700"
              >
                Multi-Pack (5×)
              </button>
              <button
                type="button"
                onClick={() => {
                  setQuantity(20);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-medium text-slate-700"
              >
                B2B Batch (20×)
              </button>
            </div>
          </div>

          {/* Controls grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Wholesale Unit Cost (£)</span>
                <span className="font-mono text-blue-700">£{wholesalePrice.toFixed(2)}</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.5}
                value={wholesalePrice}
                onChange={(e) => setWholesalePrice(Math.max(0, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Retail Storefront Price (£)</span>
                <span className="font-mono text-emerald-700">£{retailPrice.toFixed(2)}</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.5}
                value={retailPrice}
                onChange={(e) => setRetailPrice(Math.max(0, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Order Quantity</span>
                <span className="font-mono text-slate-900">{quantity} units</span>
              </div>
              <input
                type="range"
                min={1}
                max={50}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Platform Fee (%)</span>
                <span className="font-mono text-slate-900">{platformFeePercent}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={20}
                step={0.5}
                value={platformFeePercent}
                onChange={(e) => setPlatformFeePercent(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Buyer Shipping Fee (£)</span>
                <span className="font-mono text-slate-900">£{customerShippingFee.toFixed(2)}</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.1}
                value={customerShippingFee}
                onChange={(e) => setCustomerShippingFee(Math.max(0, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
              />
            </div>

            <div className="p-3.5 rounded-xl border border-slate-200 space-y-1.5">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Shippo Waybill Cost (£)</span>
                <span className="font-mono text-amber-700">£{shippoLabelCost.toFixed(2)}</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.1}
                value={shippoLabelCost}
                onChange={(e) => setShippoLabelCost(Math.max(0, Number(e.target.value)))}
                className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-sm font-mono"
              />
            </div>
          </div>

          {/* Stacked Split Bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Live Multi-Party Split Allocation (Total Buyer Charge: £{totalCollected.toFixed(2)})</span>
              <span>Retailer Net Margin: {retailerNetPct}% of item subtotal</span>
            </div>
            <div className="w-full h-4 rounded-full overflow-hidden flex bg-slate-100 border border-slate-200">
              <div
                style={{ width: `${whPct}%` }}
                className="bg-blue-600 transition-all"
                title={`Wholesaler Payout: £${wholesalerPayout.toFixed(2)}`}
              />
              <div
                style={{ width: `${retPct}%` }}
                className="bg-emerald-500 transition-all"
                title={`Retailer Net Margin: £${retailerMargin.toFixed(2)}`}
              />
              <div
                style={{ width: `${shipPct}%` }}
                className="bg-amber-500 transition-all"
                title={`Shippo Courier Label: £${shippoLabelCost.toFixed(2)}`}
              />
              <div
                style={{ width: `${platPct}%` }}
                className="bg-slate-700 transition-all"
                title={`SupplyBridge Platform Fee: £${platformFee.toFixed(2)}`}
              />
            </div>
          </div>

          {/* 4 Payout KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
              <span className="text-blue-700 font-semibold block">Wholesaler Payout</span>
              <span className="text-lg font-extrabold text-blue-950 font-mono">
                £{wholesalerPayout.toFixed(2)}
              </span>
              <span className="text-[11px] text-blue-700 block">Direct Stripe Connect transfer</span>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <span className="text-emerald-700 font-semibold block">Retailer Net Profit</span>
              <span className="text-lg font-extrabold text-emerald-950 font-mono">
                £{retailerMargin.toFixed(2)}
              </span>
              <span className="text-[11px] text-emerald-700 block">
                {retailerNetPct}% net margin on £{itemSubtotal.toFixed(2)}
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-amber-800 font-semibold block">Shippo Courier Label</span>
              <span className="text-lg font-extrabold text-amber-950 font-mono">
                £{shippoLabelCost.toFixed(2)}
              </span>
              <span className="text-[11px] text-amber-800 block">
                Buyer paid £{customerShippingFee.toFixed(2)} shipping
              </span>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-300">
              <span className="text-slate-700 font-semibold block">Platform Fee ({platformFeePercent}%)</span>
              <span className="text-lg font-extrabold text-slate-900 font-mono">
                £{platformFee.toFixed(2)}
              </span>
              <span className="text-[11px] text-slate-600 block">Includes shipping spread</span>
            </div>
          </div>

          {shortfall > 0 ? (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>
                Break-even warning: Retail price is £{shortfall.toFixed(2)} below total wholesale, label, and platform costs. Increase retail price to stay cash-positive.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Cash-positive split verified: Every party is settled automatically upon Stripe payment confirmation.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
