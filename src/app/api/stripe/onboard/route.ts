import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "sk_test_placeholder", {
  apiVersion: "2024-10-28.acacia" as any,
});

export async function POST(req: NextRequest) {
  try {
    if (!process.env.STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY.includes("...")) {
      return NextResponse.json({ error: "STRIPE_SECRET_KEY not configured" }, { status: 400 });
    }
    const supabase = await createServerSupabaseClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const adminSupabase = createAdminSupabaseClient();
    const { data: profile } = await adminSupabase
      .from("profiles")
      .select("id, email, role, stripe_connect_account_id")
      .eq("id", user.id)
      .single();

    let accountId = profile?.stripe_connect_account_id;
    if (!accountId) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "GB",
        email: profile?.email || user.email,
        business_type: "company",
        capabilities: { card_payments: { requested: true }, transfers: { requested: true } },
        metadata: { supabase_user_id: user.id, role: profile?.role || "seller" },
      });
      accountId = account.id;
      await adminSupabase.from("profiles").update({ stripe_connect_account_id: accountId }).eq("id", user.id);
    }

    const origin = req.headers.get("origin") || "https://patmus-quays.vercel.app";
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/dashboard?stripe_connect=refresh`,
      return_url: `${origin}/dashboard?stripe_connect=connected`,
      type: "account_onboarding",
    });

    return NextResponse.json({ url: accountLink.url, accountId });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Stripe Connect error" }, { status: 500 });
  }
}
