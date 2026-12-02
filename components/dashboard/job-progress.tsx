"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

type JobView = {
  id: string;
  type: string;
  status: string;
  progress: number;
  error: string | null;
};

function isTerminal(status: string): boolean {
  return status === "completed" || status === "failed";
}

export function JobProgress({ jobIds }: { jobIds: string[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobView[]>([]);
  const refreshed = useRef(false);
  const key = jobIds.join(",");

  useEffect(() => {
    if (!jobIds.length) {
      setJobs([]);
      return;
    }
    refreshed.current = false;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const responses = await Promise.all(
          jobIds.map(async (id) => {
            const response = await fetch(`/api/jobs/${id}`, { cache: "no-store" });
            if (!response.ok) return null;
            const body = (await response.json()) as { job?: JobView };
            return body.job ?? null;
          }),
        );
        if (cancelled) return;
        const next = responses.filter((job): job is JobView => Boolean(job));
        setJobs(next);
        if (next.length < jobIds.length) {
          timer = setTimeout(poll, 1500);
          return;
        }
        if (next.some((job) => !isTerminal(job.status))) {
          timer = setTimeout(poll, 1500);
          return;
        }
        if (!refreshed.current) {
          refreshed.current = true;
          router.refresh();
        }
      } catch {
        if (!cancelled) timer = setTimeout(poll, 2500);
      }
    }

    void poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // The key keeps the effect stable when a new array instance is rendered.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, router]);

  if (!jobIds.length || jobs.length === 0) return null;

  return (
    <div className="mt-3 space-y-2" aria-live="polite">
      {jobs.map((job) => (
        <div key={job.id} className="rounded-lg border border-border bg-muted/30 px-3 py-2">
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-medium">{job.type.replaceAll("_", " ")}</span>
            <span
              className={cn(
                "capitalize",
                job.status === "failed"
                  ? "text-destructive"
                  : job.status === "completed"
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground",
              )}
            >
              {job.status} · {job.progress}%
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                job.status === "failed" ? "bg-destructive" : "bg-primary",
              )}
              style={{ width: `${job.progress}%` }}
            />
          </div>
          {job.error ? (
            <p className="mt-2 text-xs text-destructive">{job.error}</p>
          ) : null}
        </div>
      ))}
    </div>
  );
}
