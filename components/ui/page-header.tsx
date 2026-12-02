import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  demoNotice?: string;
}

function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  demoNotice,
  className,
  children,
  ...props
}: PageHeaderProps) {
  return (
    <section
      className={cn(
        "relative overflow-hidden border-b border-border bg-gradient-to-b from-primary/5 via-background to-background",
        className,
      )}
      {...props}
    >
      <div className="mx-auto w-full max-w-6xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {eyebrow ? (
            <Badge variant="outline" className="mb-5 rounded-full px-3 py-1">
              {eyebrow}
            </Badge>
          ) : null}
          <h1 className="animate-fade-up text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            {title}
          </h1>
          {description ? (
            <p className="mx-auto mt-6 max-w-2xl animate-fade-up text-pretty text-base leading-relaxed text-muted-foreground [animation-delay:80ms] sm:text-lg">
              {description}
            </p>
          ) : null}
          {demoNotice ? (
            <p className="mt-4 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {demoNotice}
            </p>
          ) : null}
          {actions ? (
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {actions}
            </div>
          ) : null}
        </div>
        {children}
      </div>
    </section>
  );
}

export { PageHeader };
