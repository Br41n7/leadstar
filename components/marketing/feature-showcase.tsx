import {
  ArrowRight,
  Check,
  Inbox,
  Mail,
  CalendarCheck,
  Search,
  Sparkles,
  Target,
  Zap,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Feature = {
  title: string;
  description: string;
  icon: LucideIcon;
};

const features: Feature[] = [
  {
    title: "AI market research",
    description:
      "Summarize your market, competitors, and positioning from a website or prompt. Get a shared source of truth before you build a list.",
    icon: Search,
  },
  {
    title: "Lead generation",
    description:
      "Discover prospects, enrich context, and score fit against your ideal customer profile instead of buying another generic list.",
    icon: Target,
  },
  {
    title: "Email personalization",
    description:
      "Draft messages that reference real context and keep a consistent tone, with review controls before anything is sent.",
    icon: Sparkles,
  },
  {
    title: "Automated outreach",
    description:
      "Build multi-step sequences with sensible timing, stop rules, and approvals so automation supports your team instead of replacing it.",
    icon: Zap,
  },
  {
    title: "AI inbox",
    description:
      "Read replies in one place, surface intent, and suggest next steps that help your team respond quickly and accurately.",
    icon: Inbox,
  },
  {
    title: "Meeting booking",
    description:
      "Move interested conversations into a scheduled call and keep the context attached from first touch to booked meeting.",
    icon: CalendarCheck,
  },
];

const researchSignals = [
  { label: "Firmographic fit", value: "Strong", width: "w-[88%]" },
  { label: "Role relevance", value: "High", width: "w-[76%]" },
  { label: "Problem alignment", value: "Promising", width: "w-[64%]" },
];

export function FeatureShowcase() {
  return (
    <section id="features" className="border-y border-border bg-muted/20 py-20 sm:py-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
            Platform features
          </Badge>
          <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            One workspace for the whole outbound motion
          </h2>
          <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
            Research, targeting, messaging, follow-up, and scheduling work
            together — so nothing important gets lost between tools.
          </p>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Search className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <CardTitle>AI market research</CardTitle>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Understand the opportunity before you reach out
                    </p>
                  </div>
                </div>
                <Badge variant="demo">Sample scores</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr]">
                <div className="space-y-3 rounded-lg border border-border bg-background/60 p-4">
                  {researchSignals.map((signal) => (
                    <div key={signal.label}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">{signal.label}</span>
                        <span className="font-medium">{signal.value}</span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className={`h-full rounded-full bg-primary/70 ${signal.width}`} />
                      </div>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-border bg-background/60 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Generated summary
                  </p>
                  <p className="mt-3 text-sm leading-relaxed">
                    “Your sample profile points to operations and growth leaders
                    at growing B2B teams who need clearer pipeline visibility.”
                  </p>
                  <div className="mt-4 flex items-center gap-2 text-xs text-primary">
                    <Check className="size-3.5" aria-hidden="true" />
                    Ready to build a prospect list
                  </div>
                </div>
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground">
                Illustrative output only. Sample scores do not represent real
                prospect data.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Target className="size-5" aria-hidden="true" />
              </span>
              <CardTitle className="mt-4">Lead generation</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {features[1].description}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {["Role", "Industry", "Company size", "Intent"].map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </CardContent>
          </Card>

          {features.slice(2).map((feature) => {
            const Icon = feature.icon;
            return (
              <Card key={feature.title}>
                <CardHeader>
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <CardTitle className="mt-4">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-10 text-center">
          <Button variant="outline" asChild>
            <Link href="/features">
              Explore every feature
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
