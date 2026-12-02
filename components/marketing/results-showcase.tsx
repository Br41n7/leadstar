import { ArrowUpRight, BarChart3, CheckCircle2, Clock3, Users } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const metrics = [
  {
    label: "Sample qualified leads",
    value: "184",
    note: "+18% vs. previous sample period",
    icon: Users,
  },
  {
    label: "Sample reply rate",
    value: "12.4%",
    note: "+3.1 pts vs. previous sample period",
    icon: ArrowUpRight,
  },
  {
    label: "Sample meetings booked",
    value: "27",
    note: "Across four example sequences",
    icon: CheckCircle2,
  },
];

const weeklyActivity = [
  { day: "Mon", heightClass: "h-[42%]" },
  { day: "Tue", heightClass: "h-[58%]" },
  { day: "Wed", heightClass: "h-[73%]" },
  { day: "Thu", heightClass: "h-[51%]" },
  { day: "Fri", heightClass: "h-[84%]" },
  { day: "Sat", heightClass: "h-[24%]" },
  { day: "Sun", heightClass: "h-[16%]" },
];

export function ResultsShowcase() {
  return (
    <section id="results" className="py-20 sm:py-24" aria-labelledby="results-heading">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="outline" className="rounded-full px-3 py-1">
                Reporting
              </Badge>
              <Badge variant="demo">Illustrative metrics — sample data only</Badge>
            </div>
            <h2
              id="results-heading"
              className="mt-5 text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              See what is working, and what needs attention
            </h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              Track the full journey from prospect discovery to booked meetings.
              The numbers below are example values used to demonstrate the
              reporting interface.
            </p>
          </div>
        </div>

        <div className="mt-12 grid gap-5 lg:grid-cols-3">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <Card key={metric.label}>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="size-4" aria-hidden="true" />
                    </span>
                    <Badge variant="demo">Sample</Badge>
                  </div>
                  <p className="mt-5 text-xs font-medium text-muted-foreground">
                    {metric.label}
                  </p>
                  <p className="mt-1 text-3xl font-semibold tracking-tight">
                    {metric.value}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">{metric.note}</p>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="mt-5 grid gap-5 lg:grid-cols-[1.6fr_1fr]">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <div>
                <CardTitle>Sample outreach activity</CardTitle>
                <p className="mt-1 text-sm text-muted-foreground">
                  Example touches across a week
                </p>
              </div>
              <BarChart3 className="size-5 text-muted-foreground" aria-hidden="true" />
            </CardHeader>
            <CardContent>
              <div className="flex h-44 items-end justify-between gap-3 border-b border-border pb-2">
                {weeklyActivity.map((item) => (
                  <div key={item.day} className="flex h-full flex-1 flex-col justify-end gap-2">
                    <div
                      className={`w-full rounded-t-md bg-primary/25 ${item.heightClass}`}
                    />
                    <span className="text-center text-[11px] text-muted-foreground">
                      {item.day}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-[11px] text-muted-foreground">
                Bar heights are illustrative and do not represent actual usage.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sample pipeline snapshot</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Illustrative stage distribution
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { stage: "Discovered", count: "184", width: "w-full" },
                { stage: "Contacted", count: "96", width: "w-[72%]" },
                { stage: "Replied", count: "23", width: "w-[38%]" },
                { stage: "Booked", count: "8", width: "w-[18%]" },
              ].map((row) => (
                <div key={row.stage}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{row.stage}</span>
                    <span className="font-medium tabular-nums">{row.count}</span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full bg-primary/60 ${row.width}`} />
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2 border-t border-border pt-4 text-xs text-muted-foreground">
                <Clock3 className="size-3.5" aria-hidden="true" />
                Updated in the sample workspace
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
