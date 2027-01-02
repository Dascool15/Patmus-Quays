"use client";

import React, { useMemo, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { ShieldCheck, X, Lock } from "lucide-react";

interface CardFormProps {
  orderNumber: string;
  amount: number;
  onSuccess: () => void;
  onClose: () => void;
}

function CardPaymentForm({ orderNumber, amount, onSuccess, onClose }: CardFormProps) {
  const stripe = useStripe();
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    setErrorMessage(null);

    const { error, paymentIntent } = await stripe.confirmPayment({
      elements,
      redirect: "if_required",
    });

    if (error) {
      setErrorMessage(error.message || "Card payment failed.");
      setSubmitting(false);
    } else if (paymentIntent && paymentIntent.status === "succeeded") {
      setSubmitting(false);
      onSuccess();
    } else {
      setSubmitting(false);
      onSuccess();
    }
  };

  return (
    <form onSubmit={handleConfirm} className="flex flex-col flex-1 min-h-0 space-y-4">
      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between text-xs">
        <span className="text-slate-600">
          Order <strong className="text-slate-900">{orderNumber}</strong>
        </span>
        <span className="font-bold text-slate-900 text-sm">£{amount.toFixed(2)}</span>
      </div>

      <div className="overflow-y-auto flex-1 min-h-0 pr-1"><PaymentElement onLoadError={(e) => setErrorMessage(e.error?.message || "Stripe Elements failed to load. Ensure NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY matches the same Stripe account as STRIPE_SECRET_KEY.")} /></div>

      {errorMessage && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {errorMessage}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0"><label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer mb-3">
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
          type="button"
          onClick={onClose}
          
        disabled={submitting}
          className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!stripe || !waiverAccepted || submitting}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Lock className="w-3.5 h-3.5" />
          {submitting ? "Authorizing..." : `Pay £${amount.toFixed(2)}`}
        </button>
      </div>
    </form>
  );
}

interface ModalProps {
  clientSecret: string;
  publishableKey?: string | null;
  orderNumber: string;
  amount: number;
  onSuccess: () => void;
  onClose: () => void;
}

export default function StripeCardCheckoutModal({
  clientSecret,
  publishableKey,
  orderNumber,
  amount,
  onSuccess,
  onClose,
}: ModalProps) {
  const resolvedKey =
    publishableKey || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";

  const stripePromise = useMemo(
    () => (resolvedKey ? loadStripe(resolvedKey) : null),
    [resolvedKey]
  );

  if (!stripePromise) {
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Missing Publishable Key</h3>
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>
          <p className="text-xs text-slate-600">
            Add <code>NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY</code> (<code>pk_test_...</code>) to Vercel Environment Variables on the <code>patmus-quays</code> project and redeploy.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[90vh] flex flex-col p-6 space-y-4 shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 shrink-0">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600" />
            <h3 className="font-bold text-slate-900 text-base">
              Stripe Connect Split Checkout
            </h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <Elements stripe={stripePromise} options={{ clientSecret }}>
          <CardPaymentForm
            orderNumber={orderNumber}
            amount={amount}
            onSuccess={onSuccess}
            onClose={onClose}
          />
        </Elements>
      </div>
    </div>
  );
}
