import Link from "next/link";
import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LeadListsPage() {
  const { supabase, orgId } = await getAuthContext();

  const [{ data: lists, error: listError }, { data: items, error: itemError }] =
    await Promise.all([
      supabase
        .from("lead_lists")
        .select("id, name, description, created_at")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false }),
      supabase
        .from("lead_list_items")
        .select("lead_list_id")
        .eq("org_id", orgId),
    ]);

  if (listError) throw new Error(listError.message);
  if (itemError) throw new Error(itemError.message);

  const counts = new Map<string, number>();
  for (const item of items ?? []) {
    const listId = item.lead_list_id as string;
    counts.set(listId, (counts.get(listId) ?? 0) + 1);
  }

  return (
    <>
      <PageHeading
        title="Lead Lists"
        description="Reusable segments created by lead discovery. Every list stays organization-scoped."
      />
      {lists?.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {lists.map((list) => (
            <article
              key={list.id}
              className="rounded-xl border border-border bg-card p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="font-semibold">{list.name}</p>
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase text-muted-foreground">
                  {counts.get(list.id) ?? 0} leads
                </span>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {list.description || "Created from a discovery job"}
              </p>
              <p className="mt-4 text-xs text-muted-foreground">
                Created {new Date(list.created_at).toLocaleString()}
              </p>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No lead lists yet</p>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            Give a discovery job a list name and the worker will group the
            matched leads here.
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
