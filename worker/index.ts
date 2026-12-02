import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { logInfo, logWarn } from "../lib/observability";
import { getQueue } from "../lib/queue";
import {
  JOB_TYPES,
  NotImplementedError,
  type JobEnvelope,
  type JobPayload,
  type JobQueue,
  type JobType,
  type JobContext,
} from "../lib/queue/types";
import { createAdminClient } from "../lib/supabase/admin";

/**
 * Background worker entrypoint: `npm run worker`.
 *
 * Real work is registered for `ping` only in Phase 1. Every other known job
 * type has an explicit NotImplementedError handler so jobs fail loudly rather
 * than being silently dropped.
 */

type QueueWithDevDrain = JobQueue & {
  drain?: (options?: { maxPasses?: number }) => Promise<unknown>;
};

type QueueWithWorker = JobQueue & {
  startWorker?: () => void;
};

function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

async function updateBackgroundJob(
  jobId: string,
  status: "active" | "completed",
  progress: number,
): Promise<void> {
  if (!hasSupabaseEnv()) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin
      .from("background_jobs")
      .update({ status, progress, updated_at: new Date().toISOString() })
      .eq("id", jobId);
    if (error) {
      logWarn("background_job_update_failed", {
        jobId,
        status,
        error: error.message,
      });
    }
  } catch (error) {
    logWarn("background_job_update_failed", {
      jobId,
      status,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export function registerHandlers(queue: JobQueue): void {
  queue.registerHandler(
    "ping",
    async (job: JobEnvelope, context: JobContext): Promise<void> => {
      const message =
        typeof job.payload.message === "string" ? job.payload.message : null;
      logInfo("job.ping", {
        jobId: job.id,
        orgId: job.orgId,
        type: job.type,
        attempt: context.attempt,
        message,
      });
      context.updateProgress(25);
      await updateBackgroundJob(job.id, "active", 25);
      context.updateProgress(100);
      await updateBackgroundJob(job.id, "completed", 100);
    },
  );

  for (const type of JOB_TYPES) {
    if (type === "ping") continue;
    queue.registerHandler(type, async (job: JobEnvelope<JobPayload>) => {
      throw new NotImplementedError(
        `Job type "${job.type}" is not implemented in Phase 1 (job ${job.id}, org ${job.orgId}).`,
      );
    });
  }
}

export async function startWorker(): Promise<QueueWithWorker> {
  const queue = getQueue() as QueueWithWorker;
  registerHandlers(queue);
  if (typeof queue.startWorker === "function") queue.startWorker();

  // The dev-only memory queue needs an explicit pump; BullMQ has its own loop.
  const devQueue = queue as QueueWithDevDrain;
  let devTimer: ReturnType<typeof setInterval> | undefined;
  if (typeof devQueue.drain === "function") {
    devTimer = setInterval(() => {
      void devQueue.drain?.().catch((error: unknown) => {
        logWarn("dev_queue_drain_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    }, 1000);
    devTimer.unref?.();
  }

  logInfo("worker_started", {
    queue: typeof queue.startWorker === "function" ? "bullmq" : "memory-dev",
    jobTypes: JOB_TYPES.length,
  });

  const shutdown = (signal: "SIGINT" | "SIGTERM") => {
    logInfo("worker_shutdown", { signal });
    if (devTimer) clearInterval(devTimer);
    void queue
      .close()
      .catch((error: unknown) => {
        logWarn("worker_shutdown_failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      })
      .finally(() => process.exit(0));
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
  return queue;
}

function isDirectInvocation(): boolean {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return resolve(entry) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
}

if (isDirectInvocation()) {
  void startWorker().catch((error: unknown) => {
    logWarn("worker_start_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  });
}

export type { JobType };
