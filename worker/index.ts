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
  type JobContext,
  type JobType,
} from "../lib/queue/types";
import { updateJobStatus } from "./job-status";
import { PHASE2_JOB_TYPES, registerPhase2Handlers } from "./jobs/phase2";
import { PHASE3_JOB_TYPES, registerPhase3Handlers } from "./jobs/phase3";
import { PHASE4_JOB_TYPES, registerPhase4Handlers } from "./jobs/phase4";

/**
 * Background worker entrypoint: `npm run worker`.
 *
 * Phase 1's `ping`, Phase 2's research/ICP/discovery/enrichment/verification
 * jobs, Phase 3's email/scheduling/delivery jobs, and Phase 4's reply
 * classification/drafting jobs have real handlers. Later-stage jobs fail
 * loudly through explicit NotImplementedError handlers instead of being
 * silently dropped.
 */

type QueueWithDevDrain = JobQueue & {
  drain?: (options?: { maxPasses?: number }) => Promise<unknown>;
};

type QueueWithWorker = JobQueue & {
  startWorker?: () => void;
};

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
      const dbJobId =
        typeof job.payload.backgroundJobId === "string"
          ? job.payload.backgroundJobId
          : job.id;
      context.updateProgress(25);
      await updateJobStatus(dbJobId, "active", 25, { attempts: context.attempt });
      context.updateProgress(100);
      await updateJobStatus(dbJobId, "completed", 100, {
        attempts: context.attempt,
        result: { ok: true },
      });
    },
  );

  registerPhase2Handlers(queue);
  registerPhase3Handlers(queue);
  registerPhase4Handlers(queue);
  const implemented = new Set<string>([
    "ping",
    ...PHASE2_JOB_TYPES,
    ...PHASE3_JOB_TYPES,
    ...PHASE4_JOB_TYPES,
  ]);

  for (const type of JOB_TYPES) {
    if (implemented.has(type)) continue;
    queue.registerHandler(type, async (job: JobEnvelope<JobPayload>) => {
      throw new NotImplementedError(
        `Job type "${job.type}" is not implemented yet (job ${job.id}, org ${job.orgId}).`,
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
    jobTypes: implementedJobTypeCount(),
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

function implementedJobTypeCount(): number {
  return (
    1 +
    PHASE2_JOB_TYPES.length +
    PHASE3_JOB_TYPES.length +
    PHASE4_JOB_TYPES.length
  );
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
