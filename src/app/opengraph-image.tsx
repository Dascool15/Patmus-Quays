import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "SupplyBridge — UK & Global B2B2C Wholesale & Retail Network";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f172a 100%)",
          color: "#ffffff",
          padding: "64px",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div style={{ width: 16, height: 16, borderRadius: 999, background: "#38bdf8" }} />
          <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: "0.08em", color: "#38bdf8" }}>
            SUPPLYBRIDGE B2B2C NETWORK
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: "18px", maxWidth: "980px" }}>
          <div style={{ fontSize: 58, fontWeight: 800, lineHeight: 1.1 }}>
            Verified Wholesale Stock. Zero-Inventory Retail.
          </div>
          <div style={{ fontSize: 28, color: "#cbd5e1", lineHeight: 1.4 }}>
            Jurisdiction-aware KYB suppliers • Automated Shippo dispatch • Instant Stripe Connect split payouts
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, color: "#94a3b8" }}>
          <span>patmus-quays.vercel.app</span>
          <span>UK • EU • Global Commerce</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
