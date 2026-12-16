import { redirect } from "next/navigation";
import { createServerSupabaseClient, createAdminSupabaseClient } from "@/lib/supabase/server";
import MarketplacePlatform from "@/components/MarketplacePlatform";
import QwenCatalogueBuilder from "@/components/QwenCatalogueBuilder";
import TeamManagementPanel from "@/components/TeamManagementPanel";
import type { UserProfile } from "@/types/marketplace";

export default async function DashboardPage() {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  let { data: profileData, error: userErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  let adminErrMsg = "";
  if (!profileData) {
    const adminSupabase = createAdminSupabaseClient();
    const adminRes = await adminSupabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    profileData = adminRes.data;
    if (adminRes.error) adminErrMsg = adminRes.error.message;
  }

  const profile: UserProfile = profileData || {
    id: user.id,
    role: "seller",
    full_name: user.email || "User",
    email: user.email || "",
    company_name: null,
    kyb_verified: false,
  };

  async function signOut() {
    "use server";
    const sb = await createServerSupabaseClient();
    await sb.auth.signOut();
    redirect("/login");
  }

  return (
    <div>
      <div className="bg-slate-950 text-slate-300 text-xs border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span>
              Signed in as{" "}
              <strong className="text-white">{profile.full_name}</strong>
              {profile.company_name ? ` (${profile.company_name})` : ""}
            </span>
            <span className="px-2 py-0.5 rounded bg-blue-900/60 text-blue-300 font-semibold uppercase tracking-wide">
              Role: {profile.role.replace(/_/g, " ")} {userErr?.message ? `| U: ${userErr.message}` : ""} {adminErrMsg ? `| A: ${adminErrMsg}` : ""} ({user.id.slice(0,8)})
            </span>
          </div>

          <form action={signOut}>
            <button
              type="submit"
              className="text-slate-400 hover:text-white font-medium underline"
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>

      {(profile.role === "managing_director" || profile.role === "admin") && (
        <TeamManagementPanel />
      )}

      {(profile.role === "wholesaler" || profile.role === "admin" || profile.role === "managing_director") && (
        <QwenCatalogueBuilder wholesalerId={profile.id} />
      )}
      <MarketplacePlatform currentUser={profile} />
    </div>
  );
}
