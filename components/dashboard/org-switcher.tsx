"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronsUpDown, Loader2 } from "lucide-react";

export type OrgOption = { id: string; name: string; slug: string };

export function OrgSwitcher({
  current,
  organizations,
}: {
  current: OrgOption;
  organizations: OrgOption[];
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleChange(orgId: string) {
    setLoading(true);
    await fetch(`/api/organizations/${orgId}/switch`, { method: "POST" });
    router.refresh();
    setLoading(false);
  }

  return (
    <label className="relative inline-flex items-center">
      <span className="sr-only">Switch organization</span>
      {loading ? (
        <Loader2 className="absolute left-2.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
      ) : null}
      <select
        value={current.id}
        disabled={loading}
        onChange={(event) => handleChange(event.target.value)}
        className="h-9 max-w-56 appearance-none rounded-md border border-border bg-background pl-3 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-ring"
      >
        {organizations.map((org) => (
          <option key={org.id} value={org.id}>
            {org.name}
          </option>
        ))}
      </select>
      <ChevronsUpDown className="pointer-events-none absolute right-2.5 size-3.5 text-muted-foreground" aria-hidden="true" />
    </label>
  );
}
