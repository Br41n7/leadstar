import {
  CalendarCheck,
  Inbox,
  Mail,
  Search,
  Target,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

type Step = {
  number: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

const steps: Step[] = [
  {
    number: "01",
    title: "Understand your business",
    description:
      "Start with your website or a short description. Leadstar summarizes what you offer, who you serve, and where you fit in the market.",
    icon: Search,
  },
  {
    number: "02",
    title: "Find your customers",
    description:
      "Turn that context into an ideal customer profile, then discover and score prospects that look like a strong fit.",
    icon: Target,
  },
  {
    number: "03",
    title: "Contact prospects",
    description:
      "Generate personalized messages grounded in each prospect's context, and send approved sequences at a sensible pace.",
    icon: Mail,
  },
  {
    number: "04",
    title: "Manage conversations",
    description:
      "Keep replies in a shared inbox with AI-assisted suggestions so your team can respond consistently and stay in control.",
    icon: Inbox,
  },
  {
    number: "05",
    title: "Book meetings",
    description:
      "Identify interested replies, propose convenient times, and track booked conversations alongside the rest of your pipeline.",
    icon: CalendarCheck,
  },
];

export interface HowItWorksProps {
  showHeader?: boolean;
  compact?: boolean;
}

export function HowItWorks({
  showHeader = true,
  compact = false,
}: HowItWorksProps) {
  return (
    <section
      id="how-it-works"
      className={compact ? "py-16" : "py-20 sm:py-24"}
      aria-labelledby="how-it-works-heading"
    >
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {showHeader ? (
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
              The workflow
            </Badge>
            <h2
              id="how-it-works-heading"
              className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              From first signal to booked meeting
            </h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              A clear path from understanding your business to starting useful
              conversations with the right people.
            </p>
          </div>
        ) : (
          <h2 id="how-it-works-heading" className="sr-only">
            How Leadstar works
          </h2>
        )}

        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <Card key={step.number} className="relative h-full overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-primary/70 to-transparent" />
                <CardContent className="flex h-full flex-col p-5">
                  <div className="flex items-center justify-between">
                    <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-muted-foreground">
                      {step.number}
                    </span>
                  </div>
                  <h3 className="mt-5 text-sm font-semibold leading-snug">
                    {step.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </section>
  );
}
