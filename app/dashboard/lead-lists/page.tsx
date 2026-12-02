import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LeadListsPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: lists, error } = await supabase
    .from("lead_lists")
    .select("id, name, description, created_at")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading title="Lead Lists" description="Organize prospects into reusable segments." />
      {lists?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {lists.map((list) => (
            <div key={list.id} className="rounded-xl border border-border bg-card p-5">
              <p className="font-semibold">{list.name}</p>
              <p className="mt-1 text-sm text-muted-foreground">{list.description || "No description"}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No lead lists yet</p>
          <p className="mt-2 text-sm text-muted-foreground">Lists are created from discovery results in Phase 2.</p>
        </div>
      )}
    </>
  );
}
