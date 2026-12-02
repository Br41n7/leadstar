import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: profiles, error } = await supabase
    .from("business_profiles")
    .select("id, name, website, status, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Projects"
        description="Business profiles give your AI research and outreach accurate context."
      />
      {profiles?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {profiles.map((profile) => (
            <div
              key={profile.id}
              className="rounded-xl border border-border bg-card p-5"
            >
              <p className="font-semibold">{profile.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{profile.website || "No website"}</p>
              <p className="mt-3 text-xs text-muted-foreground">Status: {profile.status}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No business profiles yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            AI business onboarding will be available in Phase 2. Your organization is ready for it.
          </p>
        </div>
      )}
    </>
  );
}
