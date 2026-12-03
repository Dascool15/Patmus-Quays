"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Upload,
  CheckCircle2,
  Loader2,
  Trash2,
  PlusCircle,
  AlertCircle,
  ExternalLink,
} from "lucide-react";

interface NormalizedItem {
  sku: string;
  title: string;
  category: string;
  wholesale_price: number;
  msrp: number;
  stock: number;
  origin_warehouse: string;
  description: string;
}

interface Props {
  wholesalerId: string;
  defaultWarehouse?: string;
}

const SAMPLE_CATALOGUE = `SKU-8841 | Industrial Thermal Barcode Printer 300dpi USB/BT | Wholesale £48.50 | RRP £89.99 | Stock 140 | Birmingham Hub #2
Heavy-Duty Steel Packing Tape Dispenser Gun 50mm | Cost 6.80 | Retail 14.99 | Qty 520 | Luton UK Hub
Pro Ergonomic Monitor Riser Stand Aluminium Dual-Tier | £22.00 cost / £44.00 retail | 210 units Manchester Fulfillment`;

export default function QwenCatalogueBuilder({
  wholesalerId,
  defaultWarehouse = "Birmingham Hub #2",
}: Props) {
  const [rawText, setRawText] = useState("");
  const [originWarehouse, setOriginWarehouse] = useState(defaultWarehouse);
  const [erpSource, setErpSource] = useState("Alibaba Qwen Catalogue Import");
  const [items, setItems] = useState<NormalizedItem[]>([]);
  const [normalizing, setNormalizing] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [modelUsed, setModelUsed] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || "");
      setRawText((prev) => (prev ? prev + "\n" + text : text));
    };
    reader.readAsText(file);
  };

  const runNormalization = async () => {
    if (!rawText.trim()) return;
    setNormalizing(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/ai/normalize-catalogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText,
          originWarehouse,
          erpSource,
          autoInsert: false,
          wholesalerId,
        }),
      });
      const json = await res.json();
      if (!json.success) {
        setStatusMsg({ type: "err", text: json.error || "Normalization failed." });
      } else {
        setItems(json.products || []);
        setModelUsed(json.model || "qwen-max");
        setStatusMsg({
          type: "ok",
          text: `Qwen extracted ${json.count || 0} structured SKU(s). Review or edit below before publishing to /shop.`,
        });
      }
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err.message || "Network error calling Qwen endpoint." });
    } finally {
      setNormalizing(false);
    }
  };

  const updateItem = (idx: number, field: keyof NormalizedItem, value: string | number) => {
    setItems((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const publishToCatalogue = async () => {
    if (items.length === 0) return;
    setPublishing(true);
    setStatusMsg(null);
    try {
      const serialized = items
        .map(
          (i) =>
            `SKU: ${i.sku} | Title: ${i.title} | Category: ${i.category} | Wholesale: £${i.wholesale_price} | MSRP: £${i.msrp} | Stock: ${i.stock} | Warehouse: ${i.origin_warehouse} | Description: ${i.description}`
        )
        .join("\n");

      const res = await fetch("/api/ai/normalize-catalogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: serialized,
          originWarehouse,
          erpSource,
          autoInsert: true,
          wholesalerId,
        }),
      });
      const json = await res.json();
      if (!json.success || json.dbError) {
        setStatusMsg({
          type: "err",
          text: json.dbError || json.error || "Failed to insert products into Supabase.",
        });
      } else {
        setStatusMsg({
          type: "ok",
          text: `Published ${json.inserted?.length || items.length} SKU(s) live to Supabase & /shop!`,
        });
        setItems([]);
        setRawText("");
      }
    } catch (err: any) {
      setStatusMsg({ type: "err", text: err.message || "Publish failed." });
    } finally {
      setPublishing(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base flex items-center gap-2">
                Qwen AI Catalogue Builder
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Alibaba Model Studio
                </span>
              </h2>
              <p className="text-xs text-slate-300">
                Paste messy supplier price lists or upload CSV/TXT exports to normalize SKUs & publish to /shop.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setRawText(SAMPLE_CATALOGUE)}
              className="text-xs bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-lg font-medium transition"
            >
              Load Sample Supplier Sheet
            </button>
            <a
              href="/shop"
              target="_blank"
              rel="noreferrer"
              className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 transition"
            >
              View Live /shop <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Default Dispatch Hub
              </label>
              <input
                value={originWarehouse}
                onChange={(e) => setOriginWarehouse(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ERP / Feed Label
              </label>
              <input
                value={erpSource}
                onChange={(e) => setErpSource(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Upload Supplier CSV / TXT
              </label>
              <label className="w-full border border-dashed border-slate-300 hover:border-indigo-400 rounded-xl px-3 py-2 text-sm text-slate-600 flex items-center justify-center gap-2 cursor-pointer bg-slate-50">
                <Upload className="w-4 h-4 text-indigo-600" />
                <span>Choose .csv or .txt file</span>
                <input
                  type="file"
                  accept=".csv,.txt,.tsv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Raw Supplier Price List / Unstructured Catalogue Text
            </label>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder="Paste rows from supplier PDFs, Excel sheets, WhatsApp quotes, or CSV feeds..."
              className="w-full border border-slate-300 rounded-xl p-3 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={runNormalization}
              disabled={normalizing || !rawText.trim()}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-semibold px-5 py-2.5 rounded-xl inline-flex items-center gap-2 shadow-sm transition"
            >
              {normalizing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Normalizing with Qwen...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Normalize SKUs with Qwen AI
                </>
              )}
            </button>

            {modelUsed && (
              <span className="text-xs text-slate-500">
                Model: <strong className="font-mono text-slate-700">{modelUsed}</strong>
              </span>
            )}
          </div>

          {statusMsg && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
                statusMsg.type === "ok"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                  : "bg-red-50 border-red-200 text-red-800"
              }`}
            >
              {statusMsg.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {items.length > 0 && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-sm text-slate-900">
                  Normalized SKU Preview ({items.length}) — Inline Editable
                </h3>
                <button
                  type="button"
                  onClick={publishToCatalogue}
                  disabled={publishing}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl inline-flex items-center gap-1.5 shadow-sm transition"
                >
                  {publishing ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Publishing to Supabase...
                    </>
                  ) : (
                    <>
                      <PlusCircle className="w-3.5 h-3.5" />
                      Publish All {items.length} to Live Catalogue
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-2.5">SKU</th>
                      <th className="p-2.5">Product Title</th>
                      <th className="p-2.5">Category</th>
                      <th className="p-2.5">Wholesale (£)</th>
                      <th className="p-2.5">Retail MSRP (£)</th>
                      <th className="p-2.5">Stock</th>
                      <th className="p-2.5">Warehouse</th>
                      <th className="p-2.5"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        <td className="p-2">
                          <input
                            value={item.sku}
                            onChange={(e) => updateItem(idx, "sku", e.target.value)}
                            className="w-28 font-mono border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            value={item.title}
                            onChange={(e) => updateItem(idx, "title", e.target.value)}
                            className="w-56 font-semibold border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            value={item.category}
                            onChange={(e) => updateItem(idx, "category", e.target.value)}
                            className="w-32 border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={item.wholesale_price}
                            onChange={(e) =>
                              updateItem(idx, "wholesale_price", Number(e.target.value))
                            }
                            className="w-20 border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            step="0.01"
                            value={item.msrp}
                            onChange={(e) => updateItem(idx, "msrp", Number(e.target.value))}
                            className="w-20 border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            value={item.stock}
                            onChange={(e) => updateItem(idx, "stock", Number(e.target.value))}
                            className="w-20 border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            value={item.origin_warehouse}
                            onChange={(e) =>
                              updateItem(idx, "origin_warehouse", e.target.value)
                            }
                            className="w-36 border border-slate-200 rounded px-2 py-1"
                          />
                        </td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="text-slate-400 hover:text-red-600 p-1"
                            title="Remove row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
