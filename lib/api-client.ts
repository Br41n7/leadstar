export async function readApiError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === "object" && body !== null && "error" in body) {
    const error = body.error;
    if (typeof error === "string") return error;
    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      typeof error.message === "string"
    ) {
      return error.message;
    }
  }
  return "The request could not be completed. Please try again.";
}

export function extractJobIds(payload: unknown): string[] {
  if (typeof payload !== "object" || payload === null) return [];
  if ("jobId" in payload && typeof payload.jobId === "string") {
    return [payload.jobId];
  }
  if ("jobs" in payload && Array.isArray(payload.jobs)) {
    return payload.jobs
      .map((job: unknown) =>
        typeof job === "object" &&
        job !== null &&
        "jobId" in job &&
        typeof job.jobId === "string"
          ? job.jobId
          : null,
      )
      .filter((id): id is string => Boolean(id));
  }
  return [];
}
