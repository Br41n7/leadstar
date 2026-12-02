import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Inbox,
  LockKeyhole,
  Search,
  Sparkles,
  Target,
} from "lucide-react";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Features — Leadstar",
  description:
    "Explore Leadstar's AI market research, lead generation, personalization, automated outreach, AI inbox, and meeting booking features.",
};

const principles = [
  {
    title: "Research before outreach",
    description:
      "Build an ideal customer profile from your inputs before generating a list, so every later step has a clear target.",
    icon: Search,
  },
  {
    title: "Quality over volume",
    description:
      "Fit scores help you prioritize prospects worth reviewing rather than filling a queue with contacts nobody wants.",
    icon: Target,
  },
  {
    title: "Human review stays in control",
    description:
      "Generated messages and sequences are meant to be inspected and approved before they reach a real person.",
    icon: CheckCircle2,
  },
  {
    title: "Separated workspaces",
    description:
      "Organization-level separation keeps each team's data, campaigns, and conversations distinct.",
    icon: LockKeyhole,
  },
];

export default function FeaturesPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Platform"
          title="Everything you need for focused outbound"
          description="One connected workflow for understanding your market, finding likely-fit prospects, and turning replies into meetings."
          actions={
            <>
              <Button size="lg" asChild>
                <Link href="/register">Start free trial</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/how-it-works">See how it works</Link>
              </Button>
            </>
          }
        />

        <FeatureShowcase />

        <section className="py-20 sm:py-24" aria-labelledby="principles-heading">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
                How we think about automation
              </Badge>
              <h2
                id="principles-heading"
                className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                Helpful automation, with boundaries
              </h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Good outbound is relevant and respectful. Leadstar is designed
                to support that standard rather than optimize for volume alone.
              </p>
            </div>

            <div className="mt-12 grid gap-5 sm:grid-cols-2">
              {principles.map((principle) => {
                const Icon = principle.icon;
                return (
                  <Card key={principle.title}>
                    <CardHeader>
                      <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <CardTitle className="mt-4">{principle.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {principle.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        <section className="border-y border-border bg-muted/20 py-20 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div>
              <Badge variant="demo" className="mb-4">
                Illustrative workflow
              </Badge>
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                From signal to reply in one thread
              </h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Imagine a prospect who fits your profile, receives a relevant
                message, replies with a question, and gets a contextual answer —
                all without switching between three separate tools. That is the
                experience Leadstar is built around.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Button asChild>
                  <Link href="/register?source=features">Try the demo</Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/pricing">Compare plans</Link>
                </Button>
              </div>
            </div>
            <Card>
              <CardContent className="space-y-4 p-6">
                {[
                  {
                    icon: Search,
                    label: "Research",
                    value: "Profile built from your website",
                  },
                  {
                    icon: Target,
                    label: "Target",
                    value: "Example prospect scored for fit",
                  },
                  {
                    icon: Sparkles,
                    label: "Draft",
                    value: "Personalized first message prepared",
                  },
                  {
                    icon: Inbox,
                    label: "Reply",
                    value: "Context preserved in the inbox",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="flex items-center gap-3 rounded-lg border border-border px-4 py-3"
                    >
                      <span className="flex size-8 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                          {item.label}
                        </p>
                        <p className="mt-0.5 text-sm">{item.value}</p>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </div>
        </section>

        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
