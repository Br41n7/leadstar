import Link from "next/link";
import { PageHeading } from "@/components/dashboard/page-heading";
import { LeadDiscoveryForm } from "@/components/dashboard/lead-discovery-form";
import { getAuthContext } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";

export const dynamic = "force-dynamic";

export default async function DiscoverLeadsPage() {
  const { supabase, orgId, role } = await getAuthContext("leads:read");
  const canManage = hasPermission(role, "leads:manage");

  const [
    { data: profiles, error: profileError },
    { data: icps, error: icpError },
    { data: jobs, error: jobError },
  ] = await Promise.all([
    supabase
      .from("business_profiles")
      .select("id, name")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("icp_profiles")
      .select("id, name")
      .eq("org_id", orgId)
      .order("created_at", { ascending: false }),
    supabase
      .from("background_jobs")
      .select("id, status, progress, error, created_at, result")
      .eq("org_id", orgId)
      .eq("type", "lead_discovery")
      .order("created_at", { ascending: false })
      .limit(5),
  ]);
  if (profileError) throw new Error(profileError.message);
  if (icpError) throw new Error(icpError.message);
  if (jobError) throw new Error(jobError.message);

  return (
    <>
      <PageHeading
        title="Discover leads"
        description="Run a tracked provider job, persist results with dedupe keys, and label all synthetic records."
        actions={
          <Link
            href="/dashboard/leads"
            className="inline-flex h-9 items-center rounded-md border border-border bg-card px-3 text-sm font-medium"
          >
            View leads
          </Link>
        }
      />
      {canManage ? (
        <LeadDiscoveryForm profiles={profiles ?? []} icps={icps ?? []} />
      ) : (
        <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
          Your role can view leads but cannot start discovery.
        </p>
      )}

      <section className="mt-6 rounded-xl border border-border bg-card p-5">
        <h2 className="font-semibold">Recent discovery jobs</h2>
        {jobs?.length ? (
          <div className="mt-4 space-y-2">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="rounded-lg border border-border px-3 py-2 text-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="capitalize">{job.status}</span>
                  <span className="text-xs text-muted-foreground">
                    {job.progress}% · {new Date(job.created_at).toLocaleString()}
                  </span>
                </div>
                {job.error ? (
                  <p className="mt-1 text-xs text-destructive">{job.error}</p>
                ) : null}
                {job.result && typeof job.result === "object" ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {JSON.stringify(job.result)}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            No discovery jobs yet. Live workers process queued jobs; in demo mode
            run <code>npm run worker</code> in a separate terminal.
          </p>
        )}
      </section>
    </>
  );
}
