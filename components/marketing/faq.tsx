import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

const faqs = [
  {
    question: "What is Leadstar?",
    answer:
      "Leadstar is an AI-powered workspace for B2B lead generation and sales automation. It helps teams research a market, identify likely-fit prospects, draft personalized outreach, manage replies, and track booked meetings.",
  },
  {
    question: "Can I try Leadstar before choosing a paid plan?",
    answer:
      "Yes. You can start with a free trial and explore a guided demo workspace with sample data. Final trial length and included limits are shown when you create an account.",
  },
  {
    question: "What if I do not have a website yet?",
    answer:
      "You can describe your business during signup instead. Leadstar will use that description to create an initial market and customer profile.",
  },
  {
    question: "Are the logos, stats, and testimonials on this site real?",
    answer:
      "No. They are clearly labeled illustrative demo content. Leadstar is new, so we do not present sample names, numbers, or quotes as real customer evidence.",
  },
  {
    question: "How does Leadstar decide which prospects are qualified?",
    answer:
      "It compares available prospect and company context with the ideal customer profile created from your inputs. Scores are meant to help you prioritize review, not to make final decisions for you.",
  },
  {
    question: "Can my team review messages before they are sent?",
    answer:
      "The workflow is designed around review and approval. You can inspect generated copy and sequences before outreach runs, and adjust or stop them as needed.",
  },
  {
    question: "How do replies and unsubscribe requests work?",
    answer:
      "Replies are collected in the inbox so your team can respond in context. Suppression and unsubscribe requests should be honored for future outreach. See the privacy page for more detail on how this data is handled.",
  },
  {
    question: "Where can I ask a question that is not listed here?",
    answer: (
      <>
        Use the{" "}
        <Link
          href="/contact"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          contact form
        </Link>{" "}
        to send us a message. We will review it and follow up using the details
        you provide.
      </>
    ),
  },
];

export interface FAQProps {
  showHeader?: boolean;
}

export function FAQ({ showHeader = true }: FAQProps) {
  return (
    <section id="faq" className="border-t border-border bg-muted/20 py-20 sm:py-24">
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        {showHeader ? (
          <div className="mx-auto max-w-2xl text-center">
            <Badge variant="outline" className="mb-4 rounded-full px-3 py-1">
              Questions
            </Badge>
            <h2 className="text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Frequently asked questions
            </h2>
            <p className="mt-4 text-pretty leading-relaxed text-muted-foreground">
              A quick overview of how the product, trial, and demo content work.
            </p>
          </div>
        ) : null}

        <div className="mt-12 space-y-3">
          {faqs.map((faq, index) => (
            <Card key={faq.question} className="overflow-hidden">
              <details className="group" open={index === 0}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-sm font-medium text-foreground transition-colors hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                  <span>{faq.question}</span>
                  <ChevronDown
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <div className="border-t border-border px-5 py-4 text-sm leading-relaxed text-muted-foreground">
                  {faq.answer}
                </div>
              </details>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
