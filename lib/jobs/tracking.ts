import { createHash, randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { getQueue } from "@/lib/queue";
import type { JobPayload, JobType } from "@/lib/queue/types";
import { pumpLocalQueue } from "./local-runner";

export type EnqueueTrackedJobInput<T extends JobPayload> = {
  supabase: SupabaseClient;
  orgId: string;
  type: JobType;
  payload: T;
  /** Stable across identical requests so double-clicks do not duplicate work. */
  idempotencyKey?: string;
};

export type TrackedJobResult = {
  jobId: string;
  duplicate: boolean;
};

function payloadHash(payload: JobPayload): string {
  return createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 24);
}

/** Stable hash for building idempotency keys in API routes. */
export function hashJobPayload(payload: JobPayload): string {
  return payloadHash(payload);
}

/**
 * Creates the durable `background_jobs` record first, then enqueues the queue
 * job with that record's id as the idempotency key. Workers read
 * `payload.backgroundJobId` so both queue implementations update the same row.
 */
export async function enqueueTrackedJob<T extends JobPayload>(
  input: EnqueueTrackedJobInput<T>,
): Promise<TrackedJobResult> {
  const { supabase, orgId, type, payload } = input;
  const idempotencyKey =
    input.idempotencyKey ?? `${type}:${payloadHash(payload)}`;
  let effectiveKey = idempotencyKey;

  const { data: existing, error: lookupError } = await supabase
    .from("background_jobs")
    .select("id, status")
    .eq("org_id", orgId)
    .eq("idempotency_key", effectiveKey)
    .maybeSingle();
  if (lookupError) throw new Error(lookupError.message);
  if (existing) {
    if (existing.status === "failed" || existing.status === "cancelled") {
      // Keep the failed record for history, but let an immediate retry create
      // a fresh durable job instead of returning the dead one.
      effectiveKey = `${idempotencyKey}:retry:${randomUUID()}`;
    } else {
      // Recover a job that was created but not queued (for example, a crash
      // between the insert and the enqueue). Queue-level idempotency prevents
      // a duplicate from running when the original queue job still exists.
      if (existing.status === "pending" || existing.status === "waiting") {
        await getQueue().enqueue({
          type,
          orgId,
          payload: { ...payload, backgroundJobId: existing.id },
          idempotencyKey: existing.id,
          maxAttempts: 3,
        });
      }
      await pumpLocalQueue(getQueue());
      return { jobId: existing.id, duplicate: true };
    }
  }

  const jobId = randomUUID();
  const trackedPayload = { ...payload, backgroundJobId: jobId };

  const { data: created, error: insertError } = await supabase
    .from("background_jobs")
    .insert({
      id: jobId,
      org_id: orgId,
      type,
      status: "waiting",
      progress: 0,
      payload: trackedPayload,
      idempotency_key: effectiveKey,
    })
    .select("id")
    .maybeSingle();

  if (insertError?.code === "23505") {
    const { data: conflict } = await supabase
      .from("background_jobs")
      .select("id")
      .eq("org_id", orgId)
      .eq("idempotency_key", effectiveKey)
      .maybeSingle();
    if (conflict) return { jobId: conflict.id, duplicate: true };
  }
  if (insertError) throw new Error(insertError.message);
  if (!created) throw new Error("Could not create background job record");

  try {
    const queue = getQueue();
    await queue.enqueue({
      type,
      orgId,
      payload: trackedPayload,
      idempotencyKey: jobId,
      maxAttempts: 3,
    });
    await pumpLocalQueue(queue);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Queue enqueue failed";
    try {
      await createAdminClient()
        .from("background_jobs")
        .update({
          status: "failed",
          error: message,
          // Let the same request be retried without being pinned to this
          // failed record by the unique idempotency index.
          idempotency_key: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", jobId);
    } catch {
      // The API still reports the enqueue failure; the worker can reconcile.
    }
    throw error;
  }

  return { jobId, duplicate: false };
}
