export type UserRole = "wholesaler" | "seller" | "customer" | "logistics" | "admin" | "managing_director";

export type PaymentMethodType = "bank_transfer" | "remittance" | "card";

export type ShipmentStatus =
  | "pending_dispatch"
  | "label_generated"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "exception";

export interface UserProfile {
  id: string;
  role: UserRole;
  full_name: string;
  email: string;
  company_name: string | null;
  kyb_verified: boolean;
  webhook_secret?: string;
  stripe_connect_account_id?: string | null;
}

export interface Product {
  id: string;
  wholesalerId: string;
  wholesalerName: string;
  erpSource: string;
  sku: string;
  title: string;
  category: string;
  wholesalePrice: number;
  msrp: number;
  stock: number;
  originWarehouse: string;
  logisticsPartner: string;
  imageUrl: string;
}

export interface DeliveryAddress {
  fullName: string;
  email: string;
  phone: string;
  street1: string;
  city: string;
  postalCode: string;
  countryCode: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  productId: string;
  productTitle: string;
  quantity: number;
  totalAmount: number;
  wholesaleCut: number;
  sellerMargin: number;
  platformFee: number;
  paymentMethod: PaymentMethodType;
  paymentProvider: string;
  paymentStatus: "paid" | "pending_settlement";
  deliveryAddress: DeliveryAddress;
  carrier: string;
  trackingNumber: string;
  labelUrl?: string | null;
  shipmentStatus: ShipmentStatus;
  createdAt: string;
}
