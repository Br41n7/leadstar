import { logWarn } from "@/lib/observability";
import type { JobQueue } from "@/lib/queue/types";

type DrainingQueue = JobQueue & {
  drain?: (options?: { maxPasses?: number }) => Promise<unknown>;
};

let handlersRegistered = false;

/**
 * Local demo convenience: the in-memory queue lives in the web process, so a
 * separately started `npm run worker` cannot see its jobs. Register the Phase 2,
 * Phase 3, and Phase 4 handlers in-process and pump the queue after enqueueing.
 *
 * Production deployments must use Redis + BullMQ and the standalone worker.
 */
export async function pumpLocalQueue(queue: JobQueue): Promise<void> {
  const draining = queue as DrainingQueue;
  if (typeof draining.drain !== "function") return;

  if (!handlersRegistered) {
    const { registerPhase2Handlers } = await import("../../worker/jobs/phase2");
    const { registerPhase3Handlers } = await import("../../worker/jobs/phase3");
    const { registerPhase4Handlers } = await import("../../worker/jobs/phase4");
    registerPhase2Handlers(queue);
    registerPhase3Handlers(queue);
    registerPhase4Handlers(queue);
    handlersRegistered = true;
  }

  void draining.drain().catch((error: unknown) => {
    logWarn("local_queue_drain_failed", {
      error: error instanceof Error ? error.message : String(error),
    });
  });
}
