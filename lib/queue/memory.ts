import {
  DEFAULT_JOB_OPTIONS,
  JOB_TYPES,
  NoJobHandlerError,
  type JobEnvelope,
  type JobEnqueueInput,
  type JobHandler,
  type JobPayload,
  type JobQueue,
  type JobType,
  type QueueJobStatus,
  type QueueJobView,
} from "./types";

/**
 * DEV-ONLY deterministic in-memory queue.
 *
 * It exists for local development and tests when Redis is unavailable. It does
 * not persist jobs, is not shared between processes, and must never be used in
 * production. Retries and backoff are simulated synchronously by `drain()`.
 */

const MEMORY_TIMESTAMP = "1970-01-01T00:00:00.000Z";

export type MemoryDrainResult = {
  processed: number;
  completed: number;
  failed: number;
  retried: number;
  passes: number;
  simulatedNowMs: number;
};

type MemoryJobRecord = {
  envelope: JobEnvelope;
  status: QueueJobStatus;
  progress: number;
  progressMessage: string | null;
  error: string | null;
  nextAttemptAtMs: number | null;
};

function stableHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress)));
}

function backoffDelayMs(attempts: number): number {
  return DEFAULT_JOB_OPTIONS.backoff.delay * 2 ** Math.max(0, attempts - 1);
}

export class MemoryQueue implements JobQueue {
  private readonly records = new Map<string, MemoryJobRecord>();
  private readonly handlers = new Map<JobType, JobHandler>();

  enqueue<T extends JobPayload>(input: JobEnqueueInput<T>): Promise<JobEnvelope<T>> {
    if (!JOB_TYPES.includes(input.type)) {
      throw new Error(`Unsupported job type: ${input.type}`);
    }
    const idempotencyKey =
      input.idempotencyKey ??
      `${input.type}:${input.orgId}:${stableHash(JSON.stringify(input.payload))}`;
    const id = `mem_${stableHash(idempotencyKey)}`;

    const existing = this.records.get(id);
    if (existing) return Promise.resolve(existing.envelope as JobEnvelope<T>);

    const envelope: JobEnvelope<T> = {
      id,
      type: input.type,
      orgId: input.orgId,
      payload: input.payload,
      idempotencyKey,
      attempts: 0,
      maxAttempts: Math.max(1, input.maxAttempts ?? DEFAULT_JOB_OPTIONS.attempts),
      createdAt: MEMORY_TIMESTAMP,
    };
    this.records.set(id, {
      envelope: envelope as JobEnvelope,
      status: "waiting",
      progress: 0,
      progressMessage: null,
      error: null,
      nextAttemptAtMs: null,
    });
    return Promise.resolve(envelope);
  }

  registerHandler(type: JobType, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  getJob(id: string): Promise<QueueJobView | null> {
    const record = this.records.get(id);
    if (!record) return Promise.resolve(null);
    return Promise.resolve(this.toView(record));
  }

  listJobs(): QueueJobView[] {
    return [...this.records.values()].map((record) => this.toView(record));
  }

  get size(): number {
    return this.records.size;
  }

  /** Removes all queued jobs. Handlers are preserved. Intended for tests. */
  clear(): void {
    this.records.clear();
  }

  async drain(options: { maxPasses?: number; clockMs?: number } = {}): Promise<MemoryDrainResult> {
    const maxPasses = Math.max(1, options.maxPasses ?? 20);
    let now = options.clockMs ?? 0;
    const result: MemoryDrainResult = {
      processed: 0,
      completed: 0,
      failed: 0,
      retried: 0,
      passes: 0,
      simulatedNowMs: now,
    };

    while (result.passes < maxPasses) {
      result.passes += 1;
      const due = [...this.records.values()].filter(
        (record) =>
          record.status === "waiting" ||
          (record.status === "delayed" &&
            record.nextAttemptAtMs !== null &&
            record.nextAttemptAtMs <= now),
      );

      if (due.length === 0) {
        const next = [...this.records.values()]
          .filter(
            (record) =>
              record.status === "delayed" && record.nextAttemptAtMs !== null,
          )
          .map((record) => record.nextAttemptAtMs as number)
          .sort((a, b) => a - b)[0];
        if (next === undefined || next <= now) break;
        now = next;
        continue;
      }

      for (const record of due) {
        if (record.status !== "waiting" && record.status !== "delayed") continue;
        const type = record.envelope.type;
        const handler = this.handlers.get(type);
        if (!handler) {
          // An unhandled job fails visibly; it is never silently discarded.
          record.status = "failed";
          record.error = new NoJobHandlerError(type, record.envelope.id).message;
          record.nextAttemptAtMs = null;
          result.failed += 1;
          result.processed += 1;
          continue;
        }

        record.status = "active";
        record.envelope.attempts += 1;
        result.processed += 1;

        try {
          await handler(record.envelope as JobEnvelope, {
            attempt: record.envelope.attempts,
            updateProgress: (progress, message) => {
              record.progress = clampProgress(progress);
              if (message !== undefined) record.progressMessage = message;
            },
          });
          record.status = "completed";
          record.progress = 100;
          record.progressMessage = "completed";
          record.error = null;
          record.nextAttemptAtMs = null;
          result.completed += 1;
        } catch (error) {
          record.error = errorMessage(error);
          if (record.envelope.attempts < record.envelope.maxAttempts) {
            record.status = "delayed";
            record.nextAttemptAtMs = now + backoffDelayMs(record.envelope.attempts);
            result.retried += 1;
          } else {
            record.status = "failed";
            record.nextAttemptAtMs = null;
            result.failed += 1;
          }
        }
      }
    }

    result.simulatedNowMs = now;
    return result;
  }

  async close(): Promise<void> {
    // Dev-only queue has no connections to release.
  }

  private toView(record: MemoryJobRecord): QueueJobView {
    return {
      id: record.envelope.id,
      type: record.envelope.type,
      orgId: record.envelope.orgId,
      status: record.status,
      progress: record.progress,
      attempts: record.envelope.attempts,
      maxAttempts: record.envelope.maxAttempts,
      idempotencyKey: record.envelope.idempotencyKey,
      error: record.error,
      createdAt: record.envelope.createdAt,
      nextAttemptAt:
        record.nextAttemptAtMs === null
          ? null
          : new Date(record.nextAttemptAtMs).toISOString(),
    };
  }
}
