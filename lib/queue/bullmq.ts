import { Queue, Worker, type Job, type JobsOptions } from "bullmq";
import { Redis } from "ioredis";
import { logWarn } from "../observability";
import {
  DEFAULT_JOB_OPTIONS,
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
 * BullMQ-backed queue. Server-only. The web process enqueues; only the worker
 * entrypoint calls `startWorker()`, so Next.js route handlers never spawn a
 * consumer accidentally.
 */

export type BullMqOptions = {
  redisUrl?: string;
  queueName?: string;
  prefix?: string;
};

function stableHash(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function clampProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(100, Math.round(progress)));
}

function mapState(state: string): QueueJobStatus {
  switch (state) {
    case "completed":
    case "failed":
    case "delayed":
    case "active":
      return state;
    case "paused":
    case "prioritized":
    case "waiting-children":
    case "waiting":
      return "waiting";
    default:
      return "unknown";
  }
}

export class BullMqQueue implements JobQueue {
  private readonly connection: Redis;
  private readonly queue: Queue<JobEnvelope, unknown, JobType>;
  private readonly handlers = new Map<JobType, JobHandler>();
  private worker: Worker<JobEnvelope, unknown, JobType> | null = null;
  private readonly prefix: string;

  constructor(options: BullMqOptions = {}) {
    const url = options.redisUrl ?? process.env.REDIS_URL;
    if (!url) {
      // Do not include the URL: it can embed Redis credentials.
      throw new Error("REDIS_URL is required to create a BullMQ queue");
    }
    // BullMQ workers require maxRetriesPerRequest to be disabled.
    this.connection = new Redis(url, { maxRetriesPerRequest: null });
    this.prefix = options.prefix ?? "leadstar";
    this.queue = new Queue<JobEnvelope, unknown, JobType>(
      options.queueName ?? "background-jobs",
      { connection: this.connection, prefix: this.prefix },
    );
  }

  registerHandler(type: JobType, handler: JobHandler): void {
    this.handlers.set(type, handler);
  }

  async enqueue<T extends JobPayload>(
    input: JobEnqueueInput<T>,
  ): Promise<JobEnvelope<T>> {
    const idempotencyKey =
      input.idempotencyKey ??
      `${input.type}:${input.orgId}:${stableHash(JSON.stringify(input.payload))}`;
    const envelope: JobEnvelope<T> = {
      id: idempotencyKey,
      type: input.type,
      orgId: input.orgId,
      payload: input.payload,
      idempotencyKey,
      attempts: 0,
      maxAttempts: Math.max(1, input.maxAttempts ?? DEFAULT_JOB_OPTIONS.attempts),
      createdAt: new Date().toISOString(),
    };

    const options: JobsOptions = {
      jobId: idempotencyKey, // BullMQ deduplicates on jobId.
      attempts: envelope.maxAttempts,
      backoff: { ...DEFAULT_JOB_OPTIONS.backoff },
      delay: input.delayMs,
    };
    await this.queue.add(input.type, envelope as JobEnvelope, options);
    return envelope;
  }

  async getJob(id: string): Promise<QueueJobView | null> {
    const job = await this.queue.getJob(id);
    if (!job) return null;
    const state = await job.getState();
    const data = job.data as JobEnvelope | undefined;
    const rawProgress: unknown = job.progress;
    const nestedProgress =
      rawProgress && typeof rawProgress === "object"
        ? (rawProgress as { progress?: unknown }).progress
        : undefined;
    const progress =
      typeof rawProgress === "number"
        ? rawProgress
        : typeof nestedProgress === "number"
          ? nestedProgress
          : 0;
    return {
      id: String(job.id ?? id),
      type: job.name,
      orgId: data?.orgId ?? "",
      status: mapState(state),
      progress: clampProgress(progress),
      attempts: job.attemptsMade,
      maxAttempts: data?.maxAttempts ?? DEFAULT_JOB_OPTIONS.attempts,
      idempotencyKey: data?.idempotencyKey ?? String(job.id ?? id),
      error: job.failedReason ?? null,
      createdAt: data?.createdAt ?? new Date(job.timestamp).toISOString(),
      nextAttemptAt: null,
    };
  }

  /** Starts the consumer. Call once from the worker process only. */
  startWorker(): void {
    if (this.worker) return;
    this.worker = new Worker<JobEnvelope, unknown, JobType>(
      this.queue.name,
      async (job: Job<JobEnvelope, unknown, JobType>) => this.dispatch(job),
      {
        connection: this.connection,
        prefix: this.prefix,
        concurrency: 1,
      },
    );
    this.worker.on("failed", (job, error) => {
      logWarn("background_job_failed", {
        jobId: job ? String(job.id) : null,
        jobType: job?.name ?? null,
        attempts: job?.attemptsMade ?? null,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  private async dispatch(job: Job<JobEnvelope, unknown, JobType>): Promise<unknown> {
    const envelope = job.data as JobEnvelope;
    const handler = this.handlers.get(envelope.type);
    if (!handler) {
      throw new NoJobHandlerError(envelope.type, String(job.id));
    }
    await job.updateProgress(0);
    return handler(envelope, {
      attempt: job.attemptsMade + 1,
      updateProgress: (progress) => {
        void job.updateProgress(clampProgress(progress));
      },
    });
  }

  async close(): Promise<void> {
    if (this.worker) {
      await this.worker.close();
      this.worker = null;
    }
    await this.queue.close();
    try {
      await this.connection.quit();
    } catch {
      // Connection may already be closed during shutdown; nothing else to do.
    }
  }
}

export function createBullMqQueue(options: BullMqOptions = {}): BullMqQueue {
  return new BullMqQueue(options);
}
