import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://patmus-quays.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "SupplyBridge | UK & Global B2B2C Wholesale, Seller & Logistics Network",
    template: "%s | SupplyBridge",
  },
  description:
    "Verified B2B2C marketplace connecting UK & global wholesalers with zero-inventory retailers, automated Stripe Connect split payouts, and real-time Shippo tracking.",
  keywords: [
    "B2B2C marketplace",
    "UK wholesale dropshipping",
    "verified suppliers",
    "TikTok Shop suppliers UK",
    "eBay wholesale feed",
    "Stripe Connect split payouts",
    "SupplyBridge",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: SITE_URL,
    siteName: "SupplyBridge",
    title: "SupplyBridge | UK & Global B2B2C Wholesale & Retail Network",
    description:
      "Source verified wholesale stock with zero upfront inventory, automated courier dispatch, and instant split settlements.",
  },
  twitter: {
    card: "summary_large_image",
    title: "SupplyBridge | B2B2C Wholesale, Seller & Logistics Network",
    description:
      "Verified UK & cross-border wholesale catalog, zero-inventory retail storefronts, and live Shippo parcel telemetry.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
