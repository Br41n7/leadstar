import { createAdminClient } from "../lib/supabase/admin";

export type TrackedJobStatus = "active" | "completed" | "failed";

export type JobStatusUpdate = {
  error?: string | null;
  result?: unknown;
  attempts?: number;
};

function hasSupabaseEnv(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

/** Writes queue progress to the durable background_jobs record. */
export async function updateJobStatus(
  jobId: string,
  status: TrackedJobStatus,
  progress: number,
  options: JobStatusUpdate = {},
): Promise<void> {
  if (!hasSupabaseEnv()) return;

  const patch: Record<string, unknown> = {
    status,
    progress,
    updated_at: new Date().toISOString(),
  };
  if (status === "active" || status === "completed") patch.error = null;
  if (status === "completed") patch.result = options.result ?? null;
  if (status === "failed") patch.error = options.error ?? "Job failed";
  if (options.attempts !== undefined) patch.attempts = options.attempts;

  try {
    const { error } = await createAdminClient()
      .from("background_jobs")
      .update(patch)
      .eq("id", jobId);
    if (error) {
      console.error(
        JSON.stringify({
          level: "warn",
          scope: "worker",
          message: "background_job_update_failed",
          jobId,
          status,
          error: error.message,
        }),
      );
    }
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "warn",
        scope: "worker",
        message: "background_job_update_failed",
        jobId,
        status,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
  }
}
