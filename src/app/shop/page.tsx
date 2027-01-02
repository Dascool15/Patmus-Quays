"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, CardElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { ShoppingBag, CheckCircle2, Truck, ShieldCheck, Search, Sparkles, Package, Clock, SlidersHorizontal, X, ArrowRight, Download } from "lucide-react";

const stripePromise = loadStripe(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "");

function GuestCardForm({ clientSecret, onSuccess }: { clientSecret: string; onSuccess: (paymentIntentId: string) => Promise<void> | void }) {
  const stripe = useStripe();
  const elements = useElements();
  const [waiverAccepted, setWaiverAccepted] = useState(false);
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
      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer mb-3">
        <input
          type="checkbox"
          checked={waiverAccepted}
          onChange={(e) => setWaiverAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-300"
          required
        />
        <span>
          I consent to immediate delivery of this digital architectural plan and acknowledge that I will lose my 14-day statutory right to cancel once the download begins. All digital plans are non-refundable once downloaded.
        </span>
      </label>
      <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer mb-3">
     <input
       type="checkbox"
       checked={waiverAccepted}
       onChange={(e) => setWaiverAccepted(e.target.checked)}
       className="mt-0.5 h-4 w-4 rounded border-slate-300"
       required
     />
     <span>
       I consent to immediate delivery of this digital architectural plan and acknowledge that I will lose my 14-day statutory right to cancel once the download begins. All digital plans are non-refundable once downloaded.
     </span>
   </label>
      <button
        type="submit"
        
        disabled={!stripe || !waiverAccepted || paying}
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
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("All");
  const [sortBy, setSortBy] = useState<"featured" | "price_asc" | "price_desc">("featured");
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
            retail_price: override?.retail_price != null ? Number(override.retail_price) : Number(p.retail_price_gbp),
          };
        });

      setProducts(merged);
      setLoading(false);
    }
    loadStorefront();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach((p) => { if (p.category && String(p.category).trim()) set.add(String(p.category).trim()); });
    return ["All", ...Array.from(set)];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesCat = activeCategory === "All" || (p.category || "Catalog") === activeCategory;
      const matchesQuery = !q || [p.title, p.description, p.sku, p.external_sku, p.category].some((v) => String(v || "").toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });
    if (sortBy === "price_asc") return [...list].sort((a, b) => Number(a.retail_price || a.msrp || 0) - Number(b.retail_price || b.msrp || 0));
    if (sortBy === "price_desc") return [...list].sort((a, b) => Number(b.retail_price || b.msrp || 0) - Number(a.retail_price || a.msrp || 0));
    return list;
  }, [products, activeCategory, searchQuery, sortBy]);

  const startCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSubmitting(true);
    setErrorMsg(null);
    const isDigital = Boolean(selected.is_digital);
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
        wholesalePrice: Number(selected.wholesale_price || 0),
        paymentMethod: "card",
        deliveryAddress: isDigital ? { fullName: address.fullName, email: address.email } : address,
        isDigital,
        downloadUrl: selected.download_url || null,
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
        sku: item.sku || item.external_sku || `SB-${String(item.id).slice(0, 8).toUpperCase()}`,
        image: item.image_url || "https://www.patmusquays.co.uk/brand/patmus-quays-sig.png",
        brand: { "@type": "Brand", name: "SupplyBridge Verified" },
        offers: {
          "@type": "Offer",
          priceCurrency: "GBP",
          price: Number(item.retail_price || item.msrp || item.wholesale_price || 0).toFixed(2),
          availability: Number(item.stock || 0) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          url: "https://www.patmusquays.co.uk/shop",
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

      <section className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-8 space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#C29545]/15 border border-[#C29545]/40 text-[#E5C17B] text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Direct-from-Warehouse Pricing • Zero Middleman Markup
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">Curated Stock from Verified UK &amp; Global Suppliers.</h1>
            <p className="text-slate-300 text-sm sm:text-base max-w-2xl">Instant guest checkout—no account required. Every order dispatches straight from KYB-verified hubs with automated Shippo tracking and Stripe buyer protection.</p>
            <div className="pt-1 flex flex-wrap gap-3">
              <a href="#catalog" className="inline-flex items-center gap-2 bg-[#C29545] hover:bg-[#b08438] text-slate-950 font-bold text-sm px-5 py-2.5 rounded-xl">Browse Live Catalog <ArrowRight className="w-4 h-4" /></a>
              <Link href="/track" className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-sm px-4 py-2.5 rounded-xl"><Truck className="w-4 h-4 text-[#C29545]" /> Track Parcel</Link>
            </div>
          </div>
          <div className="lg:col-span-4 space-y-2.5 text-xs">
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 flex items-start gap-3"><Clock className="w-4 h-4 text-[#C29545] shrink-0 mt-0.5" /><div><p className="font-bold text-white">24–48h Hub Dispatch</p><p className="text-slate-400">Direct fulfilment from UK &amp; global warehouses.</p></div></div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 flex items-start gap-3"><ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" /><div><p className="font-bold text-white">KYB-Verified Suppliers</p><p className="text-slate-400">Every wholesaler is vetted by Patmus Quays.</p></div></div>
            <div className="bg-slate-800/80 border border-slate-700 rounded-xl p-3.5 flex items-start gap-3"><Truck className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" /><div><p className="font-bold text-white">Live Shippo Tracking</p><p className="text-slate-400">Instant waybill &amp; email tracking on every order.</p></div></div>
          </div>
        </div>
      </section>

      <main id="catalog" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-3">
          <div className="flex flex-col md:flex-row gap-3 justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search products, categories, or SKU..." className="w-full pl-10 pr-8 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl" />
              {searchQuery && <button onClick={() => setSearchQuery("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"><X className="w-4 h-4" /></button>}
            </div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-slate-400" />
              <select value={sortBy} onChange={(e) => setSortBy(e.target.value as any)} className="text-xs sm:text-sm font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                <option value="featured">Sort: Featured &amp; Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
              </select>
            </div>
          </div>
          {categories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button key={cat} onClick={() => setActiveCategory(cat)} className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap ${activeCategory === cat ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{cat}</button>
              ))}
            </div>
          )}
        </div>

        {loading ? (
          <p className="text-slate-500">Loading catalog...</p>
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center space-y-2">
            <ShoppingBag className="w-9 h-9 text-slate-400 mx-auto" />
            <p className="font-bold text-slate-800">{products.length === 0 ? "No in-stock products available yet" : "No matching products found"}</p>
            <p className="text-sm text-slate-500">{products.length === 0 ? "Verified wholesalers can publish live catalog SKUs from the workspace." : "Try clearing your search or selecting All categories."}</p>
            {products.length > 0 && <button onClick={() => { setSearchQuery(""); setActiveCategory("All"); }} className="mt-2 bg-slate-900 text-white text-xs font-semibold px-4 py-2 rounded-xl">Reset Filters</button>}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((p) => {
              const isDigital = Boolean(p.is_digital);
              const price = Number(p.retail_price || p.msrp || p.wholesale_price || 0);
              const displayPrice = isDigital ? price : price + 4.5;
              const compareMsrp = Number(p.msrp || 0);
              const hasSaving = compareMsrp > price && price > 0;
              const savingPct = hasSaving ? Math.round(((compareMsrp - price) / compareMsrp) * 100) : 0;
              return (
                <div key={p.id} className="group bg-white rounded-2xl border border-slate-200 hover:border-[#C29545] shadow-sm hover:shadow-md transition overflow-hidden flex flex-col justify-between">
                  <div>
                    <div className="relative h-48 bg-slate-100 flex items-center justify-center overflow-hidden border-b border-slate-100">
                      {p.image_url ? (
                        <img src={p.image_url} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      ) : (
                        <div className="flex flex-col items-center text-slate-400 p-4 text-center">
                          <Package className="w-9 h-9 mb-1.5" />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{p.category || "Verified SKU"}</span>
                        </div>
                      )}
                      <div className="absolute top-3 left-3 flex gap-1.5">
                        <span className="bg-slate-900/90 text-white text-[11px] font-semibold px-2.5 py-0.5 rounded-full">{p.category || (isDigital ? "Digital Plan" : "Catalog")}</span>
                        {hasSaving && <span className="bg-emerald-600 text-white text-[11px] font-bold px-2.5 py-0.5 rounded-full">Save {savingPct}%</span>}
                      </div>
                      <span className={`absolute top-3 right-3 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${Number(p.stock) <= 5 ? "bg-amber-100 text-amber-900" : "bg-white/90 text-slate-700"}`}>
                        {Number(p.stock) <= 5 ? `Only ${p.stock} left` : `${p.stock} in stock`}
                      </span>
                    </div>
                    <div className="p-5 space-y-2">
                      <h2 className="font-bold text-lg text-slate-900 leading-snug line-clamp-2">{p.title}</h2>
                      {p.description && <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>}
                      <p className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
                        {isDigital ? (
                          <Download className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Truck className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        {isDigital ? "Digital Download • Instant Delivery" : p.origin_warehouse || "UK Hub"} • <span className="font-mono">{p.sku || p.external_sku}</span>
                      </p>
                    </div>
                  </div>
                  <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-2xl font-extrabold text-slate-900">£{displayPrice.toFixed(2)}</span>
                        {hasSaving && <span className="text-xs text-slate-400 line-through">£{compareMsrp.toFixed(2)}</span>}
                      </div>
                      <span className="text-[10px] text-slate-500">
                        {isDigital ? "Instant digital PDF/ZIP download" : "Includes £4.50 tracked UK courier"}
                      </span>
                    </div>
                    <button
                      onClick={() => { setSelected(p); setQty(1); setClientSecret(null); setPaid(false); setErrorMsg(null); }}
                      className="bg-slate-900 hover:bg-[#C29545] hover:text-slate-950 text-white text-sm font-bold px-4 py-2.5 rounded-xl transition"
                    >
                      Buy Now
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
                <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-xl space-y-3 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <h4 className="font-bold text-emerald-900 text-lg">Order Confirmed!</h4>
                  <p className="text-sm text-emerald-800">Receipt sent to <strong>{address.email}</strong></p>
                  {selected.is_digital && selected.download_url ? (
                    <a
                      href={selected.download_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm px-4 py-2.5 rounded-xl"
                    >
                      <Download className="w-4 h-4" /> Download Architectural Set (.zip)
                    </a>
                  ) : (
                    tracking && (
                      <p className="text-xs font-mono bg-white px-3 py-1.5 rounded border border-emerald-200 inline-flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5" /> Tracking: {tracking}
                      </p>
                    )
                  )}
                </div>
              ) : (
                <>
                  <form onSubmit={startCheckout} className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <input required placeholder="Full Name" value={address.fullName} onChange={(e) => setAddress({ ...address, fullName: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                      <input required type="email" placeholder="Email for Receipt" value={address.email} onChange={(e) => setAddress({ ...address, email: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                    </div>
                    {!selected.is_digital && (
                      <>
                        <input required placeholder="Street Address" value={address.street1} onChange={(e) => setAddress({ ...address, street1: e.target.value })} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                        <div className="grid grid-cols-3 gap-3">
                          <input required placeholder="City" value={address.city} onChange={(e) => setAddress({ ...address, city: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                          <input required placeholder="Postcode" value={address.postalCode} onChange={(e) => setAddress({ ...address, postalCode: e.target.value })} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                          <input type="number" min={1} max={selected.stock} value={qty} onChange={(e) => setQty(Number(e.target.value))} className="border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                        </div>
                      </>
                    )}
                    {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}
                    {!clientSecret && (
                      <button type="submit" disabled={submitting} className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2.5 rounded-xl disabled:opacity-50">
                        {submitting ? (selected.is_digital ? "Preparing Payment..." : "Preparing Shipment & Payment...") : "Continue to Card Payment"}
                      </button>
                    )}
                  </form>

                  {clientSecret && (
                    <Elements stripe={stripePromise} options={{ clientSecret }}>
                      <GuestCardForm
                        clientSecret={clientSecret}
                        onSuccess={async (paymentIntentId: string) => {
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
                                shippingAddress: selected?.is_digital ? null : address,
                                isDigital: Boolean(selected?.is_digital),
                                downloadUrl: selected?.download_url || null,
                              }),
                            });
                          } catch (e) {
                            console.error("Receipt confirmation trigger error:", e);
                          }
                          setPaid(true);
                        }}
                      />
                    </Elements>
                  )}
                </>
              )}
              <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400 pt-2">
                <ShieldCheck className="w-4 h-4" /> Protected by Stripe {selected.is_digital ? "Instant Digital Fulfillment" : "& Shippo Automated Fulfillment"}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
