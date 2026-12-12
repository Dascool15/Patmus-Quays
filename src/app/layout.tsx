import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://patmusquays.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Patmus Quays | SupplyBridge B2B2C Wholesale & Retail Network",
    template: "%s | Patmus Quays",
  },
  description:
    "Patmus Quays Ltd — Verified UK & global B2B2C distribution connecting wholesalers with zero-inventory retailers, automated Stripe Connect payouts, and live Shippo tracking.",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/patmus-quays-icon-512.png", type: "image/png" },
    ],
    apple: "/brand/patmus-quays-icon-512.png",
  },
  keywords: [
    "Patmus Quays",
    "SupplyBridge",
    "B2B2C marketplace",
    "UK wholesale dropshipping",
    "verified suppliers",
    "Stripe Connect split payouts",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_GB",
    url: SITE_URL,
    siteName: "Patmus Quays — SupplyBridge",
    title: "Patmus Quays | UK & Global B2B2C Wholesale & Retail Network",
    description:
      "Source verified wholesale stock with zero upfront inventory, automated courier dispatch, and instant split settlements.",
    images: ["/brand/patmus-quays-logo.png"],
  },
  twitter: {
    card: "summary_large_image",
    title: "Patmus Quays | B2B2C Wholesale, Seller & Logistics Network",
    description:
      "Verified UK & cross-border wholesale catalog, zero-inventory retail storefronts, and live Shippo parcel telemetry.",
    images: ["/brand/patmus-quays-logo.png"],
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
