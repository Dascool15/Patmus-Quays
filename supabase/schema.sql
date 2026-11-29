-- ============================================================================
-- SupplyBridge Complete PostgreSQL Schema & Row-Level Security (RLS)
-- Paste into Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE user_role AS ENUM (
  'wholesaler',
  'seller',
  'customer',
  'logistics',
  'admin'
);

CREATE TYPE payment_method_type AS ENUM (
  'bank_transfer',
  'remittance',
  'card'
);

CREATE TYPE payment_status_type AS ENUM (
  'pending_settlement',
  'paid',
  'failed',
  'refunded'
);

CREATE TYPE shipment_status_type AS ENUM (
  'pending_dispatch',
  'label_generated',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'exception'
);

-- 1. User Profiles (Extends Supabase auth.users)
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'customer',
  full_name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  company_name TEXT,
  phone TEXT,
  stripe_connect_account_id TEXT,
  wise_recipient_id TEXT,
  bank_account_last4 TEXT,
  kyb_verified BOOLEAN NOT NULL DEFAULT FALSE,
  erp_provider TEXT,
  webhook_secret TEXT DEFAULT encode(gen_random_bytes(24), 'hex'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Wholesaler Master Product Catalog
CREATE TABLE public.products (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  wholesaler_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sku TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL DEFAULT 'Wholesale Direct',
  erp_source TEXT NOT NULL DEFAULT 'Direct Portal',
  wholesale_price NUMERIC(10, 2) NOT NULL CHECK (wholesale_price >= 0),
  msrp NUMERIC(10, 2) NOT NULL CHECK (msrp >= wholesale_price),
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  origin_warehouse TEXT NOT NULL DEFAULT 'Main Fulfillment Hub',
  default_logistics_partner TEXT NOT NULL DEFAULT 'Shippo Multi-Carrier',
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (wholesaler_id, sku)
);

-- 3. Seller Curated Storefronts
CREATE TABLE public.seller_storefronts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  retail_price NUMERIC(10, 2) NOT NULL CHECK (retail_price > 0),
  featured BOOLEAN NOT NULL DEFAULT TRUE,
  custom_headline TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (seller_id, product_id)
);

-- 4. Customer Saved Delivery Addresses
CREATE TABLE public.delivery_addresses (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  street1 TEXT NOT NULL,
  street2 TEXT,
  city TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country_code CHAR(2) NOT NULL DEFAULT 'GB',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Orders & Automated Split-Payment Ledger
CREATE TABLE public.orders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number TEXT UNIQUE NOT NULL DEFAULT ('SB-' || FLOOR(100000 + RANDOM() * 900000)::TEXT),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  wholesaler_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  total_amount NUMERIC(10, 2) NOT NULL,
  wholesale_cut NUMERIC(10, 2) NOT NULL,
  seller_margin NUMERIC(10, 2) NOT NULL,
  platform_fee NUMERIC(10, 2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'GBP',
  payment_method payment_method_type NOT NULL,
  payment_provider TEXT NOT NULL,
  payment_status payment_status_type NOT NULL DEFAULT 'pending_settlement',
  stripe_payment_intent_id TEXT,
  transfer_group TEXT,
  shipping_address JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Shipments & Multi-Carrier Logistics Tracking
CREATE TABLE public.shipments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID UNIQUE NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  logistics_partner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  carrier TEXT NOT NULL,
  shippo_shipment_id TEXT,
  tracking_number TEXT UNIQUE NOT NULL,
  label_url TEXT,
  status shipment_status_type NOT NULL DEFAULT 'pending_dispatch',
  tracking_events JSONB NOT NULL DEFAULT '[]'::JSONB,
  dispatched_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_products_wholesaler ON public.products(wholesaler_id);
CREATE INDEX idx_storefronts_seller ON public.seller_storefronts(seller_id);
CREATE INDEX idx_orders_customer ON public.orders(customer_id);
CREATE INDEX idx_orders_seller ON public.orders(seller_id);
CREATE INDEX idx_orders_wholesaler ON public.orders(wholesaler_id);
CREATE INDEX idx_shipments_tracking ON public.shipments(tracking_number);

-- Trigger: Auto-create public.profiles on auth.users signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, company_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'New User'),
    COALESCE((NEW.raw_user_meta_data->>'role')::user_role, 'customer'),
    NEW.raw_user_meta_data->>'company_name'
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Trigger: Decrement wholesaler stock when order is paid
CREATE OR REPLACE FUNCTION public.decrement_stock_on_paid_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT' AND NEW.payment_status = 'paid')
     OR (TG_OP = 'UPDATE' AND OLD.payment_status <> 'paid' AND NEW.payment_status = 'paid') THEN
    UPDATE public.products
    SET stock = GREATEST(stock - NEW.quantity, 0),
        updated_at = NOW()
    WHERE id = NEW.product_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_order_paid_decrement_stock
  AFTER INSERT OR UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.decrement_stock_on_paid_order();

-- Enable Row-Level Security (RLS)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seller_storefronts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

-- Profiles Policies
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Business profiles visible to authenticated users"
  ON public.profiles FOR SELECT
  USING (auth.role() = 'authenticated' AND role IN ('wholesaler', 'seller', 'logistics'));

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Products Policies
CREATE POLICY "Active products are viewable by everyone"
  ON public.products FOR SELECT
  USING (is_active = TRUE OR auth.uid() = wholesaler_id);

CREATE POLICY "Wholesalers can insert their own products"
  ON public.products FOR INSERT
  WITH CHECK (auth.uid() = wholesaler_id AND public.get_my_role() = 'wholesaler');

CREATE POLICY "Wholesalers can update their own products"
  ON public.products FOR UPDATE
  USING (auth.uid() = wholesaler_id)
  WITH CHECK (auth.uid() = wholesaler_id);

CREATE POLICY "Wholesalers can delete their own products"
  ON public.products FOR DELETE
  USING (auth.uid() = wholesaler_id);

-- Seller Storefronts Policies
CREATE POLICY "Anyone can browse featured seller storefronts"
  ON public.seller_storefronts FOR SELECT
  USING (TRUE);

CREATE POLICY "Sellers can add products to their own showcase"
  ON public.seller_storefronts FOR INSERT
  WITH CHECK (auth.uid() = seller_id AND public.get_my_role() = 'seller');

CREATE POLICY "Sellers can update pricing on their own showcase"
  ON public.seller_storefronts FOR UPDATE
  USING (auth.uid() = seller_id)
  WITH CHECK (auth.uid() = seller_id);

CREATE POLICY "Sellers can remove products from their own showcase"
  ON public.seller_storefronts FOR DELETE
  USING (auth.uid() = seller_id);

-- Delivery Addresses Policies
CREATE POLICY "Customers manage their own saved addresses"
  ON public.delivery_addresses FOR ALL
  USING (auth.uid() = customer_id)
  WITH CHECK (auth.uid() = customer_id);

-- Orders Policies
CREATE POLICY "Order participants can view their relevant orders"
  ON public.orders FOR SELECT
  USING (
    auth.uid() = customer_id
    OR auth.uid() = seller_id
    OR auth.uid() = wholesaler_id
    OR public.get_my_role() IN ('logistics', 'admin')
  );

CREATE POLICY "Authenticated customers can create orders"
  ON public.orders FOR INSERT
  WITH CHECK (auth.uid() = customer_id);

-- Shipments Policies
CREATE POLICY "Order participants and logistics can view shipments"
  ON public.shipments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id
        AND (
          o.customer_id = auth.uid()
          OR o.seller_id = auth.uid()
          OR o.wholesaler_id = auth.uid()
        )
    )
    OR public.get_my_role() IN ('logistics', 'admin')
  );

CREATE POLICY "Logistics partners and wholesalers can update shipment status"
  ON public.shipments FOR UPDATE
  USING (
    public.get_my_role() IN ('logistics', 'admin')
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = shipments.order_id AND o.wholesaler_id = auth.uid()
    )
  );
