import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SupplyBridge | B2B2C Wholesale, Seller & Logistics Network",
  description:
    "Unified B2B2C marketplace coordinating wholesalers, curated seller storefronts, split bank/remittance payments, and automated delivery logistics.",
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
