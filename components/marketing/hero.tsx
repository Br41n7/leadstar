"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  Globe2,
  Mail,
  Sparkles,
  Target,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const sampleLeads = [
  {
    name: "Sample Prospect 1",
    role: "Operations lead · Aster Example",
    score: 92,
    barClass: "w-[92%]",
  },
  {
    name: "Sample Prospect 2",
    role: "Growth lead · Harbor Demo",
    score: 87,
    barClass: "w-[87%]",
  },
  {
    name: "Sample Prospect 3",
    role: "Founder · Cobalt Sample",
    score: 81,
    barClass: "w-[81%]",
  },
];

export function Hero() {
  const router = useRouter();
  const [website, setWebsite] = React.useState("");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = website.trim();
    if (!trimmed) return;
    router.push(`/register?website=${encodeURIComponent(trimmed)}`);
  }

  return (
    <section className="relative overflow-hidden border-b border-border">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-gradient-to-b from-primary/10 via-primary/[0.03] to-transparent"
      />
      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-14 px-4 py-20 sm:px-6 sm:py-24 lg:grid-cols-[1.05fr_0.95fr] lg:px-8 lg:py-28">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="rounded-full px-3 py-1" variant="secondary">
              <Sparkles className="mr-1 size-3" aria-hidden="true" />
              Free trial available
            </Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">
              No credit card needed to explore
            </Badge>
          </div>

          <h1 className="mt-6 animate-fade-up text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-[3.5rem] lg:leading-[1.1]">
            Find the right customers.{" "}
            <span className="bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
              Start the right conversation.
            </span>
          </h1>

          <p className="mt-6 max-w-xl animate-fade-up text-pretty text-base leading-relaxed text-muted-foreground [animation-delay:80ms] sm:text-lg">
            Leadstar researches your market, surfaces qualified prospects,
            personalizes outreach, and keeps every reply and meeting in one
            focused workspace.
          </p>

          <form onSubmit={handleSubmit} className="mt-8 max-w-xl animate-fade-up [animation-delay:160ms]">
            <Label htmlFor="website" className="sr-only">
              Your company website
            </Label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Globe2
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  id="website"
                  name="website"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  required
                  value={website}
                  onChange={(event) => setWebsite(event.target.value)}
                  placeholder="Enter your website, e.g. yourcompany.com"
                  className="h-11 pl-9"
                />
              </div>
              <Button type="submit" size="lg" className="h-11">
                Find My Leads
                <ArrowRight aria-hidden="true" />
              </Button>
            </div>
          </form>

          <p className="mt-3 text-sm text-muted-foreground">
            No website?{" "}
            <Link
              href="/register?source=no-website"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Describe your business instead
            </Link>
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              Guided demo workspace
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              Sample leads included
            </span>
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
              Cancel anytime
            </span>
          </div>
        </div>

        <div className="relative">
          <div
            aria-hidden="true"
            className="absolute -inset-6 rounded-[2rem] bg-gradient-to-tr from-primary/10 via-transparent to-primary/10 blur-2xl"
          />
          <Card className="relative animate-fade-up overflow-hidden shadow-xl [animation-delay:240ms]">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Target className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Lead workspace</p>
                  <p className="text-xs text-muted-foreground">Preview mode</p>
                </div>
              </div>
              <Badge variant="demo">Sample data</Badge>
            </div>

            <CardContent className="space-y-5 p-5">
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Sample leads", value: "24" },
                  { label: "Qualified", value: "11" },
                  { label: "Replies", value: "3" },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-border bg-muted/30 p-3"
                  >
                    <p className="text-xs text-muted-foreground">{item.label}</p>
                    <p className="mt-1 text-xl font-semibold">{item.value}</p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {sampleLeads.map((lead) => (
                  <div
                    key={lead.name}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{lead.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {lead.role}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-muted sm:block">
                        <div
                          className={`h-full rounded-full bg-primary/70 ${lead.barClass}`}
                        />
                      </div>
                      <span className="text-xs font-medium text-primary">
                        {lead.score}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <Mail className="size-3.5" aria-hidden="true" />
                    Outreach preview
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-foreground">
                    “Hi Alex — I noticed your team is expanding its operations…”
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <CalendarCheck className="size-3.5" aria-hidden="true" />
                    Next step
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-foreground">
                    Sample meeting · Intro call
                  </p>
                </div>
              </div>

              <p className="text-center text-[11px] text-muted-foreground">
                Illustrative interface preview — all names and numbers above are
                sample data.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
