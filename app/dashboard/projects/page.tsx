import Link from "next/link";
import { PageHeading } from "@/components/dashboard/page-heading";
import { BusinessProfileForm } from "@/components/dashboard/business-profile-form";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const { supabase, orgId, role } = await getAuthContext();
  const canManage = hasPermission(role, "profile:create");
  const { data: profiles, error } = await supabase
    .from("business_profiles")
    .select("id, name, website, description, status, is_demo, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Projects"
        description="Business profiles give research, ICP generation, and discovery grounded context."
      />
      {canManage ? <BusinessProfileForm /> : null}
      {profiles?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {profiles.map((profile) => (
            <Link
              key={profile.id}
              href={`/dashboard/projects/${profile.id}`}
              className="rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-muted/30"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{profile.name}</p>
                {profile.is_demo ? (
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                    demo
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {profile.website || "No website"}
              </p>
              {profile.description ? (
                <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                  {profile.description}
                </p>
              ) : null}
              <p className="mt-4 text-xs text-muted-foreground">
                Status: {profile.status}
              </p>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No business profiles yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Add a project to start website research, generate an ICP, and discover
            leads with traceable context.
          </p>
        </div>
      )}
    </>
  );
}
