export async function sendOrderConfirmationEmail(params: {
  to: string;
  orderNumber: string;
  productTitle: string;
  quantity: number;
  totalAmount: number;
  trackingNumber?: string;
  trackingUrl?: string;
  carrier?: string;
  shippingAddress?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !params.to || !params.to.includes("@")) {
    return { sent: false, reason: "RESEND_API_KEY missing or invalid recipient" };
  }

  const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "")
    .replace(/[\r\n\t]/g, "")
    .replace(/^["']+|["']+$/g, "")
    .trim();
  const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
  const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Orders <orders@updates.patmusquays.com>";

  const trackingBlock = params.trackingNumber
    ? `<p style="margin:12px 0;padding:12px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
         <strong>Dispatch & Tracking:</strong> ${params.carrier || "UK Tracked Courier"} —
         ${
           params.trackingUrl
             ? `<a href="${params.trackingUrl}" style="color:#15803d;font-weight:bold;">${params.trackingNumber}</a>`
             : `<code>${params.trackingNumber}</code>`
         }
       </p>`
    : `<p style="margin:12px 0;color:#475569;">Your order is confirmed and queued for warehouse dispatch.</p>`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <h2 style="margin:0;font-size:18px;">SupplyBridge Order Confirmation</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Order #${params.orderNumber}</p>
      </div>
      <div style="padding:24px;">
        <p style="margin-top:0;">Thank you for your order with <strong>SupplyBridge</strong>. Your payment has been confirmed.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Item</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${params.productTitle} (x${params.quantity})</td>
          </tr>
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Total Paid</td>
            <td style="padding:8px 0;text-align:right;font-weight:700;">£${Number(params.totalAmount).toFixed(2)}</td>
          </tr>
          ${
            params.shippingAddress
              ? `<tr><td style="padding:8px 0;color:#64748b;">Delivery Address</td><td style="padding:8px 0;text-align:right;">${params.shippingAddress}</td></tr>`
              : ""
          }
        </table>
        ${trackingBlock}
        <p style="font-size:12px;color:#64748b;margin-top:24px;">
          Need help? Reply to this email or visit <a href="https://patmus-quays.vercel.app/shop">patmus-quays.vercel.app/shop</a>.
        </p>
      </div>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [params.to],
      subject: `Order Confirmed (#${params.orderNumber}) — SupplyBridge`,
      html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Resend email error:", err);
    return { sent: false, reason: err };
  }
  return { sent: true };
}


export async function sendWholesalerDispatchEmail(params: {
  to: string;
  orderNumber: string;
  productTitle: string;
  sku?: string;
  quantity: number;
  wholesalePayout: number;
  trackingNumber?: string;
  labelUrl?: string;
  carrier?: string;
  shippingAddress?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !params.to || !params.to.includes("@")) {
    return { sent: false, reason: "RESEND_API_KEY missing or invalid wholesaler email" };
  }

  const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "")
    .replace(/[\r\n\t]/g, "")
    .replace(/^["']+|["']+$/g, "")
    .trim();
  const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
  const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Dispatch <orders@updates.patmusquays.com>";

  const labelSection = params.labelUrl
    ? `<p style="margin:14px 0;"><a href="${params.labelUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;">Download Shippo Waybill PDF (${params.trackingNumber || "Label"})</a></p>`
    : params.trackingNumber
    ? `<p style="margin:14px 0;padding:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;"><strong>Tracking Reference:</strong> <code>${params.trackingNumber}</code> (${params.carrier || "Shippo Multi-Carrier"})</p>`
    : "";

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <h2 style="margin:0;font-size:18px;">New Wholesale Order Ready for Dispatch</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Order #${params.orderNumber} • SupplyBridge Fulfillment</p>
      </div>
      <div style="padding:24px;">
        <p style="margin-top:0;">A customer order for your catalog item has settled via Stripe Connect. Please dispatch within your 24–48h SLA.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Product</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${params.productTitle} ${params.sku ? `(${params.sku})` : ""} × ${params.quantity}</td>
          </tr>
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Your Wholesale Payout</td>
            <td style="padding:8px 0;text-align:right;font-weight:700;color:#15803d;">£${Number(params.wholesalePayout).toFixed(2)}</td>
          </tr>
          ${
            params.shippingAddress
              ? `<tr><td style="padding:8px 0;color:#64748b;">Ship To</td><td style="padding:8px 0;text-align:right;">${params.shippingAddress}</td></tr>`
              : ""
          }
        </table>
        ${labelSection}
        <p style="font-size:12px;color:#64748b;margin-top:20px;">
          Manage stock and dispatch status anytime in your <a href="https://patmus-quays.vercel.app/dashboard">SupplyBridge Wholesaler Portal</a>.
        </p>
      </div>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [params.to],
      subject: `Action Required: Dispatch Order #${params.orderNumber} — SupplyBridge`,
      html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Resend wholesaler dispatch email error:", err);
    return { sent: false, reason: err };
  }
  return { sent: true };
}


export async function sendCustomerTrackingEmail(params: {
  to: string;
  orderNumber: string;
  productTitle: string;
  quantity: number;
  carrier: string;
  trackingNumber: string;
  trackingUrl?: string;
  shippingAddress?: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || !params.to || !params.to.includes("@")) {
    return { sent: false, reason: "RESEND_API_KEY missing or invalid customer email" };
  }

  const cleanedFrom = (process.env.RESEND_FROM_EMAIL || "")
    .replace(/[\r\n\t]/g, "")
    .replace(/^["']+|["']+$/g, "")
    .trim();
  const validFormat = /^([^<>]+<[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+>|[^<>\s@]+@[^<>\s@]+\.[^<>\s@]+)$/.test(cleanedFrom);
  const fromEmail = validFormat ? cleanedFrom : "SupplyBridge Dispatch <orders@updates.patmusquays.com>";

  const trackingLink = params.trackingUrl
    ? `<a href="${params.trackingUrl}" style="display:inline-block;background:#2563eb;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;margin-top:8px;">View Waybill &amp; Tracking (${params.trackingNumber})</a>`
    : `<code style="background:#f1f5f9;padding:4px 8px;border-radius:6px;font-size:13px;">${params.trackingNumber}</code>`;

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#0f172a;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#0f172a;color:#ffffff;padding:20px 24px;">
        <h2 style="margin:0;font-size:18px;">Your SupplyBridge Order Has Dispatched</h2>
        <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Order #${params.orderNumber} • ${params.carrier}</p>
      </div>
      <div style="padding:24px;">
        <p style="margin-top:0;">Good news — your courier shipping label has been generated and your parcel is ready for carrier collection.</p>
        <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Item</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${params.productTitle} (×${params.quantity})</td>
          </tr>
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Courier</td>
            <td style="padding:8px 0;text-align:right;font-weight:600;">${params.carrier}</td>
          </tr>
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:8px 0;color:#64748b;">Tracking Number</td>
            <td style="padding:8px 0;text-align:right;font-family:monospace;font-weight:700;">${params.trackingNumber}</td>
          </tr>
          ${
            params.shippingAddress
              ? `<tr><td style="padding:8px 0;color:#64748b;">Delivery Address</td><td style="padding:8px 0;text-align:right;">${params.shippingAddress}</td></tr>`
              : ""
          }
        </table>
        <div style="margin:16px 0;padding:14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;">
          <strong style="color:#15803d;display:block;margin-bottom:6px;">Live Shipment Tracking</strong>
          <a href="https://patmus-quays.vercel.app/track" style="display:inline-block;background:#16a34a;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold;margin-right:8px;margin-top:4px;">Track Your Order Live</a>
          ${trackingLink}
        </div>
        <p style="font-size:12px;color:#64748b;margin-top:20px;">
          Questions about your delivery? Reply to this email or visit <a href="https://patmus-quays.vercel.app/shop">patmus-quays.vercel.app/shop</a>.
        </p>
      </div>
    </div>
  `;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: fromEmail,
      to: [params.to],
      subject: `Dispatched: Order #${params.orderNumber} (${params.carrier}) — SupplyBridge`,
      html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error("Resend customer tracking email error:", err);
    return { sent: false, reason: err };
  }
  return { sent: true };
}
