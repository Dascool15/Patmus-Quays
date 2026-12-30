"use client";
import MarginSplitSimulator from "./MarginSplitSimulator";
import ExternalOrderImportModal from "./ExternalOrderImportModal";

import React, { useState, useEffect } from "react";
import StripeCardCheckoutModal from "@/components/StripeCardCheckoutModal";
import {
  Building2,
  Store,
  ShoppingBag,
  Truck,
  CheckCircle2,
  CreditCard,
  Landmark,
  Globe,
  Plus,
  Check,
  ArrowRight,
  Package,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type {
  UserRole,
  UserProfile,
  Product,
  Order,
  PaymentMethodType,
  ShipmentStatus,
} from "@/types/marketplace";

const DEMO_PRODUCTS: Product[] = [
  {
    id: "prod-1",
    wholesalerId: "wh-101",
    wholesalerName: "Apex Global Electronics Ltd",
    erpSource: "SAP S/4HANA Sync",
    sku: "APX-ANC-900",
    title: "Studio ANC Wireless Headphones",
    category: "Audio & Tech",
    wholesalePrice: 68.0,
    msrp: 149.0,
    stock: 420,
    originWarehouse: "Birmingham Hub #2",
    logisticsPartner: "DHL Express / Shippo",
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&q=80",
  },
  {
    id: "prod-2",
    wholesalerId: "wh-102",
    wholesalerName: "Nordic Home & Roasters",
    erpSource: "Shopify Plus Wholesale API",
    sku: "NRD-ESP-44",
    title: "Barista Pro Espresso Machine",
    category: "Kitchen Appliances",
    wholesalePrice: 185.0,
    msrp: 340.0,
    stock: 95,
    originWarehouse: "Rotterdam Port Bonded",
    logisticsPartner: "FedEx Freight / Shippo",
    imageUrl: "https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=600&q=80",
  },
  {
    id: "prod-3",
    wholesalerId: "wh-101",
    wholesalerName: "Apex Global Electronics Ltd",
    erpSource: "SAP S/4HANA Sync",
    sku: "APX-PWR-20K",
    title: "GaN 100W Solar & PD Power Bank",
    category: "Mobile Power",
    wholesalePrice: 29.0,
    msrp: 69.0,
    stock: 1150,
    originWarehouse: "Birmingham Hub #2",
    logisticsPartner: "Royal Mail Tracked 24",
    imageUrl: "https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?w=600&q=80",
  },
];

interface Props {
  currentUser?: UserProfile;
}

export default function MarketplacePlatform({ currentUser }: Props) {
  const supabase = createClient();
  const initialRole: UserRole =
    currentUser?.role && currentUser.role !== "admin" && currentUser.role !== "managing_director"
      ? currentUser.role
      : "seller";

  const [role, setRole] = useState<UserRole>(initialRole);
  const [connectingStripe, setConnectingStripe] = useState(false);
  const [activeStripeModal, setActiveStripeModal] = useState<{ clientSecret: string; publishableKey?: string | null; orderNumber: string; amount: number } | null>(null);

  async function handleStripeConnect() {
    setConnectingStripe(true);
    try {
      const res = await fetch("/api/stripe/onboard", { method: "POST" });
      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      } else {
        alert(data.error || "Unable to start Stripe Connect onboarding.");
      }
    } finally {
      setConnectingStripe(false);
    }
  }
  const [products, setProducts] = useState<Product[]>(DEMO_PRODUCTS);
  const [showcaseIds, setShowcaseIds] = useState<string[]>(["prod-1", "prod-2"]);
  const [retailPrices, setRetailPrices] = useState<Record<string, number>>({
    "prod-1": 119.0,
    "prod-2": 279.0,
    "prod-3": 54.0,
  });

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("bank_transfer");
  const [address, setAddress] = useState({
    fullName: currentUser?.full_name || "Sarah Jenkins",
    email: currentUser?.email || "sarah.j@example.co.uk",
    phone: "+44 7700 900077",
    street1: "42 High Street, Wednesbury",
    city: "West Midlands",
    postalCode: "WS10 7HQ",
    countryCode: "GB",
  });
  const [isProcessing, setIsProcessing] = useState(false);
  const [orders, setOrders] = useState<Order[]>([]);
  const [dbConnected, setDbConnected] = useState(false);

  // Inline wholesaler edits & retailer price saving state
  const [editingProducts, setEditingProducts] = useState<Record<string, { stock: string; wholesalePrice: string }>>({});
  const [savingProductId, setSavingProductId] = useState<string | null>(null);
  const [savingRetailId, setSavingRetailId] = useState<string | null>(null);
  const [generatingLabelId, setGeneratingLabelId] = useState<string | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [dashboardBanner, setDashboardBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Wholesaler quick-add form
  const [newTitle, setNewTitle] = useState("");
  const [newWholesalePrice, setNewWholesalePrice] = useState("");
  const [newMsrp, setNewMsrp] = useState("");

  // Load live products, orders, and shipments from Supabase
  useEffect(() => {
    async function loadLiveWorkspace() {
      const { data, error } = await supabase
        .from("products")
        .select("*")
        .eq("is_active", true)
        .order("created_at", { ascending: false });

      if (error) {
        console.error("Supabase products load error:", error.message);
        return;
      }

      setDbConnected(true);
      if (data && data.length > 0) {
        const mapped: Product[] = data.map((row: any) => ({
          id: row.id,
          wholesalerId: row.wholesaler_id,
          wholesalerName: "Verified Wholesaler",
          erpSource: row.erp_source || "Direct Portal",
          sku: row.sku,
          title: row.title,
          category: row.category || "Wholesale Direct",
          wholesalePrice: Number(row.cost_gbp ?? row.wholesale_price_gbp ?? row.wholesale_price ?? 0),
          msrp: Number(row.retail_price_gbp ?? row.msrp ?? 0),
          stock: row.stock,
          originWarehouse: row.origin_warehouse,
          logisticsPartner: row.default_logistics_partner,
          imageUrl:
            row.image_url ||
            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80",
        }));
        setProducts(mapped);
        if (currentUser?.id) {
          const { data: sfRows } = await supabase
            .from("seller_storefronts")
            .select("product_id, retail_price, featured")
            .eq("seller_id", currentUser.id);
          if (sfRows && sfRows.length > 0) {
            setShowcaseIds(sfRows.filter((r: any) => r.featured !== false).map((r: any) => r.product_id));
            const savedPrices: Record<string, number> = {};
            sfRows.forEach((r: any) => {
              if (r.retail_price != null) savedPrices[r.product_id] = Number(r.retail_price);
            });
            setRetailPrices((prev) => ({ ...prev, ...savedPrices }));
          } else {
            setShowcaseIds(mapped.map((m) => m.id));
          }
        } else {
          setShowcaseIds(mapped.map((m) => m.id));
        }
      }

      const { data: orderRows } = await supabase
        .from("orders")
        .select("*, products(title), shipments(carrier, tracking_number, label_url, status)")
        .order("created_at", { ascending: false });

      if (orderRows && orderRows.length > 0) {
        const mappedOrders: Order[] = orderRows.map((o: any) => {
          const ship = Array.isArray(o.shipments) ? o.shipments[0] : o.shipments;
          return {
            id: o.id,
            orderNumber: o.order_number,
            productId: o.product_id || "",
            paymentStatus: o.payment_status || "paid",
            deliveryAddress: o.shipping_address || { fullName: "Customer", email: "", phone: "", street1: "", city: "", postalCode: "", countryCode: "GB" },
            productTitle: o.products?.title || "Wholesale Product",
            quantity: o.quantity,
            totalAmount: Number(o.total_amount),
            wholesaleCut: Number(o.wholesale_cut),
            sellerMargin: Number(o.seller_margin),
            platformFee: Number(o.platform_fee),
            paymentMethod: o.payment_method,
            paymentProvider: o.payment_provider,
            carrier: ship?.carrier || "Shippo Multi-Carrier",
            trackingNumber: ship?.tracking_number || "TRK-PENDING",
            labelUrl: ship?.label_url || null,
            shipmentStatus: (ship?.status || "label_generated") as ShipmentStatus,
            customerEmail: o.shipping_address?.email || currentUser?.email || "",
            shippingAddress: o.shipping_address
              ? `${o.shipping_address.street1}, ${o.shipping_address.city}, ${o.shipping_address.postalCode}`
              : "",
            createdAt: o.created_at,
          };
        });
        setOrders(mappedOrders);
      }
    }
    loadLiveWorkspace();
  }, [supabase, currentUser?.email]);

  const handleUpdateWholesaleSku = async (product: Product) => {
    const draft = editingProducts[product.id];
    if (!draft) return;
    const nextStock = Math.max(0, parseInt(draft.stock, 10) || 0);
    const nextWholesale = Math.max(0.01, parseFloat(draft.wholesalePrice) || product.wholesalePrice);
    setSavingProductId(product.id);
    setDashboardBanner(null);

    try {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === product.id ? { ...p, stock: nextStock, wholesalePrice: nextWholesale } : p
        )
      );
      if (dbConnected && !product.id.startsWith("prod-")) {
        const { error } = await supabase
          .from("products")
          .update({ stock: nextStock, wholesale_price: nextWholesale })
          .eq("id", product.id);
        if (error) throw new Error(error.message);
      }
      setEditingProducts((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      setDashboardBanner({ type: "ok", text: `Updated ${product.title} (${nextStock} units @ £${nextWholesale.toFixed(2)}).` });
    } catch (err: any) {
      setDashboardBanner({ type: "err", text: err.message || "Failed to update SKU." });
    } finally {
      setSavingProductId(null);
    }
  };

  const handleArchiveWholesaleSku = async (product: Product) => {
    setSavingProductId(product.id);
    try {
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      if (dbConnected && !product.id.startsWith("prod-")) {
        await supabase.from("products").update({ is_active: false }).eq("id", product.id);
      }
      setDashboardBanner({ type: "ok", text: `Archived ${product.title} from active catalogue.` });
    } finally {
      setSavingProductId(null);
    }
  };

  const handleSaveRetailPrice = async (product: Product) => {
    const price = retailPrices[product.id] || product.msrp;
    setSavingRetailId(product.id);
    setDashboardBanner(null);
    try {
      if (dbConnected && currentUser?.id && !product.id.startsWith("prod-")) {
        const { error } = await supabase.from("seller_storefronts").upsert(
          {
            seller_id: currentUser.id,
            product_id: product.id,
            retail_price: price,
            featured: showcaseIds.includes(product.id),
          },
          { onConflict: "seller_id,product_id" }
        );
        if (error) throw new Error(error.message);
      }
      setDashboardBanner({ type: "ok", text: `Saved retail price £${price.toFixed(2)} for ${product.title}.` });
    } catch (err: any) {
      setDashboardBanner({ type: "err", text: err.message || "Could not save retail price." });
    } finally {
      setSavingRetailId(null);
    }
  };

  const toggleShowcase = async (productId: string) => {
    const isCurrentlyFeatured = showcaseIds.includes(productId);
    setShowcaseIds((prev) =>
      isCurrentlyFeatured
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );

    if (dbConnected && currentUser?.id && !productId.startsWith("prod-")) {
      if (isCurrentlyFeatured) {
        await supabase
          .from("seller_storefronts")
          .delete()
          .eq("seller_id", currentUser.id)
          .eq("product_id", productId);
      } else {
        await supabase.from("seller_storefronts").upsert({
          seller_id: currentUser.id,
          product_id: productId,
          retail_price: retailPrices[productId] || 99.0,
          featured: true,
        });
      }
    }
  };

  const handleAddWholesaleProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle || !newWholesalePrice || !newMsrp) return;
    const wPrice = parseFloat(newWholesalePrice);
    const mPrice = parseFloat(newMsrp);
    const sku = `SKU-${Math.floor(1000 + Math.random() * 9000)}`;

    let createdId = `prod-${Date.now()}`;

    if (dbConnected && currentUser?.id) {
      const { data: inserted } = await supabase
        .from("products")
        .insert({
          wholesaler_id: currentUser.id,
          sku,
          title: newTitle,
          wholesale_price: wPrice,
          msrp: mPrice,
          stock: 250,
          origin_warehouse: "Birmingham Hub #2",
          default_logistics_partner: "Shippo Multi-Carrier",
          image_url:
            "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80",
        })
        .select()
        .single();

      if (inserted) {
        createdId = inserted.id;
      }
    }

    const created: Product = {
      id: createdId,
      wholesalerId: currentUser?.id || "wh-101",
      wholesalerName:
        currentUser?.company_name || currentUser?.full_name || "Apex Global Electronics Ltd",
      erpSource: "Direct Portal / REST API",
      sku,
      title: newTitle,
      category: "Wholesale Direct",
      wholesalePrice: wPrice,
      msrp: mPrice,
      stock: 250,
      originWarehouse: "Birmingham Hub #2",
      logisticsPartner: "Shippo Multi-Carrier",
      imageUrl: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80",
    };
    setProducts([created, ...products]);
    setRetailPrices((prev) => ({
      ...prev,
      [created.id]: Math.round((wPrice + mPrice) / 2),
    }));
    setNewTitle("");
    setNewWholesalePrice("");
    setNewMsrp("");
  };

  const [csvImporting, setCsvImporting] = useState(false);
  const [csvStatus, setCsvStatus] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleDownloadSampleCsv = () => {
    const sample = [
      "sku,title,category,wholesale_price,msrp,stock,origin_warehouse,logistics_partner,image_url",
      "TRD-GAN-140,140W GaN 4-Port Desktop Fast Charger,Consumer Electronics,32.50,69.99,420,Luton UK Hub,Royal Mail Tracked 24,https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=600&q=80",
      "TRD-COF-09,Precision Burr Coffee Grinder Pro,Home & Kitchen,44.00,94.00,180,Birmingham Hub #2,DPD Next Day,https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=600&q=80",
      "TRD-LED-22,Smart Ambient RGB Desk Light Bar,Smart Home,19.00,44.99,650,Manchester Fulfillment,Evri Tracked 48,https://images.unsplash.com/photo-1507473885765-e6ed057f782c?w=600&q=80",
      "TRD-PRT-04,Portable Thermal Label & Receipt Printer,Office & Creator Gear,24.50,54.99,310,Luton UK Hub,Royal Mail Tracked 24,https://images.unsplash.com/photo-1612815154858-60aa4c59eaa6?w=600&q=80"
    ].join("\n");
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "supplybridge-trending-catalogue-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvImporting(true);
    setCsvStatus(null);

    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) throw new Error("CSV must include a header row and at least one product row.");

      const parseRow = (line: string) => {
        const cols: string[] = [];
        let cur = "";
        let inQuotes = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            inQuotes = !inQuotes;
          } else if (ch === "," && !inQuotes) {
            cols.push(cur.trim());
            cur = "";
          } else {
            cur += ch;
          }
        }
        cols.push(cur.trim());
        return cols;
      };

      const headers = parseRow(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, ""));
      const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

      const iSku = idx(["sku", "item_code", "code"]);
      const iTitle = idx(["title", "name", "product_title", "product_name"]);
      const iCat = idx(["category", "department"]);
      const iWPrice = idx(["wholesale_price", "wholesale", "cost", "trade_price"]);
      const iMsrp = idx(["msrp", "retail_price", "rrp", "price"]);
      const iStock = idx(["stock", "qty", "quantity", "inventory"]);
      const iWh = idx(["origin_warehouse", "warehouse", "location"]);
      const iCarrier = idx(["logistics_partner", "carrier", "shipping"]);
      const iImg = idx(["image_url", "image", "photo"]);

      if (iTitle === -1 || iWPrice === -1 || iMsrp === -1) {
        throw new Error("CSV requires columns: title, wholesale_price, and msrp.");
      }

      const defaultImg = "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&q=80";
      const parsedItems = lines.slice(1).map((line, rIdx) => {
        const c = parseRow(line);
        const wPrice = parseFloat(c[iWPrice]?.replace(/[^0-9.]/g, "") || "0");
        const mPrice = parseFloat(c[iMsrp]?.replace(/[^0-9.]/g, "") || "0");
        const title = c[iTitle] || `Imported SKU #${rIdx + 1}`;
        const sku = (iSku !== -1 && c[iSku]) || `CSV-${Date.now().toString().slice(-4)}-${rIdx + 1}`;
        const stock = iStock !== -1 ? parseInt(c[iStock] || "100", 10) || 100 : 100;
        const warehouse = (iWh !== -1 && c[iWh]) || "Birmingham Hub #2";
        const carrier = (iCarrier !== -1 && c[iCarrier]) || "Shippo Multi-Carrier";
        const category = (iCat !== -1 && c[iCat]) || "Trending Catalogue";
        const imageUrl = (iImg !== -1 && c[iImg]?.startsWith("http")) ? c[iImg] : defaultImg;

        return { sku, title, category, wPrice, mPrice, stock, warehouse, carrier, imageUrl };
      }).filter((item) => item.wPrice > 0 && item.mPrice > item.wPrice);

      if (parsedItems.length === 0) {
        throw new Error("No valid rows found where msrp > wholesale_price.");
      }

      let createdProducts: Product[] = [];

      if (dbConnected && currentUser?.id) {
        const dbPayload = parsedItems.map((item) => ({
          wholesaler_id: currentUser.id,
          sku: item.sku,
          title: item.title,
          wholesale_price: item.wPrice,
          msrp: item.mPrice,
          stock: item.stock,
          origin_warehouse: item.warehouse,
          default_logistics_partner: item.carrier,
          image_url: item.imageUrl,
        }));

        const { data: insertedRows, error: insertErr } = await supabase
          .from("products")
          .insert(dbPayload)
          .select();

        if (insertErr) throw new Error(insertErr.message);

        createdProducts = (insertedRows || []).map((row: any, idx: number) => ({
          id: row.id,
          wholesalerId: row.wholesaler_id,
          wholesalerName: currentUser?.company_name || currentUser?.full_name || "Patmus Quays Wholesale",
          erpSource: "CSV Bulk Catalogue Feed",
          sku: row.sku,
          title: row.title,
          category: parsedItems[idx]?.category || "Trending Catalogue",
          wholesalePrice: Number(row.cost_gbp ?? row.wholesale_price_gbp ?? row.wholesale_price ?? 0),
          msrp: Number(row.retail_price_gbp ?? row.msrp ?? 0),
          stock: Number(row.stock),
          originWarehouse: row.origin_warehouse || "Birmingham Hub #2",
          logisticsPartner: row.default_logistics_partner || "Shippo Multi-Carrier",
          imageUrl: row.image_url || defaultImg,
        }));
      } else {
        createdProducts = parsedItems.map((item, idx) => ({
          id: `csv-${Date.now()}-${idx}`,
          wholesalerId: currentUser?.id || "wh-101",
          wholesalerName: currentUser?.company_name || currentUser?.full_name || "Patmus Quays Wholesale",
          erpSource: "CSV Bulk Catalogue Feed",
          sku: item.sku,
          title: item.title,
          category: item.category,
          wholesalePrice: item.wPrice,
          msrp: item.mPrice,
          stock: item.stock,
          originWarehouse: item.warehouse,
          logisticsPartner: item.carrier,
          imageUrl: item.imageUrl,
        }));
      }

      setProducts((prev) => [...createdProducts, ...prev]);
      setRetailPrices((prev) => {
        const next = { ...prev };
        createdProducts.forEach((p) => {
          next[p.id] = Math.round((p.wholesalePrice + p.msrp) / 2);
        });
        return next;
      });
      setCsvStatus({
        type: "ok",
        text: `Imported ${createdProducts.length} trending SKUs into live catalogue & Seller Showcase.`,
      });
    } catch (err: any) {
      setCsvStatus({ type: "err", text: err.message || "Failed to parse CSV file." });
    } finally {
      setCsvImporting(false);
      e.target.value = "";
    }
  };

  const handleCompleteCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProduct) return;
    setIsProcessing(true);

    const retailPrice = retailPrices[selectedProduct.id] || selectedProduct.msrp;

    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProduct.id.startsWith("prod-") ? null : selectedProduct.id,
          wholesalerId: selectedProduct.wholesalerId.startsWith("wh-")
            ? null
            : selectedProduct.wholesalerId,
          sellerId: currentUser?.id || null,
          productTitle: selectedProduct.title,
          quantity: 1,
          retailPrice,
          wholesalePrice: selectedProduct.wholesalePrice,
          paymentMethod,
          deliveryAddress: address,
          carrier: selectedProduct.logisticsPartner,
        }),
      });
      const data = await res.json();
      if (paymentMethod === "card" && data.clientSecret) {
        setActiveStripeModal({
          clientSecret: data.clientSecret,
          publishableKey: data.publishableKey,
          orderNumber: data.order?.order_number || data.transferGroup || "SB-CARD",
          amount: retailPrice,
        });
      }

      const providerLabels: Record<PaymentMethodType, string> = {
        bank_transfer: "Open Banking / Direct Bank Rail",
        remittance: "Wise Cross-Border Remittance",
        card: "Stripe Connect Split Card",
      };

      const newOrder: Order = {
        id: data.order?.id || `ord-${Date.now()}`,
        orderNumber:
          data.order?.order_number || `SB-${Math.floor(10000 + Math.random() * 90000)}`,
        productId: selectedProduct.id,
        productTitle: selectedProduct.title,
        quantity: 1,
        totalAmount: retailPrice,
        wholesaleCut: selectedProduct.wholesalePrice,
        sellerMargin: Number(
          (retailPrice - selectedProduct.wholesalePrice - retailPrice * 0.05).toFixed(2)
        ),
        platformFee: Number((retailPrice * 0.05).toFixed(2)),
        paymentMethod,
        paymentProvider: providerLabels[paymentMethod],
        paymentStatus: "paid",
        deliveryAddress: address,
        carrier: selectedProduct.logisticsPartner,
        trackingNumber: data.trackingNumber || `SHP-${Date.now().toString().slice(-6)}`,
        shipmentStatus: "label_generated",
        createdAt: new Date().toLocaleTimeString(),
      };

      setOrders([newOrder, ...orders]);
      setSelectedProduct(null);
      setRole("logistics");
    } finally {
      setIsProcessing(false);
    }
  };

  const generateShippoLabel = async (orderId: string) => {
    setGeneratingLabelId(orderId);
    setDashboardBanner(null);
    try {
      const res = await fetch("/api/shippo/create-label", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!json.success) {
        throw new Error(json.error || "Shippo label generation failed");
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId
            ? {
                ...o,
                carrier: json.carrier || o.carrier,
                trackingNumber: json.trackingNumber || o.trackingNumber,
                labelUrl: json.labelUrl || o.labelUrl,
                shipmentStatus: "label_generated",
              }
            : o
        )
      );
      setDashboardBanner({
        type: "ok",
        text: `Shippo waybill created (${json.carrier}: ${json.trackingNumber}).`,
      });
    } catch (err: any) {
      setDashboardBanner({
        type: "err",
        text: err.message || "Could not create Shippo label.",
      });
    } finally {
      setGeneratingLabelId(null);
    }
  };

  const advanceShipment = async (orderId: string, trackingNumber: string) => {
    const flow: ShipmentStatus[] = [
      "pending_dispatch",
      "label_generated",
      "in_transit",
      "out_for_delivery",
      "delivered",
    ];

    let nextStatus: ShipmentStatus = "in_transit";

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const nextIdx = Math.min(flow.indexOf(o.shipmentStatus) + 1, flow.length - 1);
        nextStatus = flow[nextIdx];
        return { ...o, shipmentStatus: nextStatus };
      })
    );

    if (dbConnected && !orderId.startsWith("ord-")) {
      await supabase
        .from("shipments")
        .update({ status: nextStatus })
        .eq("tracking_number", trackingNumber);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 max-h-[calc(100vh-5rem)] overflow-y-auto z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <a href="/" className="bg-[#F5F4F0] px-2 py-1 rounded-lg border border-[#C29545]/60 shadow-sm flex items-center shrink-0">
              <img
                src="/brand/patmus-quays-icon-512.png"
                alt="Patmus Quays"
                className="h-7 w-7 object-contain"
              />
            </a>
            <div>
              <span className="font-bold text-lg tracking-tight">Patmus Quays</span>
              <span
                className={`hidden sm:inline-block ml-2 text-xs px-2 py-0.5 rounded-full ${
                  dbConnected
                    ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                    : "bg-slate-800 text-blue-300"
                }`}
              >
                {dbConnected ? "Supabase Live Sync" : "B2B2C Payment & Logistics Rail"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {(currentUser?.role === "wholesaler" || currentUser?.role === "seller" || currentUser?.role === "admin" || currentUser?.role === "managing_director") && (
              currentUser?.stripe_connect_account_id ? (
                <button
                  onClick={handleStripeConnect}
                  disabled={connectingStripe}
                  title={currentUser.stripe_connect_account_id}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-900/70 border border-emerald-600/60 text-emerald-200 hover:bg-emerald-800/80 transition"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Stripe Payouts Active ({currentUser.stripe_connect_account_id.slice(0, 10)}...)
                </button>
              ) : (
                <button
                  onClick={handleStripeConnect}
                  disabled={connectingStripe}
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-60"
                >
                  <Landmark className="w-3.5 h-3.5" />
                  {connectingStripe ? "Connecting..." : "Connect Stripe Payouts"}
                </button>
              )
            )}
          <nav className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl overflow-x-auto">
            {(
              [
                { id: "wholesaler", label: "1. Wholesaler ERP", icon: Building2 },
                { id: "seller", label: "2. Seller Showcase", icon: Store },
                { id: "customer", label: "3. Buyer Checkout", icon: ShoppingBag },
                { id: "logistics", label: (currentUser?.role || "customer") === "customer" ? "4. Order Tracking" : "4. Logistics & Splits", icon: Truck },
              ] as const
            )
              .filter((tab) => {
                const userRole = currentUser?.role || "customer";
                if (userRole === "admin" || userRole === "managing_director" || userRole === "logistics") return true;
                return tab.id === userRole || tab.id === "logistics";
              })
              .map((tab) => {
              const Icon = tab.icon;
              const active = role === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRole(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition whitespace-nowrap ${
                    active
                      ? "bg-blue-600 text-white shadow"
                      : "text-slate-300 hover:text-white hover:bg-slate-700/60"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {(currentUser?.role === "managing_director" || currentUser?.role === "admin") && (
          <div className="mb-6 bg-gradient-to-r from-slate-900 to-indigo-950 text-white p-4 rounded-2xl border border-indigo-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="text-xs">
              <span className="uppercase tracking-wider font-bold text-indigo-300 block">
                Managing Director Workspace Preview
              </span>
              <span className="text-slate-200">
                Instantly switch between Wholesaler supply operations, Retailer storefront margins, and Buyer checkout:
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: "wholesaler", label: "Wholesaler View" },
                { id: "seller", label: "Retailer View" },
                { id: "customer", label: "Buyer Storefront" },
                { id: "logistics", label: "Splits & Logistics" },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setRole(v.id as UserRole)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                    role === v.id
                      ? "bg-white text-slate-900 shadow"
                      : "bg-white/10 hover:bg-white/20 text-white"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        )}
        {role === "wholesaler" && (
          <div className="space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Wholesaler Supply & ERP Bridge
                </h1>
                <p className="text-slate-600 text-sm mt-1">
                  Connected to existing supplier warehouse APIs, bank settlement rails, and pre-linked courier networks.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                <RefreshCw className="w-4 h-4" />
                ERP & Shippo Webhooks Active
              </div>
            </div>

            <form
              onSubmit={handleAddWholesaleProduct}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-4 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Product Title
                </label>
                <input
                  type="text"
                  placeholder="e.g., Smart Industrial Sensor"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Wholesale Price (£)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="45.00"
                  value={newWholesalePrice}
                  onChange={(e) => setNewWholesalePrice(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Suggested Retail MSRP (£)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="99.00"
                  value={newMsrp}
                  onChange={(e) => setNewMsrp(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  required
                />
              </div>
              <button
                type="submit"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-2 px-4 rounded-lg text-sm flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Publish to Seller Network
              </button>
            </form>

            <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-600/30 text-blue-300 border border-blue-500/40">
                    Bulk Feed Ingestion
                  </span>
                  <h2 className="text-base font-bold">1-Click CSV Trending Catalogue Importer</h2>
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Upload supplier trade sheets (<code className="text-blue-300">sku, title, category, wholesale_price, msrp, stock, origin_warehouse, logistics_partner, image_url</code>) with automatic margin &amp; 8% take-rate validation.
                </p>
                {csvStatus && (
                  <p className={`text-xs font-medium mt-2 ${csvStatus.type === "ok" ? "text-emerald-400" : "text-rose-400"}`}>
                    {csvStatus.text}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadSampleCsv}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
                >
                  Download Trending CSV Template
                </button>
                <label className="cursor-pointer px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition">
                  {csvImporting ? "Importing SKUs..." : "Upload Supplier CSV"}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    disabled={csvImporting}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {showImportModal && (
              <ExternalOrderImportModal
                sellerId={currentUser?.id}
                onClose={() => setShowImportModal(false)}
                onImported={(msg) => setDashboardBanner({ type: "ok", text: msg })}
              />
            )}

            {dashboardBanner && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold ${
                  dashboardBanner.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {dashboardBanner.text}
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Active SKUs</span>
                <p className="text-2xl font-bold text-slate-900 mt-1">{products.length}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Warehouse Stock</span>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {products.reduce((acc, p) => acc + (Number(p.stock) || 0), 0).toLocaleString()} units
                </p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Orders to Fulfill</span>
                <p className="text-2xl font-bold text-amber-600 mt-1">
                  {orders.filter((o) => o.shipmentStatus !== "delivered").length}
                </p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Wholesale Payouts</span>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  £{orders.reduce((acc, o) => acc + (Number(o.wholesaleCut) || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>

            {orders.filter((o) => o.shipmentStatus !== "delivered").length > 0 && (
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-slate-900">
                    Active Warehouse Dispatch Queue
                  </h2>
                  <button
                    type="button"
                    onClick={() => setRole("logistics")}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Open Full Split Ledger →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {orders
                    .filter((o) => o.shipmentStatus !== "delivered")
                    .slice(0, 5)
                    .map((ord) => (
                      <div
                        key={ord.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold text-blue-600 mr-2">
                            {ord.orderNumber}
                          </span>
                          <span className="font-semibold text-slate-900">{ord.productTitle}</span>
                          <span className="text-slate-500 ml-2">
                            (Qty {ord.quantity} • Payout £{ord.wholesaleCut.toFixed(2)})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                            {ord.trackingNumber}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full font-bold uppercase bg-amber-100 text-amber-800">
                            {ord.shipmentStatus.replace(/_/g, " ")}
                          </span>
                          {ord.labelUrl ? (
                            <a
                              href={ord.labelUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 rounded-lg font-semibold"
                            >
                              PDF Waybill ↗
                            </a>
                          ) : (
                            <button
                              type="button"
                              disabled={generatingLabelId === ord.id}
                              onClick={() => generateShippoLabel(ord.id)}
                              className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg font-semibold disabled:opacity-50"
                            >
                              {generatingLabelId === ord.id ? "Creating Label..." : "Buy Shippo Label"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => advanceShipment(ord.id, ord.trackingNumber)}
                            className="bg-slate-900 hover:bg-slate-800 text-white px-3 py-1 rounded-lg font-semibold"
                          >
                            Advance Dispatch
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {products.map((p) => {
                const draft = editingProducts[p.id];
                const isEditing = Boolean(draft);
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col"
                  >
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-5 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-mono">{p.sku}</span>
                          <span className="bg-slate-100 px-2 py-0.5 rounded">{p.erpSource}</span>
                        </div>
                        <h3 className="font-bold text-slate-900">{p.title}</h3>
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between pt-2 border-t border-slate-100">
                          <div>
                            <span className="text-xs text-slate-500 block">Wholesale Cost</span>
                            {isEditing ? (
                              <input
                                type="number"
                                step="0.01"
                                value={draft.wholesalePrice}
                                onChange={(e) =>
                                  setEditingProducts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, wholesalePrice: e.target.value },
                                  }))
                                }
                                className="w-24 mt-0.5 px-2 py-1 border border-blue-400 rounded text-sm font-bold text-blue-700"
                              />
                            ) : (
                              <span className="text-lg font-bold text-blue-600">
                                £{p.wholesalePrice.toFixed(2)}
                              </span>
                            )}
                          </div>
                          <div className="text-right">
                            <span className="text-xs text-slate-500 block">MSRP</span>
                            <span className="text-sm font-semibold text-slate-700">
                              £{p.msrp.toFixed(2)}
                            </span>
                          </div>
                        </div>

                        <div className="text-xs text-slate-500 flex items-center justify-between pt-1">
                          <span>Warehouse: {p.originWarehouse}</span>
                          {isEditing ? (
                            <label className="flex items-center gap-1 font-semibold text-slate-700">
                              Stock:
                              <input
                                type="number"
                                value={draft.stock}
                                onChange={(e) =>
                                  setEditingProducts((prev) => ({
                                    ...prev,
                                    [p.id]: { ...draft, stock: e.target.value },
                                  }))
                                }
                                className="w-20 px-2 py-0.5 border border-blue-400 rounded text-right"
                              />
                            </label>
                          ) : (
                            <span className={p.stock < 25 ? "text-amber-600 font-bold" : ""}>
                              Stock: {p.stock}
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          {isEditing ? (
                            <>
                              <button
                                type="button"
                                disabled={savingProductId === p.id}
                                onClick={() => handleUpdateWholesaleSku(p)}
                                className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold py-1.5 px-3 rounded-lg"
                              >
                                {savingProductId === p.id ? "Saving..." : "Save Changes"}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProducts((prev) => {
                                    const copy = { ...prev };
                                    delete copy[p.id];
                                    return copy;
                                  })
                                }
                                className="text-xs text-slate-500 hover:text-slate-800 px-2 py-1.5"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProducts((prev) => ({
                                    ...prev,
                                    [p.id]: {
                                      stock: String(p.stock),
                                      wholesalePrice: String(p.wholesalePrice),
                                    },
                                  }))
                                }
                                className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold py-1.5 px-3 rounded-lg"
                              >
                                Edit Price / Stock
                              </button>
                              <button
                                type="button"
                                disabled={savingProductId === p.id}
                                onClick={() => handleArchiveWholesaleSku(p)}
                                className="text-xs text-rose-600 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg font-medium"
                              >
                                Archive
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {role === "seller" && (
          <div className="space-y-6">
            <MarginSplitSimulator products={products} perspective="seller" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  Retailer Storefront &amp; Margin Control
                </h1>
                <p className="text-slate-600 text-sm mt-1">
                  Curate verified wholesaler inventory, set your retail markup, and sync live listings to your storefront.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href="/shop"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Open Public /shop ↗
                </a>
                <a
                  href={`/api/products/export${currentUser?.id ? `?sellerId=${currentUser.id}` : ""}`}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Download TikTok / eBay CSV Feed
                </a>
                <button
                  type="button"
                  onClick={() => setShowImportModal(true)}
                  className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Import External Orders (CSV)
                </button>
                <a
                  href={`/api/orders/export-tracking${currentUser?.id ? `?sellerId=${currentUser.id}` : ""}`}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                >
                  Export Tracking CSV
                </a>
                <button
                  onClick={() => setRole("customer")}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2"
                >
                  Preview Storefront ({showcaseIds.length} items)
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {dashboardBanner && (
              <div
                className={`p-3.5 rounded-xl border text-xs font-semibold ${
                  dashboardBanner.type === "ok"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                {dashboardBanner.text}
              </div>
            )}

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Featured SKUs</span>
                <p className="text-2xl font-bold text-blue-600 mt-1">
                  {showcaseIds.length} / {products.length}
                </p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Avg Net Margin</span>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {products.length > 0
                    ? (
                        products.reduce((acc, p) => {
                          const sp = retailPrices[p.id] || p.msrp;
                          const net = sp - p.wholesalePrice - sp * 0.05;
                          return acc + (sp > 0 ? (net / sp) * 100 : 0);
                        }, 0) / products.length
                      ).toFixed(1)
                    : "0.0"}
                  %
                </p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Storefront Orders</span>
                <p className="text-2xl font-bold text-slate-900 mt-1">{orders.length}</p>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
                <span className="text-xs font-semibold text-slate-500 uppercase">Realized Net Profit</span>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  £{orders.reduce((acc, o) => acc + (Number(o.sellerMargin) || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Channel &amp; Stock Sync Status</span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {products.filter((item) => Number(item.stock || 0) > 0).length} Active SKUs
                  </span>
                  {products.filter((item) => Number(item.stock || 0) <= 0).length > 0 ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                      {products.filter((item) => Number(item.stock || 0) <= 0).length} Out of Stock
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                      0 Out of Stock
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600">
                  Sync live GBP catalog feeds to TikTok Shop &amp; eBay or export Shippo tracking numbers for marketplace dispatch confirmation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={`/api/products/export${currentUser?.id ? `?sellerId=${currentUser.id}` : ""}`}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200"
                >
                  Catalog CSV Feed ↗
                </a>
                <a
                  href={`/api/orders/export-tracking${currentUser?.id ? `?sellerId=${currentUser.id}` : ""}`}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200"
                >
                  Tracking Sync CSV ↗
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {products.map((p) => {
                const isSelected = showcaseIds.includes(p.id);
                const sellerPrice = retailPrices[p.id] || p.msrp;
                const rawNetMargin = sellerPrice - p.wholesalePrice - sellerPrice * 0.05;
                const marginPct = sellerPrice > 0 ? (rawNetMargin / sellerPrice) * 100 : 0;

                return (
                  <div
                    key={p.id}
                    className={`bg-white rounded-2xl border-2 transition overflow-hidden shadow-sm flex flex-col ${
                      isSelected ? "border-blue-600" : "border-slate-200"
                    }`}
                  >
                    <img
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-5 space-y-4 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-blue-600">{p.wholesalerName}</span>
                          <span className="text-slate-500">{p.stock} in stock</span>
                        </div>
                        <h3 className="font-bold text-slate-900 mt-0.5">{p.title}</h3>
                      </div>

                      <div className="space-y-3">
                        <div className="bg-slate-50 p-3 rounded-xl space-y-2 text-sm">
                          <div className="flex justify-between text-slate-600">
                            <span>Wholesale Cost:</span>
                            <span className="font-semibold">£{p.wholesalePrice.toFixed(2)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-600">Your Retail Price (£):</span>
                            <div className="flex items-center gap-1.5">
                              <input
                                type="number"
                                step="0.50"
                                value={sellerPrice}
                                onChange={(e) =>
                                  setRetailPrices({
                                    ...retailPrices,
                                    [p.id]: parseFloat(e.target.value) || p.wholesalePrice,
                                  })
                                }
                                className="w-24 text-right font-bold border border-slate-300 rounded px-2 py-1 bg-white"
                              />
                              <button
                                type="button"
                                disabled={savingRetailId === p.id}
                                onClick={() => handleSaveRetailPrice(p)}
                                className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                              >
                                {savingRetailId === p.id ? "..." : "Save"}
                              </button>
                            </div>
                          </div>
                          <div
                            className={`flex justify-between font-semibold pt-1 border-t border-slate-200 ${
                              rawNetMargin >= 0 ? "text-emerald-700" : "text-rose-600"
                            }`}
                          >
                            <span>Your Net Profit ({marginPct.toFixed(0)}%):</span>
                            <span>£{rawNetMargin.toFixed(2)}</span>
                          </div>
                        </div>

                        <button
                          onClick={() => toggleShowcase(p.id)}
                          className={`w-full py-2.5 px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 transition ${
                            isSelected
                              ? "bg-emerald-600 text-white"
                              : "bg-slate-900 hover:bg-slate-800 text-white"
                          }`}
                        >
                          {isSelected ? (
                            <>
                              <Check className="w-4 h-4" /> Featured in Your Store
                            </>
                          ) : (
                            <>
                              <Plus className="w-4 h-4" /> Add to My Showcase
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {role === "customer" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <h1 className="text-2xl font-bold text-slate-900">
                  Curated Seller Storefront
                </h1>
                <p className="text-slate-600 text-sm mt-1">
                  Select an item for instant checkout with bank rails, remittance, or card and direct supplier dispatch.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {products
                  .filter((p) => showcaseIds.includes(p.id))
                  .map((p) => {
                    const price = retailPrices[p.id] || p.msrp;
                    return (
                      <div
                        key={p.id}
                        className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm flex flex-col"
                      >
                        <img
                          src={p.imageUrl}
                          alt={p.title}
                          className="w-full h-48 object-cover"
                        />
                        <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                          <div>
                           {p.msrp > price && (
            <span className="inline-block bg-emerald-50 text-emerald-700 text-xs font-semibold px-2 py-0.5 rounded-full">
              Save £{(p.msrp - price).toFixed(2)} off MSRP
            </span>
          )}
                            <h3 className="font-bold text-lg text-slate-900 mt-2">
                              {p.title}
                            </h3>
                            <p className="text-xs text-slate-500 mt-1">
                              Dispatched via {p.logisticsPartner || "Verified UK Courier"}
                            </p>
                          </div>

                          <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                            <div>
                              <span className="text-xs text-slate-400 line-through block">
                                £{p.msrp.toFixed(2)}
                              </span>
                              <span className="text-xl font-bold text-slate-900">
                                £{(price + 4.5).toFixed(2)}
                              </span>
                            </div>
                            <button
                              onClick={() => setSelectedProduct(p)}
                              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-sm font-semibold"
                            >
                              Buy Now
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm h-fit sticky top-24 max-h-[calc(100vh-5rem)] overflow-y-auto">
              <h2 className="font-bold text-lg text-slate-900 mb-4">
                One-Click Checkout & Delivery
              </h2>
              {!selectedProduct ? (
                <div className="text-center py-12 text-slate-500 text-sm border-2 border-dashed border-slate-200 rounded-xl">
                  Click <strong>Buy Now</strong> on any product to configure delivery address and payment rail.
                </div>
              ) : (
                <form onSubmit={handleCompleteCheckout} className="space-y-4">
                  <div className="p-3 bg-blue-50 rounded-xl border border-blue-100 flex justify-between items-center">
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        {selectedProduct.title}
                      </p>
                      <p className="text-xs text-slate-600">
                        Carrier: {selectedProduct.logisticsPartner}
                      </p>
                    </div>
                    <span className="font-bold text-blue-700">
                      £{((retailPrices[selectedProduct.id] || selectedProduct.msrp) + 4.5).toFixed(2)}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Delivery Address
                    </label>
                    <input
                      type="text"
                      value={address.fullName}
                      onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                      placeholder="Recipient Full Name"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      required
                    />
                    <input
                      type="text"
                      value={address.street1}
                      onChange={(e) => setAddress({ ...address, street1: e.target.value })}
                      placeholder="Street Address"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      required
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={address.city}
                        onChange={(e) => setAddress({ ...address, city: e.target.value })}
                        placeholder="City"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                        required
                      />
                      <input
                        type="text"
                        value={address.postalCode}
                        onChange={(e) =>
                          setAddress({ ...address, postalCode: e.target.value })
                        }
                        placeholder="Postcode"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                      Payment & Settlement Rail
                    </label>
                    {[
                      {
                        id: "bank_transfer",
                        label: "Direct Bank Link (Open Banking)",
                        icon: Landmark,
                      },
                      {
                        id: "remittance",
                        label: "Money Remittance (Wise Rail)",
                        icon: Globe,
                      },
                      {
                        id: "card",
                        label: "Debit / Credit Card (Stripe Connect)",
                        icon: CreditCard,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      return (
                        <button
                          type="button"
                          key={opt.id}
                          onClick={() => setPaymentMethod(opt.id as PaymentMethodType)}
                          className={`w-full flex items-center gap-2.5 p-2.5 rounded-xl border text-left text-xs font-medium transition ${
                            paymentMethod === opt.id
                              ? "border-blue-600 bg-blue-50 text-blue-900"
                              : "border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <Icon className="w-4 h-4 text-blue-600 shrink-0" />
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 px-4 rounded-xl text-sm flex items-center justify-center gap-2 shadow-sm"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {isProcessing ? "Routing Split Payment & Label..." : "Confirm & Pay Now"}
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {role === "logistics" && (
          <div className="space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h1 className="text-2xl font-bold text-slate-900">
                Logistics Dispatch & Automated Split Ledger
              </h1>
              <p className="text-slate-600 text-sm mt-1">
                Live view of customer orders routed to wholesaler fulfillment hubs and automatic multi-party payment splits.
              </p>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
                <Package className="w-10 h-10 text-slate-400 mx-auto" />
                <p className="text-slate-600 font-medium">No live orders yet.</p>
                <button
                  onClick={() => setRole("customer")}
                  className="text-blue-600 text-sm font-semibold hover:underline"
                >
                  Go to Buyer Checkout to place a test order →
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((ord) => (
                  <div
                    key={ord.id}
                    className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 lg:grid-cols-4 gap-6 items-center"
                  >
                    <div>
                      <span className="text-xs font-mono font-bold text-blue-600">
                        {ord.orderNumber}
                      </span>
                      <h3 className="font-bold text-slate-900">{ord.productTitle}</h3>
                      <p className="text-xs text-slate-500 mt-1">
                        To: {ord.deliveryAddress.fullName}, {ord.deliveryAddress.street1},{" "}
                        {ord.deliveryAddress.postalCode}
                      </p>
                    </div>

                    <div className="bg-slate-50 p-3 rounded-xl text-xs space-y-1">
                      <p className="font-semibold text-slate-700">{ord.paymentProvider}</p>
                      {(currentUser?.role || "customer") === "customer" ? (
                        <div className="flex justify-between text-slate-600">
                          <span>Total Paid:</span>
                          <span className="font-bold text-slate-900">
                            £{(ord.wholesaleCut + ord.sellerMargin + ord.platformFee).toFixed(2)}
                          </span>
                        </div>
                      ) : (
                        <>
                          <div className="flex justify-between text-slate-600">
                            <span>Wholesaler Payout:</span>
                            <span className="font-bold text-slate-900">
                              £{ord.wholesaleCut.toFixed(2)}
                            </span>
                          </div>
                          <div className="flex justify-between text-emerald-700">
                            <span>Seller Margin:</span>
                            <span className="font-bold">£{ord.sellerMargin.toFixed(2)}</span>
                          </div>
                          <div className="flex justify-between text-blue-700">
                            <span>Platform Fee (5%):</span>
                            <span className="font-bold">£{ord.platformFee.toFixed(2)}</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="text-xs space-y-1">
                      <span className="text-slate-500 block">Carrier & Waybill</span>
                      <span className="font-semibold text-slate-900 block">{ord.carrier}</span>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className="font-mono bg-slate-100 px-2 py-0.5 rounded inline-block">
                          {ord.trackingNumber}
                        </span>
                        {ord.labelUrl ? (
                          <a
                            href={ord.labelUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 underline"
                          >
                            Download Label PDF
                          </a>
                        ) : (
                          !ord.id.startsWith("ord-") && (
                            <button
                              type="button"
                              disabled={generatingLabelId === ord.id}
                              onClick={() => generateShippoLabel(ord.id)}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-800 underline disabled:opacity-50"
                            >
                              {generatingLabelId === ord.id ? "Generating Label..." : "Generate Shippo Label"}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-2">
                      <span className="px-3 py-1 rounded-full text-xs font-bold uppercase bg-amber-100 text-amber-800">
                        {ord.shipmentStatus.replace(/_/g, " ")}
                      </span>
                      {(currentUser?.role || "customer") !== "customer" && (
                        <button
                          onClick={() => advanceShipment(ord.id, ord.trackingNumber)}
                          className="text-xs bg-slate-900 hover:bg-slate-800 text-white px-3 py-1.5 rounded-lg font-medium"
                        >
                          Advance Tracking Status
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
          {activeStripeModal && (
        <StripeCardCheckoutModal
          clientSecret={activeStripeModal.clientSecret}
          publishableKey={activeStripeModal.publishableKey}
          orderNumber={activeStripeModal.orderNumber}
          amount={activeStripeModal.amount}
          onSuccess={() => {
            setActiveStripeModal(null);
          }}
          onClose={() => setActiveStripeModal(null)}
        />
      )}
</div>
  );
}
