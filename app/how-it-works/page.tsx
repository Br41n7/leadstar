import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CalendarCheck,
  Inbox,
  Mail,
  Search,
  Target,
} from "lucide-react";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { Footer } from "@/components/marketing/footer";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { Navbar } from "@/components/marketing/navbar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "How it works — Leadstar",
  description:
    "See the five steps from understanding your business to booking meetings with Leadstar.",
};

const stageDetails = [
  {
    step: "1",
    title: "Understand your business",
    input: "Website URL or business description",
    output: "Positioning summary and initial market context",
    icon: Search,
  },
  {
    step: "2",
    title: "Find your customers",
    input: "Market context and target criteria",
    output: "Ideal customer profile and scored prospect list",
    icon: Target,
  },
  {
    step: "3",
    title: "Contact prospects",
    input: "Prospect context and your tone",
    output: "Personalized drafts and reviewable sequences",
    icon: Mail,
  },
  {
    step: "4",
    title: "Manage conversations",
    input: "Inbound replies",
    output: "Shared inbox with suggested next steps",
    icon: Inbox,
  },
  {
    step: "5",
    title: "Book meetings",
    input: "Interested conversations",
    output: "Scheduled calls and a trackable pipeline",
    icon: CalendarCheck,
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Process"
          title="A clear path from research to meetings"
          description="Leadstar connects the steps that usually live in separate spreadsheets, inboxes, and tabs."
          actions={
            <>
              <Button size="lg" asChild>
                <Link href="/register">Start free trial</Link>
              </Button>
              <Button size="lg" variant="outline" asChild>
                <Link href="/features">Explore features</Link>
              </Button>
            </>
          }
        />

        <HowItWorks showHeader={false} />

        <section className="border-y border-border bg-muted/20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
                Stage by stage
              </Badge>
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                What goes in, and what comes out
              </h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                Each stage builds on the last, so context is never lost as a
                prospect moves from discovery to conversation.
              </p>
            </div>

            <Card className="mt-10 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-14">Step</TableHead>
                    <TableHead>Stage</TableHead>
                    <TableHead>You provide</TableHead>
                    <TableHead>Leadstar produces</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stageDetails.map((stage) => {
                    const Icon = stage.icon;
                    return (
                      <TableRow key={stage.step}>
                        <TableCell className="font-medium text-primary">
                          {stage.step}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2 font-medium">
                            <Icon className="size-4 text-muted-foreground" aria-hidden="true" />
                            {stage.title}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {stage.input}
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {stage.output}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
          </div>
        </section>

        <section className="py-20 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-3 lg:px-8">
            {[
              {
                title: "Start with what you have",
                body: "A website is the fastest starting point, but a short description works too. You can refine your profile as you learn more.",
              },
              {
                title: "Review before you send",
                body: "Generated research and messages are suggestions. Your team decides what to approve, edit, or leave out.",
              },
              {
                title: "Keep the context",
                body: "Replies, follow-ups, and meeting details stay connected so the next conversation starts with the full picture.",
              },
            ].map((item) => (
              <Card key={item.title}>
                <CardContent className="p-6">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ArrowRight className="size-4" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-base font-semibold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <CtaBanner
          title="Try the workflow with sample data"
          description="Explore a guided workspace that shows each step without needing a live campaign."
        />
      </main>
      <Footer />
    </>
  );
}
