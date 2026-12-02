"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-shell";
import { createClient } from "@/lib/supabase/client";

async function hashInvitationToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export default function InvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    params.then(async ({ token: tokenValue }) => {
      if (cancelled) return;
      setToken(tokenValue);
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.push(`/login?next=/invitations/${tokenValue}`);
        return;
      }

      const { data, error } = await supabase.rpc("accept_organization_invitation", {
        p_token_hash: await hashInvitationToken(tokenValue),
      });

      if (error || !data) {
        setStatus("error");
        setMessage(error?.message || "This invitation is invalid or has expired.");
        return;
      }

      await fetch(`/api/organizations/${data}/switch`, { method: "POST" });
      setStatus("done");
      router.refresh();
    });
    return () => {
      cancelled = true;
    };
  }, [params, router]);

  return (
    <AuthShell
      title="Organization invitation"
      description="Join your team’s Leadstar workspace."
    >
      <div className="flex flex-col items-center gap-3 py-6 text-center">
        {status === "loading" ? (
          <>
            <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">Accepting invitation…</p>
          </>
        ) : null}
        {status === "done" ? (
          <>
            <CheckCircle2 className="size-8 text-primary" aria-hidden="true" />
            <p className="text-sm">You’re in. Redirecting to your workspace…</p>
            <button
              onClick={() => router.push("/dashboard")}
              className="mt-2 text-sm font-medium text-primary hover:underline"
            >
              Go to dashboard
            </button>
          </>
        ) : null}
        {status === "error" ? (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        ) : null}
        {token ? null : null}
      </div>
    </AuthShell>
  );
}
