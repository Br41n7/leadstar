import { Badge } from "@/components/ui/badge";

const sampleLogos = [
  "Aster Labs",
  "Bluepeak",
  "Copperfield",
  "Meridian Works",
  "Northstar",
  "Orbit Studio",
];

export function LogoCloud() {
  return (
    <section className="border-b border-border py-14" aria-labelledby="logo-cloud-heading">
      <div className="mx-auto w-full max-w-6xl px-4 text-center sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <h2
            id="logo-cloud-heading"
            className="text-xs font-semibold uppercase tracking-widest text-muted-foreground"
          >
            Example teams that could use Leadstar
          </h2>
          <Badge variant="demo">Illustrative logos · not real customers</Badge>
        </div>
        <div className="mt-8 grid grid-cols-2 items-center gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-6">
          {sampleLogos.map((logo) => (
            <div
              key={logo}
              className="flex items-center justify-center rounded-lg border border-border/70 bg-card px-3 py-4 text-sm font-semibold tracking-tight text-muted-foreground transition-colors hover:text-foreground"
            >
              {logo}
            </div>
          ))}
        </div>
        <p className="mt-6 text-xs text-muted-foreground">
          These names are fictional placeholders shown for layout demonstration
          only. Leadstar has no real customer logos to display yet.
        </p>
      </div>
    </section>
  );
}
