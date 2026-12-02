import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const { supabase, orgId } = await getAuthContext("org:read");
  const { data: jobs, error } = await supabase
    .from("background_jobs")
    .select("id, type, status, progress, error, created_at, updated_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Background jobs"
        description="Research, ICP generation, discovery, enrichment and verification run through the tracked worker queue."
      />
      {jobs?.length ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Job</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Progress</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Error</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-mono text-xs">
                    {job.type.replaceAll("_", " ")}
                  </td>
                  <td className="px-4 py-3 capitalize">{job.status}</td>
                  <td className="px-4 py-3">{job.progress}%</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {new Date(job.created_at).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-xs text-destructive">
                    {job.error || "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No jobs yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Start research or discovery from a project to create a tracked job.
          </p>
        </div>
      )}
    </>
  );
}
