import { NextRequest, NextResponse } from "next/server";
import Stripe from "stripe";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json(
        { error: "STRIPE_SECRET_KEY is missing in environment variables." },
        { status: 500 }
      );
    }

    const { userId, email, companyName, existingAccountId } = await req.json();
    if (!userId) {
      return NextResponse.json({ error: "Missing userId for Stripe Connect onboarding." }, { status: 400 });
    }

    const stripe = new Stripe(secretKey);
    const origin = req.headers.get("origin") || process.env.NEXT_PUBLIC_SITE_URL || "https://patmus-quays.vercel.app";

    let accountId = existingAccountId;

    // 1. Create a UK (GB) Express Connected Account if the user does not have one yet
    if (!accountId || !accountId.startsWith("acct_")) {
      const account = await stripe.accounts.create({
        type: "express",
        country: "GB",
        email: email || undefined,
        business_profile: {
          name: companyName || "Patmus Quays Partner",
          product_description: "SupplyBridge UK B2B2C wholesale and retail payouts",
        },
        capabilities: {
          card_payments: { requested: true },
          transfers: { requested: true },
        },
        metadata: {
          supabase_user_id: userId,
        },
      });
      accountId = account.id;

      // Persist stripe_account_id in Supabase profiles table if service role key is configured
      if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        const supabaseAdmin = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY
        );
        await supabaseAdmin
          .from("profiles")
          .update({ stripe_account_id: accountId })
          .eq("id", userId);
      }
    }

    // 2. Mint a fresh, short-lived Account Link (never store URLs; mint on every click)
    const accountLink = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: `${origin}/dashboard?stripe_connect=refresh`,
      return_url: `${origin}/dashboard?stripe_connect=return&acct=${accountId}`,
      type: "account_onboarding",
    });

    return NextResponse.json({
      success: true,
      accountId,
      url: accountLink.url,
      mode: secretKey.startsWith("sk_live_") ? "live" : "test",
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || "Stripe Express onboarding failed" },
      { status: 500 }
    );
  }
}
