"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { readApiError } from "@/lib/api-client";

function splitList(value: string): string[] {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function BusinessProfileForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    website: "",
    description: "",
    regions: "",
    products: "",
    valueProps: "",
    businessModel: "",
  });

  function update(field: keyof typeof form, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setCreatedId(null);
    try {
      const response = await fetch("/api/business-profiles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          website: form.website,
          description: form.description || undefined,
          targetRegions: splitList(form.regions),
          productsServices: splitList(form.products).map((name) => ({ name })),
          valuePropositions: form.valueProps
            .split("\n")
            .map((claim) => claim.trim())
            .filter(Boolean)
            .map((claim) => ({ claim })),
          businessModel: form.businessModel || undefined,
        }),
      });
      if (!response.ok) throw new Error(await readApiError(response));
      const payload = (await response.json()) as { profile?: { id: string } };
      setCreatedId(payload.profile?.id ?? null);
      setForm({
        name: "",
        website: "",
        description: "",
        regions: "",
        products: "",
        valueProps: "",
        businessModel: "",
      });
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create the project");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="mb-6 rounded-xl border border-border bg-card p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm">
          <span className="mb-1 block font-medium">Business name *</span>
          <input
            required
            minLength={2}
            maxLength={120}
            value={form.name}
            onChange={(event) => update("name", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Northwind Example"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Website *</span>
          <input
            required
            value={form.website}
            onChange={(event) => update("website", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="https://example.com"
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="mb-1 block font-medium">What the business does</span>
          <textarea
            value={form.description}
            onChange={(event) => update("description", event.target.value)}
            rows={3}
            maxLength={4000}
            className="w-full rounded-md border border-border bg-background px-3 py-2"
            placeholder="Describe the offer, market, and proof points. Only add facts you can support."
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Target regions</span>
          <input
            value={form.regions}
            onChange={(event) => update("regions", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="United States, United Kingdom"
          />
          <span className="mt-1 block text-xs text-muted-foreground">Comma separated</span>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Products or services</span>
          <input
            value={form.products}
            onChange={(event) => update("products", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="Sales automation, Lead research"
          />
          <span className="mt-1 block text-xs text-muted-foreground">Comma separated</span>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Business model</span>
          <input
            value={form.businessModel}
            onChange={(event) => update("businessModel", event.target.value)}
            className="h-10 w-full rounded-md border border-border bg-background px-3"
            placeholder="B2B SaaS"
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Value propositions</span>
          <textarea
            value={form.valueProps}
            onChange={(event) => update("valueProps", event.target.value)}
            rows={2}
            className="w-full rounded-md border border-border bg-background px-3 py-2"
            placeholder={"One claim per line\nOnly include claims you can support"}
          />
        </label>
      </div>
      {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      {createdId ? (
        <p className="mt-3 text-sm text-muted-foreground">
          Project created.{" "}
          <Link href={`/dashboard/projects/${createdId}`} className="font-medium text-primary">
            Open project
          </Link>
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-4 inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-60"
      >
        {busy ? "Creating…" : "Create project"}
      </button>
    </form>
  );
}
