import { BullMqQueue } from "./bullmq";
import { MemoryQueue } from "./memory";
import type { JobQueue } from "./types";

/**
 * Server-only queue selector. Uses BullMQ when Redis is configured outside
 * demo mode; otherwise uses the deterministic DEV-ONLY in-memory queue.
 */
export type GetQueueOptions = {
  env?: Record<string, string | undefined>;
  redisUrl?: string;
};

let memoryInstance: MemoryQueue | undefined;
const bullInstances = new Map<string, BullMqQueue>();

/** The in-memory queue is opt-in via LEADSTAR_DEMO_MODE=true. */
export function isQueueDemoMode(env: Record<string, string | undefined>): boolean {
  return (env.LEADSTAR_DEMO_MODE ?? "").trim().toLowerCase() === "true";
}

export function getQueue(options: GetQueueOptions = {}): JobQueue {
  const env = options.env ?? process.env;
  const redisUrl = options.redisUrl ?? env.REDIS_URL;

  if (redisUrl && !isQueueDemoMode(env)) {
    let instance = bullInstances.get(redisUrl);
    if (!instance) {
      instance = new BullMqQueue({ redisUrl });
      bullInstances.set(redisUrl, instance);
    }
    return instance;
  }

  // Singleton so handlers registered by the worker are visible to enqueuers.
  if (!memoryInstance) memoryInstance = new MemoryQueue();
  return memoryInstance;
}

/** Test-only helper; never call from application code. */
export function resetQueueForTests(): void {
  memoryInstance = undefined;
  bullInstances.clear();
}

export type { JobQueue };
