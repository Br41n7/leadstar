import type { Metadata } from "next";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { FAQ } from "@/components/marketing/faq";
import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "FAQ — Leadstar",
  description:
    "Answers about Leadstar's free trial, demo data, outreach controls, and workflow.",
};

export default function FaqPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Support"
          title="Questions, answered"
          description="A closer look at how the trial, demo content, and outreach workflow work. If something is missing, send us a message."
        />

        <FAQ showHeader={false} />

        <CtaBanner
          title="Still have a question?"
          description="Use the contact form and we will review your message."
          primaryLabel="Contact us"
          primaryHref="/contact"
          secondaryLabel="Start free trial"
          secondaryHref="/register"
        />
      </main>
      <Footer />
    </>
  );
}
