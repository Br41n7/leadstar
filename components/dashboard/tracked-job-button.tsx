"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { extractJobIds, readApiError } from "@/lib/api-client";
import { cn } from "@/lib/utils";
import { JobProgress } from "@/components/dashboard/job-progress";

export function TrackedJobButton({
  endpoint,
  body,
  label,
  pendingLabel = "Queueing…",
  disabled,
  className,
}: {
  endpoint: string;
  body?: Record<string, unknown>;
  label: string;
  pendingLabel?: string;
  disabled?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [jobIds, setJobIds] = useState<string[]>([]);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload: unknown = await response.json();
      setJobIds(extractJobIds(payload));
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not queue the job");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={busy || disabled}
        className={cn(
          "inline-flex h-9 items-center justify-center rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60",
          className,
        )}
      >
        {busy ? pendingLabel : label}
      </button>
      {error ? <p className="mt-2 text-xs text-destructive">{error}</p> : null}
      <JobProgress jobIds={jobIds} />
    </div>
  );
}
