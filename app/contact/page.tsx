import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, MessageSquareText, ShieldCheck } from "lucide-react";

import { ContactForm } from "@/components/marketing/contact-form";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Contact — Leadstar",
  description: "Ask a question about Leadstar or request help with your account.",
};

export default function ContactPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Get in touch"
          title="Tell us what you are working on"
          description="Send a message about the product, your trial, or a question about your data. We will review it and follow up using the details you provide."
        />

        <section className="py-20 sm:py-24">
          <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-[1.4fr_0.6fr] lg:px-8">
            <div>
              <h2 className="mb-6 text-xl font-semibold tracking-tight">
                Send a message
              </h2>
              <ContactForm />
            </div>

            <div className="space-y-5">
              <Card>
                <CardContent className="p-6">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <MessageSquareText className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold">
                    What happens next
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Your message is recorded by the contact endpoint. We use the
                    details you provide to reply and understand how people are
                    using the product.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <span className="flex size-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-base font-semibold">
                    Privacy matters
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Please do not include sensitive personal data in your
                    message. Our{" "}
                    <Link
                      href="/privacy"
                      className="font-medium text-primary underline-offset-4 hover:underline"
                    >
                      privacy policy
                    </Link>{" "}
                    explains how enquiry data is handled.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6">
                  <h3 className="text-base font-semibold">Quick links</h3>
                  <div className="mt-4 space-y-3 text-sm">
                    <Link
                      href="/faq"
                      className="flex items-center justify-between gap-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Browse common questions
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/register"
                      className="flex items-center justify-between gap-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Start a free trial
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/terms"
                      className="flex items-center justify-between gap-2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      Terms of service
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
