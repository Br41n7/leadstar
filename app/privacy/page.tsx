import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";

import { Footer } from "@/components/marketing/footer";
import { Navbar } from "@/components/marketing/navbar";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = {
  title: "Privacy policy — Leadstar",
  description:
    "How Leadstar handles account, business, outreach, and contact data.",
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

export default function PrivacyPage() {
  return (
    <>
      <Navbar />
      <main id="main-content">
        <PageHeader
          eyebrow="Legal"
          title="Privacy policy"
          description="Last updated December 1, 2026. This page explains what data Leadstar processes and the choices available to you."
        />

        <div className="mx-auto w-full max-w-4xl px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
          <Card className="mb-10 border-primary/20 bg-primary/5">
            <CardContent className="p-6 text-sm leading-relaxed text-muted-foreground">
              This policy is a general overview of our practices, not legal
              advice. Where local law provides specific requirements, those
              requirements apply in addition to the descriptions below.
            </CardContent>
          </Card>

          <article className="space-y-12">
            <LegalSection title="1. Scope">
              <p>
                This policy covers the Leadstar marketing site, account
                registration, and the product workspace. It describes data we
                handle directly and data that customers may choose to upload or
                generate inside their own organization workspace.
              </p>
              <p>
                When a customer adds prospect data to Leadstar, that customer is
                generally responsible for having a lawful basis to use it and
                for the messages sent through its account.
              </p>
            </LegalSection>

            <LegalSection title="2. Data we process">
              <ul className="list-disc space-y-2 pl-5">
                <li>
                  <strong className="text-foreground">Account data:</strong>{" "}
                  name, work email, organization details, login information, and
                  preferences.
                </li>
                <li>
                  <strong className="text-foreground">Business inputs:</strong>{" "}
                  website URLs, business descriptions, target criteria, and
                  other context you provide so we can produce research and
                  profile summaries.
                </li>
                <li>
                  <strong className="text-foreground">Prospect and outreach data:</strong>{" "}
                  contact details, enrichment context, generated messages,
                  sequence activity, replies, and meeting information associated
                  with your campaigns.
                </li>
                <li>
                  <strong className="text-foreground">Enquiries:</strong> the
                  information you submit through the{" "}
                  <Link
                    href="/contact"
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    contact form
                  </Link>
                  .
                </li>
                <li>
                  <strong className="text-foreground">Technical and usage data:</strong>{" "}
                  IP address, browser and device information, security logs, and
                  feature usage used to operate and improve the service.
                </li>
              </ul>
            </LegalSection>

            <LegalSection title="3. Why we process it and our lawful bases">
              <p>
                We use account and business input data to provide the service
                you request. The lawful basis is typically performance of a
                contract, or steps taken at your request before entering one.
              </p>
              <p>
                We use technical, security, and limited product-usage data to
                maintain reliability, prevent abuse, and improve features. Our
                lawful basis is generally our legitimate interest in operating a
                secure and useful service, balanced against your rights.
              </p>
              <p>
                Where we rely on consent — for example, for certain optional
                analytics or marketing communications — you can withdraw that
                consent at any time. We may also process data where needed to
                comply with legal obligations or to establish, exercise, or
                defend legal claims.
              </p>
            </LegalSection>

            <LegalSection title="4. AI-assisted processing">
              <p>
                Leadstar uses automated systems and AI models to summarize
                business context, suggest ideal customer profiles, score fit,
                and draft outreach. These outputs are generated suggestions and
                may be inaccurate or incomplete. Your team should review them
                before relying on them or sending messages.
              </p>
              <p>
                We do not sell personal data. Where third-party model or
                infrastructure providers are involved, we aim to use providers
                that offer appropriate contractual and security safeguards.
              </p>
            </LegalSection>

            <LegalSection title="5. Outreach, unsubscribe, and suppression">
              <p>
                Campaigns run through Leadstar may contact people who have not
                previously interacted with your organization. Customers are
                expected to comply with applicable email, privacy, and
                anti-spam rules, including identifying themselves accurately and
                providing a working opt-out mechanism.
              </p>
              <p>
                When an opt-out, unsubscribe request, hard bounce, or similar
                suppression signal is received, Leadstar is designed to record
                it and prevent future outreach to that address in the relevant
                workspace. We may retain a minimal suppression record so the
                request continues to be respected.
              </p>
              <p>
                If you received outreach sent through Leadstar and want to
                opt out, use the unsubscribe option in that message or contact
                the sender. You may also use our{" "}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  contact form
                </Link>{" "}
                so we can help route your request.
              </p>
            </LegalSection>

            <LegalSection title="6. Retention and deletion">
              <p>
                We keep personal data for as long as it is needed to provide the
                service, support your account, meet legal or accounting
                obligations, and resolve disputes. Suppression records may be
                retained longer for the limited purpose of honoring opt-outs.
              </p>
              <p>
                Data may persist in encrypted backups for a period after
                deletion from active systems. You can request deletion or a
                copy of your data through the contact page, subject to
                verification and applicable exceptions.
              </p>
            </LegalSection>

            <LegalSection title="7. Cookies and analytics">
              <p>
                Essential cookies help keep you signed in and protect accounts.
                Optional analytics help us understand which parts of the product
                are useful. Where required, we ask for consent before setting
                non-essential cookies, and you can change your preferences in
                your browser or account settings where available.
              </p>
            </LegalSection>

            <LegalSection title="8. Sharing and service providers">
              <p>
                We may share data with infrastructure, email delivery, model,
                and support providers who need it to operate Leadstar, subject
                to appropriate agreements. We may also disclose data when we
                reasonably believe it is required by law or to protect the
                rights and safety of users or the public.
              </p>
              <p>
                If data is transferred across borders, we aim to rely on
                recognized transfer mechanisms or other safeguards where
                applicable.
              </p>
            </LegalSection>

            <LegalSection title="9. Your rights">
              <p>
                Depending on where you live, you may have the right to access
                your personal data, correct it, delete it, request a portable
                copy, restrict certain processing, object to processing based
                on legitimate interests, or withdraw consent.
              </p>
              <p>
                To make a request, use the{" "}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  contact form
                </Link>
                . We will review requests and respond within the timeframe
                required by applicable law. We may ask for information needed to
                verify your identity.
              </p>
            </LegalSection>

            <LegalSection title="10. Security and children">
              <p>
                We use reasonable technical and organizational measures to
                protect data, including access controls and organization-level
                separation. No system can be guaranteed completely secure, so we
                encourage strong credentials and prompt reporting of suspected
                issues.
              </p>
              <p>
                Leadstar is intended for business use and is not directed at
                children. We do not knowingly collect personal data from
                children through the service.
              </p>
            </LegalSection>

            <LegalSection title="11. Changes to this policy">
              <p>
                We may update this policy as the product evolves. When changes
                are material, we will update the date above and take reasonable
                steps to notify affected users where appropriate.
              </p>
            </LegalSection>

            <LegalSection title="12. Contact">
              <p>
                For privacy questions or requests, use the{" "}
                <Link
                  href="/contact"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  contact page
                </Link>
                . You may also review the{" "}
                <Link
                  href="/terms"
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  terms of service
                </Link>
                .
              </p>
            </LegalSection>
          </article>
        </div>
      </main>
      <Footer />
    </>
  );
}
