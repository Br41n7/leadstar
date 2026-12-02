"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notification = {
  id: string;
  title: string;
  body: string | null;
  read_at: string | null;
  created_at: string;
};

export function NotificationsList({ notifications }: { notifications: Notification[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function markRead(id: string) {
    setBusy(id);
    const supabase = createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id);
    setBusy(null);
    router.refresh();
  }

  if (!notifications.length) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card p-10 text-center text-sm text-muted-foreground">
        No notifications yet.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {notifications.map((item) => (
        <div
          key={item.id}
          className="flex items-start justify-between gap-4 rounded-xl border border-border bg-card p-4"
        >
          <div>
            <p className="font-medium">{item.title}</p>
            {item.body ? <p className="mt-1 text-sm text-muted-foreground">{item.body}</p> : null}
            <p className="mt-2 text-xs text-muted-foreground">
              {new Date(item.created_at).toLocaleString()}
            </p>
          </div>
          {!item.read_at ? (
            <button
              type="button"
              onClick={() => markRead(item.id)}
              disabled={busy === item.id}
              className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-60"
            >
              <Check className="size-3" aria-hidden="true" /> Mark read
            </button>
          ) : (
            <span className="text-xs text-muted-foreground">Read</span>
          )}
        </div>
      ))}
    </div>
  );
}
