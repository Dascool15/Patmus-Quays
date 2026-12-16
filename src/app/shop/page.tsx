"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { ShoppingBag, ArrowLeft, CheckCircle2, Truck, ShieldCheck } from "lucide-react";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "");

function GuestCardForm({ clientSecret, onSuccess }: { clientSecret: string; onSuccess: (paymentIntentId: string) => Promise<void> | void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [paying, setPaying] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setPaying(true);
    setErr(null);
    const card = elements.getElement(CardElement);
    if (!card) return;
    const { error, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
      payment_method: { card },
    });
    setPaying(false);
    if (error) setErr(error.message || "Payment failed");
    else if (paymentIntent?.status === "succeeded") { await onSuccess(paymentIntent.id); }
  };

  return (
    <form onSubmit={handlePay} className="space-y-4 mt-4 p-4 bg-slate-50 rounded-xl border border-slate-200">
      <div className="p-3 bg-white rounded-lg border border-slate-300">
        <CardElement options={{ hidePostalCode: true }} />
      </div>
      {err && <p className="text-xs text-red-600 font-medium">{err}</p>}
      <button
        type="submit"
        disabled={!stripe || paying}
        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-2.5 rounded-xl disabled:opacity-50"
      >
        {paying ? "Confirming Card Payment..." : "Complete Guest Payment"}
      </button>
    </form>
  );
}

export default function PublicShopPage() {
  const [products, setProducts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any | null>(null);
  const [qty, setQty] = useState(1);
  const [address, setAddress] = useState({
    fullName: "",
    email: "",
    phone: "",
    street1: "",
    city: "",
    postalCode: "",
    countryCode: "GB",
  });
  const [submitting, setSubmitting] = useState(false);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [tracking, setTracking] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function loadStorefront() {
      const supabase = createClient();
      const [{ data: prodRows }, { data: sfRows }] = await Promise.all([
        supabase
          .from("products")
          .select("*")
          .eq("is_active", true)
          .gt("stock", 0)
          .order("created_at", { ascending: false }),
        supabase
          .from("seller_storefronts")
          .select("product_id, seller_id, retail_price, featured"),
      ]);

      const sfMap = new Map<string, any>();
      (sfRows || []).forEach((row: any) => {
        if (!sfMap.has(row.product_id)) sfMap.set(row.product_id, row);
      });

      const merged = (prodRows || [])
        .filter((p: any) => {
          const override = sfMap.get(p.id);
          return override ? override.featured !== false : true;
        })
        .map((p: any) => {
          const override = sfMap.get(p.id);
          return {
            ...p,
            seller_id: override?.seller_id || p.wholesaler_id,
            retail_price: override?.retail_price != null ? Number(override.retail_price) : Number(p.msrp),
          };
        });

      setProducts(merged);
      setLoading(false);
    }
    loadStorefront();
  }, []);

  const startCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setErrorMsg(null);
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: selected.id,
        wholesalerId: selected.wholesaler_id,
        sellerId: selected.seller_id || selected.wholesaler_id,
        productTitle: selected.title,
        quantity: qty,
        retailPrice: Number(selected.retail_price || selected.msrp || selected.wholesale_price),
        wholesalePrice: Number(selected.wholesale_price),
        paymentMethod: "card",
        deliveryAddress: address,
      }),
    });
    const json = await res.json();
    setSubmitting(false);
    if (!json.success) {
      setErrorMsg(json.error || "Checkout failed");
      return;
    }
    setTracking(json.trackingNumber);
    if (json.clientSecret) setClientSecret(json.clientSecret);
    else setPaid(true);
  };

  const catalogJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "SupplyBridge Verified Public Storefront",
    numberOfItems: products.length,
    itemListElement: products.map((item: any, idx: number) => ({
      "@type": "ListItem",
      position: idx + 1,
      item: {
        "@type": "Product",
        name: item.title || "SupplyBridge Verified Product",
        description: item.description || item.title || "Verified B2B2C storefront item",
        sku: item.sku || `SB-${String(item.id).slice(0, 8).toUpperCase()}`,
        image: item.image_url || "https://patmus-quays.vercel.app/opengraph-image",
        brand: { "@type": "Brand", name: "SupplyBridge Verified" },
        offers: {
          "@type": "Offer",
          priceCurrency: "GBP",
          price: Number(item.retail_price || item.msrp || item.wholesale_price || 0).toFixed(2),
          availability: Number(item.stock || 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          url: "https://patmus-quays.vercel.app/shop",
        },
      },
    })),
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(catalogJsonLd) }}
      />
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
              <span className="font-bold text-base tracking-tight block leading-none">Patmus Quays</span>
              <span className="text-[11px] text-[#C29545] font-medium">SupplyBridge Public Storefront</span>
            </div>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/track" className="text-xs font-semibold text-slate-200 hover:text-white">Track Order</Link>
            <Link href="/apply/seller" className="hidden md:inline text-xs font-semibold text-emerald-300 hover:text-emerald-200">Sell on SupplyBridge</Link>
            <Link href="/apply/wholesaler" className="hidden sm:inline text-xs font-semibold text-amber-300 hover:text-amber-200">
              Become a Wholesaler
            </Link>
            <Link href="/login" className="text-sm bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 rounded-lg font-medium">
              Partner Sign In
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-slate-900">Shop Direct — No Account Required</h1>
          <p className="text-slate-600 mt-1">Instant guest checkout with tracked Shippo courier dispatch.</p>
        </div>

        {loading ? (
          <p className="text-slate-500">Loading catalog...</p>
        ) : products.length === 0 ? (
          <div className="bg-white p-8 rounded-2xl border border-slate-200 text-center space-y-2">
            <ShoppingBag className="w-8 h-8 text-slate-400 mx-auto" />
            <p className="font-semibold text-slate-800">No in-stock products available yet</p>
            <p className="text-sm text-slate-500">Log in as a Wholesaler in the workspace to publish catalog SKUs.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {products.map((p) => {
              const price = Number(p.retail_price || p.msrp || p.wholesale_price || 0);
              return (
                <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                      <span className="bg-slate-100 px-2.5 py-0.5 rounded-full font-medium">{p.category || "Catalog"}</span>
                      <span>{p.stock} in stock</span>
                    </div>
                    <h2 className="font-bold text-lg text-slate-900">{p.title}</h2>
                    <p className="text-xs text-slate-500">SKU: {p.sku} · Ships from {p.origin_warehouse || "UK Hub"}</p>
                  </div>
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xl font-extrabold text-slate-900">£{price.toFixed(2)}</span>
                    <button
                      onClick={() => {
                        setSelected(p);
                        setQty(1);
                        setClientSecret(null);
                        setPaid(false);
                        setErrorMsg(null);
                      }}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold px-4 py-2 rounded-xl"
                    >
                      Buy as Guest
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selected && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-lg text-slate-900">Guest Checkout: {selected.title}</h3>
                <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700 text-sm">Close</button>
              </div>

              {paid ? (
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="font-bold text-emerald-900 text-lg">Order Confirmed!</h4>
                  <p className="text-sm text-emerald-800">Receipt sent to <strong>{address.email}</strong></p>
                  {tracking && (
                    <p className="text-xs font-mono bg-white px-3 py-1.5 rounded border border-emerald-200 inline-flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5" /> Tracking: {tracking}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <form onSubmit={startCheckout} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <input required placeholder="Full Name" value={address.fullName} onChange={(e) => setAddress({ ...address, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                      <input required type="email" placeholder="Email for Receipt" value={address.email} onChange={(e) => setAddress({ ...address, email: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    <input required placeholder="Street Address" value={address.street1} onChange={(e) => setAddress({ ...address, street1: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    <div className="grid grid-cols-3 gap-3">
                      <input required placeholder="City" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                      <input required placeholder="Postcode" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                      <input type="number" min={1} max={selected.stock} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
                    {!clientSecret && (
                      <button type="submit" disabled={submitting} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
                        {submitting ? "Preparing Shipment & Payment..." : "Continue to Card Payment"}
                      </button>
                    )}
                  </form>

                  {clientSecret && (
                    <Elements stripe={stripePromise} options={{ clientSecret }}>
                      <GuestCardForm clientSecret={clientSecret} onSuccess={async (paymentIntentId: string) => {
    try {
      await fetch("/api/orders/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentIntentId,
          guestEmail: address.email,
          productTitle: selected?.title,
          quantity: qty,
          totalAmount: Number(selected?.retail_price || selected?.msrp || selected?.wholesale_price || 0) * qty,
          trackingNumber: tracking,
          shippingAddress: address,
        }),
      });
    } catch (e) {
      console.error("Receipt confirmation trigger error:", e);
    }
    setPaid(true);
  }} />
                    </Elements>
                  )}
                </>
              )}
              <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-2">
                <ShieldCheck className="w-4 h-4" /> Protected by Stripe & Shippo Automated Fulfillment
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
