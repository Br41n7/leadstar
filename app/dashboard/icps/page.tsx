import { PageHeading } from "@/components/dashboard/page-heading";
import { IcpCreateForm, GenerateIcpForm } from "@/components/dashboard/icp-forms";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

function criteriaSummary(criteria: unknown): string {
  if (typeof criteria !== "object" || criteria === null) return "No criteria";
  const value = criteria as Record<string, unknown>;
  const bits: string[] = [];
  if (Array.isArray(value.keywords) && value.keywords.length) {
    bits.push(`keywords: ${value.keywords.slice(0, 5).join(", ")}`);
  }
  if (Array.isArray(value.job_titles) && value.job_titles.length) {
    bits.push(`titles: ${value.job_titles.slice(0, 3).join(", ")}`);
  }
  if (typeof value.seniority === "string") bits.push(`seniority: ${value.seniority}`);
  if (value.mode === "demo-synthetic") bits.push("synthetic demo criteria");
  return bits.length ? bits.join(" · ") : "Structured criteria saved";
}

export default async function IcpsPage() {
  const { supabase, orgId, role } = await getAuthContext();
  const canManage = hasPermission(role, "icp:manage");

  const [{ data: profiles, error: profileError }, { data: icps, error: icpError }] =
    await Promise.all([
      supabase
        .from("business_profiles")
        .select("id, name")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false }),
      supabase
        .from("icp_profiles")
        .select("id, name, description, criteria, status, is_demo, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false }),
    ]);
  if (profileError) throw new Error(profileError.message);
  if (icpError) throw new Error(icpError.message);

  return (
    <>
      <PageHeading
        title="ICP builder"
        description="Define who to target, generate drafts from business context, and use criteria to shape lead discovery."
      />

      {canManage ? (
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          <GenerateIcpForm profiles={profiles ?? []} />
          <IcpCreateForm profiles={profiles ?? []} />
        </div>
      ) : (
        <p className="mb-6 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Your role can view ICPs but not create or change them.
        </p>
      )}

      {icps?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {icps.map((icp) => (
            <article
              key={icp.id}
              className="rounded-xl border border-border bg-card p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">{icp.name}</h2>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                  {icp.status}
                  {icp.is_demo ? " · demo" : ""}
                </span>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {icp.description || "No description"}
              </p>
              <p className="mt-4 text-xs text-muted-foreground">
                {criteriaSummary(icp.criteria)}
              </p>
              <p className="mt-3 text-[10px] text-muted-foreground">
                Created {new Date(icp.created_at).toLocaleString()}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No ICPs yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Generate a draft from a project or create structured criteria manually.
          </p>
        </div>
      )}
    </>
  );
}
