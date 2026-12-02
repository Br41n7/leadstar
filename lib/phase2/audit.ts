import type { SupabaseClient } from "@supabase/supabase-js";

/** Best-effort audit write. Audit failure must not roll back the user action. */
export async function recordAudit(
  supabase: SupabaseClient,
  input: {
    orgId: string;
    /** Null only for system actions such as signed webhooks. */
    actorUserId: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.from("audit_logs").insert({
    org_id: input.orgId,
    actor_user_id: input.actorUserId,
    action: input.action,
    entity_type: input.entityType,
    entity_id: input.entityId,
    metadata: input.metadata ?? {},
  });
  if (error) {
    console.error(
      JSON.stringify({
        level: "warn",
        scope: "api",
        message: "audit_write_failed",
        action: input.action,
        error: error.message,
      }),
    );
  }
}
