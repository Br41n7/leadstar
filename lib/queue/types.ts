/**
 * Server-only background job contracts. Job payloads stay JSON-serializable so
 * the same envelope works with BullMQ and the local in-memory dev queue.
 */

export const JOB_TYPES = [
  "ping",
  "website_research",
  "competitor_discovery",
  "icp_generation",
  "lead_discovery",
  "contact_enrichment",
  "email_verification",
  "email_generation",
  "campaign_scheduling",
  "email_delivery",
  "follow_up_scheduling",
  "reply_processing",
  "reply_classification",
  "meeting_reminder",
  "analytics_aggregation",
] as const;

export type JobType = (typeof JOB_TYPES)[number];

export type JobPayload = Record<string, unknown>;

export type JobPayloadMap = {
  [K in JobType]: JobPayload;
};

export type JobEnvelope<T = JobPayload> = {
  id: string;
  type: JobType;
  orgId: string;
  payload: T;
  idempotencyKey: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
};

/** A discriminated union of envelopes, one branch per supported job type. */
export type QueueJob = {
  [K in JobType]: JobEnvelope<JobPayloadMap[K]>;
}[JobType];

export type JobEnqueueInput<T = JobPayload> = {
  type: JobType;
  orgId: string;
  payload: T;
  idempotencyKey?: string;
  maxAttempts?: number;
  delayMs?: number;
};

export type JobContext = {
  attempt: number;
  updateProgress: (progress: number, message?: string) => void | Promise<void>;
};

export type JobHandler<T = JobPayload> = (
  job: JobEnvelope<T>,
  context: JobContext,
) => unknown | Promise<unknown>;

export type QueueJobStatus =
  | "waiting"
  | "delayed"
  | "active"
  | "completed"
  | "failed"
  | "unknown";

export type QueueJobView = {
  id: string;
  type: JobType;
  orgId: string;
  status: QueueJobStatus;
  progress: number;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  error: string | null;
  createdAt: string;
  nextAttemptAt: string | null;
};

/** Retry three times in total, with exponential backoff between attempts. */
export const DEFAULT_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 1000 },
};

export interface JobQueue {
  enqueue<T extends JobPayload>(
    input: JobEnqueueInput<T>,
  ): Promise<JobEnvelope<T>>;
  getJob(id: string): Promise<QueueJobView | null>;
  registerHandler(type: JobType, handler: JobHandler): void;
  close(): Promise<void>;
}

export class NotImplementedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotImplementedError";
  }
}

export class NoJobHandlerError extends Error {
  constructor(type: JobType, jobId: string) {
    super(`No handler registered for job type "${type}" (job ${jobId})`);
    this.name = "NoJobHandlerError";
  }
}
