"use client";

import React, { useState, useEffect } from "react";
import { Users, ShieldCheck, CheckCircle2, RefreshCw } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface ProfileRow {
  id: string;
  full_name: string | null;
  email: string | null;
  company_name: string | null;
  role: string;
  kyb_verified: boolean | null;
}

export default function TeamManagementPanel() {
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<ProfileRow[]>([]);
  const [stagedSkus, setStagedSkus] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadProfiles = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, company_name, role, kyb_verified")
      .order("full_name", { ascending: true });
    if (!error && data) {
      setMembers(data as ProfileRow[]);
    }
    const { data: heldRows } = await supabase
      .from("products")
      .select("id, sku, title, category, wholesale_price, msrp, stock, erp_source")
      .eq("is_active", false)
      .order("created_at", { ascending: false });
    if (heldRows) {
      setStagedSkus(heldRows);
    }
    setLoading(false);
  };

  const approveStagedSku = async (productId: string) => {
    setSavingId(productId);
    const { error } = await supabase
      .from("products")
      .update({ is_active: true })
      .eq("id", productId);
    if (!error) {
      setStagedSkus((prev) => prev.filter((s) => s.id !== productId));
      setStatusMsg("Approved SKU and published live to /shop.");
    }
    setSavingId(null);
  };

  useEffect(() => {
    if (open && members.length === 0) {
      loadProfiles();
    }
  }, [open]);

  const updateMember = async (id: string, patch: Partial<ProfileRow>) => {
    setSavingId(id);
    setStatusMsg(null);
    const { error } = await supabase.from("profiles").update(patch).eq("id", id);
    if (error) {
      setStatusMsg(`Error: ${error.message}`);
    } else {
      setMembers((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
      setStatusMsg("Updated partner role & verification status.");
    }
    setSavingId(null);
  };

  return (
    <div className="bg-slate-900 border-b border-slate-800 text-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs">
          <ShieldCheck className="w-4 h-4 text-amber-400" />
          <span className="font-semibold text-white">Executive Governance</span>
          <span className="text-slate-400 hidden sm:inline">
            • Preview Wholesaler / Retailer views or manage partner roles &amp; KYB status
          </span>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 transition"
        >
          <Users className="w-3.5 h-3.5" />
          {open ? "Hide Team & Partner Roles" : "Manage Team & Partner Roles"}
        </button>
      </div>

      {open && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-4 pt-2">
          <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Registered Accounts &amp; Role Permissions ({members.length})
              </h3>
              <button
                type="button"
                onClick={loadProfiles}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>

            {statusMsg && (
              <p className="text-xs font-medium text-emerald-400">{statusMsg}</p>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 uppercase">
                    <th className="py-2 pr-4">User / Company</th>
                    <th className="py-2 pr-4">Email</th>
                    <th className="py-2 pr-4">Workspace Role</th>
                    <th className="py-2 text-right">KYB Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {members.map((m) => (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-4 font-semibold text-white">
                        {m.full_name || "Unnamed User"}
                        {m.company_name && (
                          <span className="block text-[11px] font-normal text-slate-400">
                            {m.company_name}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-300">{m.email || "—"}</td>
                      <td className="py-2.5 pr-4">
                        <select
                          value={m.role}
                          disabled={savingId === m.id}
                          onChange={(e) => updateMember(m.id, { role: e.target.value })}
                          className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white font-medium"
                        >
                          <option value="wholesaler">Wholesaler (Supplier)</option>
                          <option value="seller">Retailer (Seller)</option>
                          <option value="logistics">Logistics Operator</option>
                          <option value="customer">Buyer / Customer</option>
                          <option value="admin">Admin</option>
                          <option value="managing_director">Managing Director</option>
                        </select>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          disabled={savingId === m.id}
                          onClick={() =>
                            updateMember(m.id, { kyb_verified: !m.kyb_verified })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                            m.kyb_verified
                              ? "bg-emerald-950/80 border-emerald-700 text-emerald-300"
                              : "bg-slate-900 border-slate-700 text-slate-400 hover:text-white"
                          }`}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {m.kyb_verified ? "KYB Verified" : "Mark Verified"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {stagedSkus.length > 0 && (
              <div className="pt-4 border-t border-slate-800 space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Staged / Compliance-Held SKUs Pending MD Approval ({stagedSkus.length})
                </h4>
                <div className="divide-y divide-slate-800/70">
                  {stagedSkus.map((skuItem) => (
                    <div key={skuItem.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <span className="font-mono text-blue-300 mr-2">{skuItem.sku}</span>
                        <span className="font-semibold text-white">{skuItem.title}</span>
                        <span className="text-slate-400 ml-2">
                          (Wholesale £{Number(skuItem.wholesale_price).toFixed(2)} • MSRP £{Number(skuItem.msrp).toFixed(2)} • {skuItem.stock} units)
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={savingId === skuItem.id}
                        onClick={() => approveStagedSku(skuItem.id)}
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0"
                      >
                        Approve &amp; Publish Live
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
