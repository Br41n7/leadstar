import type { Metadata } from "next";
import Link from "next/link";
import { Check, Minus } from "lucide-react";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { FAQ } from "@/components/marketing/faq";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { PricingTable } from "@/components/marketing/pricing-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  title: "Pricing — Leadstar",
  description:
    "Compare Leadstar plans for exploring, growing, and scaling your outbound workflow.",
};

const comparison = [
  { feature: "Guided demo workspace", starter: true, growth: true, scale: true },
  { feature: "Market research previews", starter: true, growth: true, scale: true },
  { feature: "Prospect discovery & scoring", starter: false, growth: true, scale: true },
  { feature: "Personalized sequences", starter: false, growth: true, scale: true },
  { feature: "Shared AI inbox", starter: false, growth: true, scale: true },
  { feature: "Meeting tracking", starter: false, growth: true, scale: true },
  { feature: "Advanced team controls", starter: false, growth: false, scale: true },
  { feature: "Tailored retention options", starter: false, growth: false, scale: true },
];

function Availability({ value }: { value: boolean }) {
  return value ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-foreground">
      <Check className="size-4 text-primary" aria-hidden="true" />
      Included
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <Minus className="size-4" aria-hidden="true" />
      Not included
    </span>
  );
}

export default function PricingPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Plans"
          title="Simple paths for different stages"
          description="Explore the demo first, then choose a plan when your team is ready to run real campaigns."
          actions={
            <Button size="lg" asChild>
              <Link href="/register">Start free trial</Link>
            </Button>
          }
        />

        <PricingTable showHeader={false} />

        <section className="border-y border-border bg-muted/20 py-20 sm:py-24">
          <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <Badge variant="demo" className="mb-4">
                Illustrative comparison
              </Badge>
              <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Compare what is included
              </h2>
              <p className="mt-4 leading-relaxed text-muted-foreground">
                This table is a preview of planned capabilities. Confirm final
                limits and availability during signup.
              </p>
            </div>

            <Card className="mt-10 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Capability</TableHead>
                    <TableHead>Starter</TableHead>
                    <TableHead>Growth</TableHead>
                    <TableHead>Scale</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {comparison.map((row) => (
                    <TableRow key={row.feature}>
                      <TableCell className="font-medium">{row.feature}</TableCell>
                      <TableCell>
                        <Availability value={row.starter} />
                      </TableCell>
                      <TableCell>
                        <Availability value={row.growth} />
                      </TableCell>
                      <TableCell>
                        <Availability value={row.scale} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>

            <div className="mt-8 flex flex-col items-center gap-3 text-center sm:flex-row sm:justify-center">
              <p className="text-sm text-muted-foreground">Need help choosing?</p>
              <Button variant="outline" size="sm" asChild>
                <Link href="/contact">Ask us a question</Link>
              </Button>
            </div>
          </div>
        </section>

        <FAQ />

        <CtaBanner
          title="Start with the free trial"
          description="Explore the sample workspace and decide when a paid plan makes sense for your team."
        />
      </main>
      <Footer />
    </>
  );
}
