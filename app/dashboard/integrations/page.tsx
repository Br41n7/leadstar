import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";
import { envFlag, isDemoMode } from "@/lib/env";

export const dynamic = "force-dynamic";

const PROVIDERS = [
  { name: "AI", key: "LEADSTAR_AI_PROVIDER" },
  { name: "Prospect data", key: "PROSPECT_DATA_PROVIDER" },
  { name: "Enrichment", key: "ENRICHMENT_PROVIDER" },
  { name: "Email delivery", key: "EMAIL_PROVIDER" },
  { name: "Calendar", key: "CALENDAR_PROVIDER" },
];

export default async function IntegrationsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: integrations } = await supabase
    .from("integrations")
    .select("provider, status, updated_at")
    .eq("org_id", orgId)
    .order("provider");

  const configured = new Map(
    (integrations ?? []).map((item) => [item.provider, item.status]),
  );

  return (
    <>
      <PageHeading
        title="Integrations"
        description="Provider configuration is server-side. Secrets are never sent to the browser."
      />
      {isDemoMode ? (
        <div className="mb-6 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm">
          Demo mode is active. Deterministic demo adapters are used where live credentials are absent;
          all demo records are labeled as synthetic.
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        {PROVIDERS.map((provider) => (
          <div key={provider.key} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <p className="font-medium">{provider.name}</p>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                {configured.get(provider.key) || envFlag(provider.key, "demo")}
              </span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Configured via {provider.key}. Stored records: {configured.get(provider.key) ? "yes" : "none"}.
            </p>
          </div>
        ))}
      </div>
    </>
  );
}
