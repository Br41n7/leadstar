import type { Metadata } from "next";

import { CtaBanner } from "@/components/marketing/cta-banner";
import { FAQ } from "@/components/marketing/faq";
import { FeatureShowcase } from "@/components/marketing/feature-showcase";
import { Footer } from "@/components/marketing/footer";
import { Hero } from "@/components/marketing/hero";
import { HowItWorks } from "@/components/marketing/how-it-works";
import { LogoCloud } from "@/components/marketing/logo-cloud";
import { Navbar } from "@/components/marketing/navbar";
import { PricingTable } from "@/components/marketing/pricing-table";
import { ResultsShowcase } from "@/components/marketing/results-showcase";
import { Testimonials } from "@/components/marketing/testimonials";

export const metadata: Metadata = {
  title: "Leadstar — AI-powered B2B lead generation",
  description:
    "Research your market, find qualified prospects, personalize outreach, manage replies, and book meetings in one AI-powered workspace.",
};

export default function HomePage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <Hero />
        <LogoCloud />
        <Testimonials />
        <HowItWorks compact />
        <FeatureShowcase />
        <ResultsShowcase />
        <PricingTable />
        <FAQ />
        <CtaBanner />
      </main>
      <Footer />
    </>
  );
}
