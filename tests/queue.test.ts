import { describe, expect, it } from "vitest";
import { MemoryQueue } from "../lib/queue/memory";
import { JOB_TYPES } from "../lib/queue/types";

describe("job types", () => {
  it("includes every phase-one pipeline stage", () => {
    for (const type of [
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
    ]) {
      expect(JOB_TYPES).toContain(type);
    }
  });
});

describe("MemoryQueue (dev-only)", () => {
  it("enqueues and drains a job with progress tracking", async () => {
    const queue = new MemoryQueue();
    let midProgress: number | null = null;
    queue.registerHandler("ping", async (job, context) => {
      context.updateProgress(40, "working");
      const view = await queue.getJob(job.id);
      midProgress = view?.progress ?? null;
      expect(context.attempt).toBe(1);
    });

    const job = await queue.enqueue({
      type: "ping",
      orgId: "org_demo",
      payload: { message: "hello" },
      idempotencyKey: "ping-1",
    });

    const waiting = await queue.getJob(job.id);
    expect(waiting?.status).toBe("waiting");
    expect(waiting?.progress).toBe(0);
    expect(waiting?.idempotencyKey).toBe("ping-1");

    const result = await queue.drain();
    expect(result.processed).toBe(1);
    expect(result.completed).toBe(1);
    expect(midProgress).toBe(40);

    const completed = await queue.getJob(job.id);
    expect(completed?.status).toBe("completed");
    expect(completed?.progress).toBe(100);
    expect(completed?.attempts).toBe(1);
  });

  it("retries with simulated backoff and then completes", async () => {
    const queue = new MemoryQueue();
    let calls = 0;
    queue.registerHandler("contact_enrichment", () => {
      calls += 1;
      if (calls < 3) throw new Error("temporary provider error");
      return true;
    });

    const job = await queue.enqueue({
      type: "contact_enrichment",
      orgId: "org_demo",
      payload: {},
      idempotencyKey: "retry-1",
      maxAttempts: 3,
    });
    const result = await queue.drain();

    expect(result.retried).toBe(2);
    expect(result.completed).toBe(1);
    const view = await queue.getJob(job.id);
    expect(view?.status).toBe("completed");
    expect(view?.attempts).toBe(3);
    expect(view?.error).toBeNull();
  });

  it("marks a job failed after exhausting attempts and records the error", async () => {
    const queue = new MemoryQueue();
    queue.registerHandler("email_delivery", () => {
      throw new Error("permanent failure");
    });

    const job = await queue.enqueue({
      type: "email_delivery",
      orgId: "org_demo",
      payload: {},
      idempotencyKey: "fail-1",
      maxAttempts: 2,
    });
    const result = await queue.drain();

    expect(result.failed).toBe(1);
    expect(result.completed).toBe(0);
    const view = await queue.getJob(job.id);
    expect(view?.status).toBe("failed");
    expect(view?.attempts).toBe(2);
    expect(view?.error).toContain("permanent failure");
    expect(view?.nextAttemptAt).toBeNull();
  });

  it("treats an idempotency key as a single job", async () => {
    const queue = new MemoryQueue();
    let handled = 0;
    queue.registerHandler("ping", () => {
      handled += 1;
    });

    const first = await queue.enqueue({
      type: "ping",
      orgId: "org_demo",
      payload: { value: 1 },
      idempotencyKey: "same-key",
    });
    const second = await queue.enqueue({
      type: "ping",
      orgId: "org_other",
      payload: { value: 2 },
      idempotencyKey: "same-key",
    });

    expect(second.id).toBe(first.id);
    expect(second.orgId).toBe(first.orgId);
    expect(queue.size).toBe(1);
    await queue.drain();
    expect(handled).toBe(1);
  });

  it("fails visibly when no handler is registered or the id is unknown", async () => {
    const queue = new MemoryQueue();
    const job = await queue.enqueue({
      type: "analytics_aggregation",
      orgId: "org_demo",
      payload: {},
      idempotencyKey: "no-handler",
    });

    const result = await queue.drain();
    expect(result.failed).toBe(1);
    const view = await queue.getJob(job.id);
    expect(view?.error).toContain("No handler registered");
    expect(await queue.getJob("mem_unknown")).toBeNull();
  });
});
