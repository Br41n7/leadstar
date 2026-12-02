import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { supabase, orgId } = await getAuthContext();

  let query = supabase
    .from("leads")
    .select("id, full_name, job_title, fit_score, email_verification_status, status, is_demo")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (q) query = query.ilike("full_name", `%${q}%`);

  const { data: leads, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Leads"
        description={q ? `Showing results for “${q}”` : "Discovered prospects with traceable sources."}
      />
      {leads?.length ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Fit</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">
                    {lead.full_name}
                    {lead.is_demo ? (
                      <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                        demo
                      </span>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{lead.job_title || "—"}</td>
                  <td className="px-4 py-3">{lead.fit_score ?? "—"}</td>
                  <td className="px-4 py-3">{lead.email_verification_status}</td>
                  <td className="px-4 py-3">{lead.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">{q ? "No matching leads" : "No leads yet"}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Lead discovery arrives in Phase 2. Demo records are always labeled and never presented as real people.
          </p>
        </div>
      )}
    </>
  );
}
