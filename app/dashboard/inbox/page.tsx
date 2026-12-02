import { PageHeading } from "@/components/dashboard/page-heading";
import { getAuthContext } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function InboxPage() {
  const { supabase, orgId } = await getAuthContext();
  const { data: conversations, error } = await supabase
    .from("conversations")
    .select("id, subject, status, last_message_at")
    .eq("org_id", orgId)
    .order("last_message_at", { ascending: false })
    .limit(100);

  if (error) throw new Error(error.message);

  return (
    <>
      <PageHeading
        title="Inbox"
        description="AI-assisted reply management. Human approval is the default."
      />
      {conversations?.length ? (
        <div className="space-y-3">
          {conversations.map((conversation) => (
            <div key={conversation.id} className="rounded-xl border border-border bg-card p-4">
              <p className="font-medium">{conversation.subject || "Conversation"}</p>
              <p className="mt-1 text-xs text-muted-foreground">Status: {conversation.status}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center">
          <p className="font-medium">No conversations yet</p>
          <p className="mt-2 text-sm text-muted-foreground">Reply classification arrives in Phase 4.</p>
        </div>
      )}
    </>
  );
}
