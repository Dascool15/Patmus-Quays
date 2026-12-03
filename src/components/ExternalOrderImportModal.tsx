"use client";
import React, { useState } from "react";
import { Upload, FileSpreadsheet, X, CheckCircle2, AlertCircle } from "lucide-react";

interface ParsedRow {
  channel: string;
  externalOrderId: string;
  sku: string;
  quantity: number;
  retailPrice: number;
  buyerName: string;
  buyerEmail: string;
  street1: string;
  city: string;
  postalCode: string;
  countryCode: string;
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export default function ExternalOrderImportModal({
  sellerId,
  onClose,
  onImported,
}: {
  sellerId?: string;
  onClose: () => void;
  onImported: (summary: string) => void;
}) {
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ imported: number; failed: number; errors: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const downloadTemplate = () => {
    const csv = [
      "Channel,External_Order_ID,SKU,Quantity,Retail_Price_GBP,Buyer_Name,Buyer_Email,Street,City,Postal_Code,Country_Code",
      'TikTok Shop,TT-994821,SB-DEMO001,1,49.99,Chloe Turner,chloe.t@example.co.uk,"14 King Street",Manchester,M2 6AQ,GB',
      'eBay,EB-441092,SB-DEMO002,2,29.50,Liam Patel,liam.p@example.co.uk,"88 High Road",Birmingham,B15 2TT,GB',
    ].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "supplybridge-external-orders-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = (file?: File) => {
    if (!file) return;
    setError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        setError("CSV must contain a header row and at least one order row.");
        return;
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ""));
      const idx = (keys: string[]) => headers.findIndex((h) => keys.includes(h));
      const skuIdx = idx(["sku", "productsku", "itemsku"]);
      if (skuIdx === -1) {
        setError('Missing required "SKU" column in CSV header.');
        return;
      }
      const cIdx = idx(["channel", "marketplace", "source"]);
      const idIdx = idx(["externalorderid", "orderid", "ordernumber"]);
      const qtyIdx = idx(["quantity", "qty"]);
      const priceIdx = idx(["retailpricegbp", "retailprice", "price", "total"]);
      const nameIdx = idx(["buyername", "customername", "fullname", "recipient"]);
      const emailIdx = idx(["buyeremail", "email", "customeremail"]);
      const streetIdx = idx(["street", "street1", "address", "addressline1"]);
      const cityIdx = idx(["city", "town"]);
      const postIdx = idx(["postalcode", "postcode", "zip"]);
      const countryIdx = idx(["countrycode", "country"]);

      setRows(
        lines.slice(1).map((line, i) => {
          const cols = parseCsvLine(line);
          return {
            channel: (cIdx >= 0 && cols[cIdx]) || "TikTok Shop",
            externalOrderId: (idIdx >= 0 && cols[idIdx]) || `IMP-${Date.now().toString().slice(-5)}-${i + 1}`,
            sku: (cols[skuIdx] || "").trim(),
            quantity: Math.max(1, Number((qtyIdx >= 0 && cols[qtyIdx]) || 1)),
            retailPrice: Number((priceIdx >= 0 && cols[priceIdx]) || 0),
            buyerName: (nameIdx >= 0 && cols[nameIdx]) || "Marketplace Customer",
            buyerEmail: (emailIdx >= 0 && cols[emailIdx]) || "",
            street1: (streetIdx >= 0 && cols[streetIdx]) || "",
            city: (cityIdx >= 0 && cols[cityIdx]) || "",
            postalCode: (postIdx >= 0 && cols[postIdx]) || "",
            countryCode: (countryIdx >= 0 && cols[countryIdx]) || "GB",
          };
        })
      );
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!rows.length) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/orders/import-external", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerId, orders: rows }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || "Import failed");
      setResult({ imported: data.imported, failed: data.failed, errors: data.errors || [] });
      if (data.imported > 0) {
        onImported(`Imported ${data.imported} external order(s) and dispatched alerts to wholesalers.`);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-2xl w-full overflow-hidden">
        <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="font-bold text-base">Import TikTok Shop / eBay Orders (CSV)</h3>
              <p className="text-xs text-slate-300">Route external marketplace sales to SupplyBridge wholesalers for dispatch</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs">
            <span className="text-slate-600">Match your exported SupplyBridge SKUs with buyer shipping details.</span>
            <button type="button" onClick={downloadTemplate} className="text-blue-600 hover:underline font-semibold">
              Download Sample CSV Template
            </button>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-6 cursor-pointer bg-slate-50/50 transition">
            <Upload className="w-7 h-7 text-slate-400 mb-2" />
            <span className="text-sm font-semibold text-slate-800">Choose CSV file to upload</span>
            <span className="text-xs text-slate-500 mt-0.5 text-center">Columns: Channel, External_Order_ID, SKU, Quantity, Retail_Price_GBP, Buyer_Name, Buyer_Email, Street, City, Postal_Code, Country_Code</span>
            <input type="file" accept=".csv,text/csv" onChange={(e) => handleFile(e.target.files?.[0])} className="hidden" />
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}

          {rows.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-700 flex justify-between">
                <span>Preview ({rows.length} order rows ready)</span>
                <span>SKU • Qty • Channel • Buyer</span>
              </div>
              <div className="max-h-44 overflow-y-auto divide-y divide-slate-100 text-xs">
                {rows.map((r, i) => (
                  <div key={i} className="px-3.5 py-2 flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-900">{r.sku} × {r.quantity}</span>
                    <span className="text-slate-600">{r.channel} ({r.externalOrderId})</span>
                    <span className="text-slate-500 truncate max-w-[180px]">{r.buyerName} — {r.postalCode}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1.5">
              <div className="font-bold text-emerald-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> Imported {result.imported} order(s) • {result.failed} skipped
              </div>
              {result.errors.length > 0 && (
                <ul className="list-disc pl-5 text-rose-700 space-y-0.5">
                  {result.errors.slice(0, 5).map((e, idx) => <li key={idx}>{e}</li>)}
                </ul>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700">
              Close
            </button>
            <button
              type="button"
              disabled={!rows.length || submitting}
              onClick={handleImport}
              className="px-5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50"
            >
              {submitting ? "Importing & Alerting Wholesalers..." : `Import ${rows.length || ""} Order(s) for Dispatch`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
