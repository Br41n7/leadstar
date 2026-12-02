import Link from "next/link";
import { ArrowUpRight, Mail, Target, Users } from "lucide-react";
import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";
import { formatNumber } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function count(
  supabase: Awaited<ReturnType<typeof getAuthContext>>["supabase"],
  table: string,
  orgId: string,
  filter?: { column: string; value: string },
) {
  let query = supabase.from(table).select("id", { count: "exact", head: true }).eq("org_id", orgId);
  if (filter) query = query.eq(filter.column, filter.value);
  const { count: total, error } = await query;
  if (error) throw new Error(error.message);
  return total ?? 0;
}

export default async function OverviewPage() {
  const { supabase, orgId, orgName, role } = await getAuthContext();

  const [
    leads,
    qualified,
    verified,
    campaigns,
    conversations,
    meetings,
    projects,
    icps,
    activeJobs,
    usage,
  ] = await Promise.all([
    count(supabase, "leads", orgId),
    count(supabase, "leads", orgId, { column: "status", value: "qualified" }),
    count(supabase, "leads", orgId, {
      column: "email_verification_status",
      value: "verified",
    }),
    count(supabase, "campaigns", orgId, { column: "status", value: "active" }),
    count(supabase, "conversations", orgId),
    count(supabase, "meetings", orgId),
    count(supabase, "business_profiles", orgId),
    count(supabase, "icp_profiles", orgId),
    count(supabase, "background_jobs", orgId, { column: "status", value: "active" }),
    supabase.from("provider_usage").select("cost_amount").eq("org_id", orgId),
  ]);

  const spend = (usage.data ?? []).reduce((sum, row) => sum + Number(row.cost_amount || 0), 0);
  const cards = [
    { label: "Business projects", value: projects, icon: Target, href: "/dashboard/projects" },
    { label: "ICP profiles", value: icps, icon: Target, href: "/dashboard/icps" },
    { label: "Leads discovered", value: leads, icon: Users, href: "/dashboard/leads" },
    { label: "Qualified leads", value: qualified, icon: Target, href: "/dashboard/leads" },
    { label: "Verified contacts", value: verified, icon: Mail, href: "/dashboard/leads" },
    { label: "Active campaigns", value: campaigns, icon: ArrowUpRight, href: "/dashboard/campaigns" },
    { label: "Conversations", value: conversations, icon: Mail, href: "/dashboard/inbox" },
    { label: "Meetings booked", value: meetings, icon: Target, href: "/dashboard/meetings" },
    { label: "Running jobs", value: activeJobs, icon: ArrowUpRight, href: "/dashboard/jobs" },
  ];

  return (
    <>
      <PageHeading
        title={`Welcome to ${orgName}`}
        description={`Your Leadstar workspace is ready. Current role: ${role}.`}
        actions={
          <Link
            href="/dashboard/projects"
            className="inline-flex h-10 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Set up your business profile
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ label, value, icon: Icon, href }) => (
          <Link
            key={label}
            href={href}
            className="group rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between">
              <span className="text-sm font-medium text-muted-foreground">{label}</span>
              <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight">
              {formatNumber(value)}
            </p>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-semibold">Getting started</h2>
          <ol className="mt-4 space-y-3 text-sm text-muted-foreground">
            <li>1. Add your business profile so AI has accurate context.</li>
            <li>2. Generate an ICP draft and review the structured criteria.</li>
            <li>3. Discover leads, then enrich and verify their business emails.</li>
            <li>4. Review and approve your first campaign.</li>
          </ol>
          <div className="mt-5 flex flex-wrap gap-4 text-sm font-medium text-primary">
            <Link href="/dashboard/projects" className="hover:underline">
              Projects →
            </Link>
            <Link href="/dashboard/icps" className="hover:underline">
              ICP Builder →
            </Link>
            <Link href="/dashboard/leads/discover" className="hover:underline">
              Discover →
            </Link>
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="font-semibold">Provider spend</h2>
          <p className="mt-3 text-3xl font-semibold">${spend.toFixed(2)}</p>
          <p className="mt-2 text-sm text-muted-foreground">
            Calculated from recorded provider usage only. No hardcoded figures.
          </p>
        </section>
      </div>
    </>
  );
}
