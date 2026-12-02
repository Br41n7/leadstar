import Link from "next/link";
import { PageHeading } from "@/components/dashboard/page-heading";
import { LeadTable } from "@/components/dashboard/lead-table";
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
    .select(
      "id, full_name, job_title, business_email, fit_score, email_verification_status, status, is_demo",
    )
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
        actions={
          <Link
            href="/dashboard/leads/discover"
            className="inline-flex h-9 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground"
          >
            Discover leads
          </Link>
        }
      />
      {leads?.length ? (
        <LeadTable
          leads={leads.map((lead) => ({
            id: lead.id,
            full_name: lead.full_name,
            job_title: lead.job_title,
            business_email: lead.business_email,
            fit_score: lead.fit_score,
            email_verification_status: lead.email_verification_status,
            status: lead.status,
            is_demo: lead.is_demo,
          }))}
        />
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">{q ? "No matching leads" : "No leads yet"}</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Start a discovery job from an ICP or project. Demo records use
            reserved <code>.example</code> domains and are always labeled.
          </p>
          <Link
            href="/dashboard/leads/discover"
            className="mt-4 inline-flex h-9 items-center rounded-md border border-border px-3 text-sm font-medium"
          >
            Discover leads
          </Link>
        </div>
      )}
    </>
  );
}
