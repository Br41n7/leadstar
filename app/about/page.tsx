import type { Metadata } from "next";
import Link from "next/link";
import { Compass, HeartHandshake, ShieldCheck, Sparkles } from "lucide-react";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "About — Leadstar",
  description:
    "Learn why Leadstar exists and how we think about AI-assisted B2B outreach.",
};

const values = [
  {
    title: "Relevance first",
    description:
      "A better message to fewer, better-fit people beats a generic message to everyone.",
    icon: Compass,
  },
  {
    title: "Human judgment",
    description:
      "AI should prepare and suggest. Your team decides what is accurate, appropriate, and worth sending.",
    icon: HeartHandshake,
  },
  {
    title: "Trust by design",
    description:
      "Clear separation between workspaces, careful handling of data, and respect for opt-out requests.",
    icon: ShieldCheck,
  },
];

export default function AboutPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Our story"
          title="Better outbound starts with understanding"
          description="Leadstar was imagined for teams tired of guessing who to contact and what to say."
          actions={
            <Button size="lg" asChild>
              <Link href="/register">Explore the demo</Link>
            </Button>
          }
        />

        <section className="py-20 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div>
              <Badge variant="outline" className="mb-5 rounded-full px-3 py-1">
                Why we are building this
              </Badge>
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Sales tools should create clarity, not more noise
              </h2>
              <p className="mt-5 leading-relaxed text-muted-foreground">
                B2B outreach often starts with a vague list and ends with a
                messy inbox. Context gets lost between research, messaging,
                follow-up, and scheduling. Leadstar brings those steps into one
                workflow so your team can focus on the conversation itself.
              </p>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                The goal is not to send more emails. It is to help you find the
                people who are more likely to care, say something useful, and
                follow up when it matters.
              </p>
            </div>
            <Card className="relative overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-20 -top-20 size-56 rounded-full bg-primary/10 blur-3xl"
              />
              <CardContent className="relative p-8">
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Sparkles className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-6 text-xl font-medium leading-relaxed">
                  “Understand the customer first. The message should follow
                  from that understanding.”
                </p>
                <p className="mt-6 text-sm text-muted-foreground">
                  A working principle for the Leadstar product team
                </p>
              </CardContent>
            </Card>
          </div>
        </section>

        <section className="border-y border-border bg-muted/20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                What we care about
              </h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Three ideas guide how we design the product and its defaults.
              </p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
              {values.map((value) => {
                const Icon = value.icon;
                return (
                  <Card key={value.title}>
                    <CardHeader>
                      <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden="true" />
                      </span>
                      <CardTitle className="mt-4">{value.title}</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {value.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        <section className="py-20 sm:py-24">
          <div className="mx-auto max-w-3xl px-4 text-center sm:px-6 lg:px-8">
            <Badge variant="demo" className="mb-5">
              Transparent by default
            </Badge>
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              We are new, and we show it
            </h2>
            <p className="mt-4 leading-relaxed text-muted-foreground">
              Leadstar does not yet have real customer logos, verified results,
              or published testimonials. The examples throughout this site are
              clearly labeled as illustrative product previews. As the product
              grows, we intend to keep that distinction clear.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Button asChild>
                <Link href="/how-it-works">See the workflow</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/contact">Get in touch</Link>
              </Button>
            </div>
          </div>
        </section>

        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
