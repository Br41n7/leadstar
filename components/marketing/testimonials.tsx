import { Quote } from "lucide-react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

const sampleTestimonials = [
  {
    quote:
      "The sample workflow made it easy to understand how we would research a market, prioritize prospects, and write a relevant first message.",
    name: "Avery Example",
    role: "Illustrative role · Demo Co.",
    initials: "AE",
  },
  {
    quote:
      "Seeing research, outreach, replies, and meetings in one place helped our sample team imagine a much cleaner sales process.",
    name: "Jordan Sample",
    role: "Illustrative role · Sample Studio",
    initials: "JS",
  },
  {
    quote:
      "The preview feels focused: less time guessing who to contact, more time improving the message and following up at the right moment.",
    name: "Taylor Demo",
    role: "Illustrative role · Example Labs",
    initials: "TD",
  },
];

export function Testimonials() {
  return (
    <section className="py-20 sm:py-24" aria-labelledby="testimonials-heading">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <Badge variant="demo" className="mb-4 rounded-full px-3 py-1">
            Illustrative demo content
          </Badge>
          <h2
            id="testimonials-heading"
            className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            What a sample team might say
          </h2>
          <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
            These quotes are written examples, not real customer testimonials.
            Leadstar is new, so we choose to be transparent about what is real
            and what is a product illustration.
          </p>
        </div>

        <div className="mt-12 grid gap-5 md:grid-cols-3">
          {sampleTestimonials.map((testimonial) => (
            <Card key={testimonial.name} className="h-full">
              <CardContent className="flex h-full flex-col p-6">
                <Quote
                  className="size-6 text-primary/60"
                  aria-hidden="true"
                />
                <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-foreground">
                  “{testimonial.quote}”
                </blockquote>
                <div className="mt-6 flex items-center gap-3 border-t border-border pt-5">
                  <Avatar className="size-9">
                    <AvatarFallback>{testimonial.initials}</AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-sm font-medium">{testimonial.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {testimonial.role}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <p className="mt-6 text-center text-xs text-muted-foreground">
          No real customer names, companies, or results are represented here.
        </p>
      </div>
    </section>
  );
}
