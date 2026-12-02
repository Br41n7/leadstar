import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeading } from "@/components/dashboard/page-heading";
import { TrackedJobButton } from "@/components/dashboard/tracked-job-button";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { jobIdSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

function readableList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item;
      if (typeof item === "object" && item !== null) {
        if ("name" in item && typeof item.name === "string") return item.name;
        if ("claim" in item && typeof item.claim === "string") return item.claim;
      }
      return "";
    })
    .filter(Boolean);
}

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const parsed = jobIdSchema.safeParse(id);
  if (!parsed.success) notFound();

  const { supabase, orgId, role } = await getAuthContext();
  const canManage = hasPermission(role, "profile:update");

  const [{ data: profile, error: profileError }, { data: research }, { data: icps }] =
    await Promise.all([
      supabase
        .from("business_profiles")
        .select(
          "id, name, website, description, products_services, target_regions, value_propositions, business_model, status, is_demo, created_at, updated_at",
        )
        .eq("id", parsed.data)
        .eq("org_id", orgId)
        .maybeSingle(),
      supabase
        .from("business_research")
        .select("id, title, content_summary, source_url, status, error, extracted, created_at")
        .eq("org_id", orgId)
        .eq("business_profile_id", parsed.data)
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("icp_profiles")
        .select("id, name, status, is_demo, created_at")
        .eq("org_id", orgId)
        .eq("business_profile_id", parsed.data)
        .order("created_at", { ascending: false }),
    ]);

  if (profileError) throw new Error(profileError.message);
  if (!profile) notFound();

  return (
    <>
      <PageHeading
        title={profile.name}
        description={profile.website || "No website on file"}
        actions={
          <>
            <Link
              href="/dashboard/projects"
              className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-medium"
            >
              All projects
            </Link>
            {canManage && profile.website ? (
              <TrackedJobButton
                endpoint={`/api/business-profiles/${profile.id}/research`}
                label="Run website research"
              />
            ) : null}
            {canManage ? (
              <TrackedJobButton
                endpoint="/api/icps/generate"
                body={{ businessProfileId: profile.id }}
                label="Generate ICP draft"
              />
            ) : null}
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">Project context</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Description
              </dt>
              <dd className="mt-1 whitespace-pre-wrap">
                {profile.description || "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Business model
              </dt>
              <dd className="mt-1">{profile.business_model || "Not provided"}</dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Products / services
              </dt>
              <dd className="mt-1">
                {readableList(profile.products_services).join(", ") || "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Target regions
              </dt>
              <dd className="mt-1">
                {readableList(profile.target_regions).join(", ") || "Not provided"}
              </dd>
            </div>
            <div>
              <dt className="text-xs uppercase tracking-wide text-muted-foreground">
                Value propositions
              </dt>
              <dd className="mt-1 space-y-1">
                {readableList(profile.value_propositions).length
                  ? readableList(profile.value_propositions).map((claim) => (
                      <p key={claim}>{claim}</p>
                    ))
                  : "Not provided"}
              </dd>
            </div>
          </dl>
          <p className="mt-6 text-xs text-muted-foreground">
            Created {new Date(profile.created_at).toLocaleString()} · Status{" "}
            {profile.status}
          </p>
        </section>

        <div className="space-y-6">
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">Research</h2>
              <span className="text-xs text-muted-foreground">
                {research?.length ?? 0} records
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {research?.length ? (
                research.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-border px-3 py-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-medium">
                        {item.title || "Untitled research"}
                      </p>
                      <span className="text-[10px] uppercase text-muted-foreground">
                        {item.status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">
                      {item.content_summary || item.error || "No summary yet"}
                    </p>
                    {item.source_url ? (
                      <p className="mt-2 truncate text-[10px] text-muted-foreground">
                        {item.source_url}
                      </p>
                    ) : null}
                  </div>
                ))
              ) : (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
                  No research yet. Run website research to add grounded context.
                  Demo mode creates a clearly labeled synthetic summary without
                  fetching the site.
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-semibold">ICP drafts</h2>
              <span className="text-xs text-muted-foreground">
                {icps?.length ?? 0} profiles
              </span>
            </div>
            <div className="mt-4 space-y-2">
              {icps?.length ? (
                icps.map((icp) => (
                  <Link
                    key={icp.id}
                    href="/dashboard/icps"
                    className="block rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted"
                  >
                    {icp.name}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {icp.status}
                      {icp.is_demo ? " · demo" : ""}
                    </span>
                  </Link>
                ))
              ) : (
                <p className="text-sm text-muted-foreground">
                  No ICP drafts yet. Generate one from this project.
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
