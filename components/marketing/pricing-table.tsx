import Link from "next/link";
import { Check, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const plans = [
  {
    name: "Starter",
    price: "$0",
    period: "to explore",
    description: "For trying the workflow with a guided demo workspace.",
    features: [
      "Sample lead workspace",
      "Market research preview",
      "A small number of sample sequences",
      "Basic activity overview",
      "Community-style help resources",
    ],
    cta: "Start free",
    href: "/register?plan=starter",
    featured: false,
  },
  {
    name: "Growth",
    price: "$49",
    period: "per month",
    description: "For teams ready to run a repeatable outbound motion.",
    features: [
      "Everything in Starter",
      "Lead discovery and scoring",
      "Personalized sequence drafting",
      "Shared AI inbox and replies",
      "Meeting tracking and reporting",
    ],
    cta: "Choose Growth",
    href: "/register?plan=growth",
    featured: true,
  },
  {
    name: "Scale",
    price: "Custom",
    period: "talk to us",
    description: "For larger teams with specific workflow and control needs.",
    features: [
      "Everything in Growth",
      "Advanced team controls",
      "Custom workflow review",
      "Priority onboarding support",
      "Tailored data retention options",
    ],
    cta: "Contact sales",
    href: "/contact?plan=scale",
    featured: false,
  },
];

export interface PricingTableProps {
  showHeader?: boolean;
}

export function PricingTable({ showHeader = true }: PricingTableProps) {
  return (
    <section id="pricing" className="py-20 sm:py-24">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        {showHeader ? (
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
              Pricing
            </Badge>
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Start small. Scale when it works for you.
            </h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              Pick a path that matches where your team is today. You can review
              full plan details and limits during signup.
            </p>
            <Badge variant="demo" className="mt-5">
              Illustrative pricing shown for this preview
            </Badge>
          </div>
        ) : null}

        <div className="mx-auto mt-12 grid max-w-5xl gap-5 lg:grid-cols-3">
          {plans.map((plan) => (
            <Card
              key={plan.name}
              className={cn(
                "relative flex h-full flex-col",
                plan.featured && "border-primary/60 shadow-lg shadow-primary/5",
              )}
            >
              {plan.featured ? (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
                  Most popular
                </div>
              ) : null}
              <CardHeader className="p-6 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-xl">{plan.name}</CardTitle>
                  {plan.featured ? (
                    <Sparkles className="size-4 text-primary" aria-hidden="true" />
                  ) : null}
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {plan.description}
                </p>
                <div className="mt-5 flex items-baseline gap-1.5">
                  <span className="text-3xl font-semibold tracking-tight">
                    {plan.price}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {plan.period}
                  </span>
                </div>
              </CardHeader>
              <CardContent className="flex flex-1 flex-col p-6 pt-0">
                <Button
                  asChild
                  variant={plan.featured ? "default" : "outline"}
                  className="w-full"
                >
                  <Link href={plan.href}>{plan.cta}</Link>
                </Button>
                <div className="my-6 h-px bg-border" />
                <ul className="flex-1 space-y-3">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
                    >
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ))}
        </div>

        <p className="mt-8 text-center text-xs text-muted-foreground">
          Prices and feature sets are illustrative before final launch. No
          payment is taken from this marketing page.
        </p>
      </div>
    </section>
  );
}
