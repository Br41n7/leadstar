import { PageHeading } from "@/components/dashboard/page-heading";
import { UsageChart, type UsagePoint } from "@/components/dashboard/usage-chart";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const { supabase, orgId } = await getAuthContext();

  const [usage, leads, conversations, meetings] = await Promise.all([
    supabase
      .from("provider_usage")
      .select("created_at, cost_amount")
      .eq("org_id", orgId)
      .order("created_at", { ascending: true }),
    supabase.from("leads").select("id", { count: "exact", head: true }).eq("org_id", orgId),
    supabase.from("conversations").select("id", { count: "exact", head: true }).eq("org_id", orgId),
    supabase.from("meetings").select("id", { count: "exact", head: true }).eq("org_id", orgId),
  ]);

  const byDay = new Map<string, number>();
  for (const row of usage.data ?? []) {
    const day = new Date(row.created_at).toISOString().slice(0, 10);
    byDay.set(day, (byDay.get(day) ?? 0) + Number(row.cost_amount || 0));
  }
  const chartData: UsagePoint[] = Array.from(byDay, ([date, amount]) => ({ date, amount }));

  return (
    <>
      <PageHeading
        title="Analytics"
        description="Every figure below is calculated from stored application and provider records."
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ["Leads", leads.count ?? 0],
          ["Conversations", conversations.count ?? 0],
          ["Meetings", meetings.count ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-2 text-3xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <section className="mt-6 rounded-xl border border-border bg-card p-6">
        <h2 className="font-semibold">Daily provider spend</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Sourced from provider_usage events.
        </p>
        <div className="mt-4">
          <UsageChart data={chartData} />
        </div>
      </section>
    </>
  );
}
