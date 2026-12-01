import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY;
    if (!secretKey || secretKey.includes("...")) {
      return NextResponse.json({ error: "STRIPE_SECRET_KEY not configured" }, { status: 400 });
    }

    const supabase = await createServerSupabaseClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const adminSupabase = createAdminSupabaseClient();
    const { data: profile } = await adminSupabase
      .from("profiles")
      .select("id, email, full_name, company_name, role, stripe_connect_account_id")
      .eq("id", user.id)
      .single();

    let accountId = profile?.stripe_connect_account_id;

    if (!accountId) {
      const acctRes = await fetch("https://api.stripe.com/v2/core/accounts", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/json",
          "Stripe-Version": "2025-04-30.preview",
        },
        body: JSON.stringify({
          display_name: profile?.company_name || profile?.full_name || "SupplyBridge Partner",
          contact_email: profile?.email || user.email,
          dashboard: "express",
          defaults: {
            responsibilities: {
              fees_collector: "application",
              losses_collector: "application",
            },
          },
          identity: {
            country: "gb",
            entity_type: "company",
          },
          configuration: {
            recipient: {
              capabilities: {
                stripe_balance: {
                  stripe_transfers: {
                    requested: true,
                  },
                },
              },
            },
          },
          metadata: {
            supabase_user_id: user.id,
            role: profile?.role || "seller",
          },
        }),
      });

      const acctData = await acctRes.json();
      if (!acctRes.ok) {
        return NextResponse.json(
          { error: acctData?.error?.message || JSON.stringify(acctData) },
          { status: 400 }
        );
      }

      accountId = acctData.id;
      await adminSupabase
        .from("profiles")
        .update({ stripe_connect_account_id: accountId })
        .eq("id", user.id);
    }

    const origin = req.headers.get("origin") || "https://patmus-quays.vercel.app";
    const linkRes = await fetch("https://api.stripe.com/v2/core/account_links", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
        "Stripe-Version": "2025-04-30.preview",
      },
      body: JSON.stringify({
        account: accountId,
        use_case: {
          type: "account_onboarding",
          account_onboarding: {
            configurations: ["recipient"],
            refresh_url: `${origin}/dashboard?stripe_connect=refresh`,
            return_url: `${origin}/dashboard?stripe_connect=connected`,
          },
        },
      }),
    });

    const linkData = await linkRes.json();
    if (!linkRes.ok) {
      return NextResponse.json(
        { error: linkData?.error?.message || JSON.stringify(linkData) },
        { status: 400 }
      );
    }

    return NextResponse.json({ url: linkData.url, accountId });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || "Stripe Connect v2 error" }, { status: 500 });
  }
}
