import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";

import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Terms of service — Leadstar",
  description: "The terms that apply to using the Leadstar website and service.",
};

function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold tracking-tight text-foreground">
        {title}
      </h2>
      <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Legal"
          title="Terms of service"
          description="Last updated December 1, 2026. Please read these terms before using Leadstar."
        />

        <div className="mx-auto w-full max-w-4xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
          <Card className="mb-10 border-primary/20 bg-primary/5">
            <CardContent className="p-6 text-sm leading-relaxed text-muted-foreground">
              These terms are a general description of the rules for using
              Leadstar. They are not legal advice, and specific agreements you
              sign with us may supersede parts of this page.
            </CardContent>
          </Card>

          <article className="space-y-12">
            <LegalSection title="1. Agreement to these terms">
              <p>
                By accessing the Leadstar website, creating an account, or using
                the service, you agree to these terms and to the{" "}
                <Link
                  href="/privacy"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  privacy policy
                </Link>
                . If you are using Leadstar on behalf of an organization, you
                confirm that you have authority to accept these terms for that
                organization.
              </p>
            </LegalSection>

            <LegalSection title="2. Accounts and access">
              <p>
                You are responsible for providing accurate registration details,
                keeping credentials secure, and managing access for members of
                your organization. Notify us promptly if you suspect unauthorized
                access to your account.
              </p>
              <p>
                We may apply access controls and workspace separation to protect
                each organization's data. You should not attempt to bypass those
                controls or access data that is not intended for you.
              </p>
            </LegalSection>

            <LegalSection title="3. Acceptable use">
              <p>
                You agree to use Leadstar lawfully and not for harmful,
                deceptive, harassing, or infringing activity. You are responsible
                for the contacts you upload, the messages you approve, and the
                campaigns you run through your account.
              </p>
              <p>
                You must comply with applicable privacy, data protection, and
                anti-spam requirements. This includes using accurate sender
                information, honoring unsubscribe and suppression requests, and
                avoiding unsolicited messages where consent or another lawful
                basis is required.
              </p>
              <p>
                You may not misuse the service through automated scraping,
                attempts to disrupt availability, reverse engineering beyond
                what applicable law permits, or reselling access without
                permission.
              </p>
            </LegalSection>

            <LegalSection title="4. AI-generated outputs">
              <p>
                Leadstar uses AI systems to produce research summaries, fit
                scores, message drafts, and suggested replies. Outputs may be
                incomplete, outdated, or wrong. They are provided to assist your
                judgment, not to replace it.
              </p>
              <p>
                You should review generated content before relying on it or
                sending it to another person. You remain responsible for claims
                made in your outreach and for ensuring that generated text is
                appropriate for your audience.
              </p>
            </LegalSection>

            <LegalSection title="5. Your data and intellectual property">
              <p>
                You retain rights in the business inputs, prospect records, and
                message content you provide to Leadstar. You grant us a limited
                license to process that content to operate, secure, support, and
                improve the service in accordance with the privacy policy.
              </p>
              <p>
                Leadstar and its design, software, trademarks, and documentation
                remain our property or the property of our licensors. You may
                use the service for your internal business purposes but may not
                copy or resell the product itself.
              </p>
              <p>
                If you send feedback, you allow us to use it to improve the
                product without obligation to you.
              </p>
            </LegalSection>

            <LegalSection title="6. Trials, fees, and billing">
              <p>
                A free trial may be offered to let you explore the demo
                workspace. Trial length, included usage, and any conversion terms
                will be shown in your account or order flow. We may change or
                discontinue trial offers where permitted by applicable law.
              </p>
              <p>
                Paid plans, if selected, are billed according to the plan details
                presented at signup. Fees are generally non-refundable except
                where required by law or expressly stated otherwise. You are
                responsible for applicable taxes.
              </p>
              <p>
                Prices and feature descriptions on this marketing site are
                illustrative previews. Final commercial terms are those shown in
                the product or in a signed agreement.
              </p>
            </LegalSection>

            <LegalSection title="7. Availability and third-party services">
              <p>
                We aim to keep Leadstar available and functioning, but temporary
                interruptions can occur due to maintenance, provider issues, or
                events outside our reasonable control. We do not guarantee
                uninterrupted or error-free operation.
              </p>
              <p>
                The service may integrate with or rely on third-party providers.
                Their availability and terms may affect your use of a feature.
              </p>
            </LegalSection>

            <LegalSection title="8. Disclaimers and limitation of liability">
              <p>
                Leadstar is provided on an “as is” and “as available” basis to
                the extent permitted by law. We do not guarantee specific
                results, response rates, lead quality, or revenue outcomes.
              </p>
              <p>
                To the extent permitted by law, our aggregate liability arising
                from your use of the service is limited to the amount you paid
                for the relevant service in the period leading to the claim, or
                a reasonable minimum where no payment was made. We are not
                liable for indirect or consequential losses where such exclusion
                is permitted.
              </p>
              <p>
                Nothing in these terms limits rights that cannot lawfully be
                limited, including rights you may have as a consumer under
                applicable law.
              </p>
            </LegalSection>

            <LegalSection title="9. Suspension and termination">
              <p>
                You may stop using the service and request account closure at
                any time. We may suspend or terminate access if these terms are
                materially violated, if required by law, or if continued access
                poses a security or operational risk.
              </p>
              <p>
                Provisions that by their nature should survive termination —
                such as payment obligations, disclaimers, and confidentiality —
                may continue to apply.
              </p>
            </LegalSection>

            <LegalSection title="10. Changes to these terms">
              <p>
                We may update these terms as the service evolves. We will change
                the date above and take reasonable steps to notify users of
                material changes where appropriate. Continued use after changes
                take effect indicates acceptance of the updated terms.
              </p>
            </LegalSection>

            <LegalSection title="11. Contact and governing law">
              <p>
                If you have a question about these terms, use the{" "}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  contact page
                </Link>
                .
              </p>
              <p>
                These terms are governed by applicable law in the jurisdiction
                relevant to your use of the service, without limiting mandatory
                consumer protections that may apply to you.
              </p>
            </LegalSection>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
