"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type SubmitState = "idle" | "loading" | "success" | "error";

export function ContactForm() {
  const formRef = React.useRef<HTMLFormElement>(null);
  const [state, setState] = React.useState<SubmitState>("idle");
  const [errorMessage, setErrorMessage] = React.useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "loading") return;

    setState("loading");
    setErrorMessage("");

    const formData = new FormData(event.currentTarget);
    const payload = {
      name: String(formData.get("name") ?? "").trim(),
      email: String(formData.get("email") ?? "").trim(),
      company: String(formData.get("company") ?? "").trim(),
      website: String(formData.get("website") ?? "").trim(),
      message: String(formData.get("message") ?? "").trim(),
    };

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const apiError =
          typeof body === "object" && body !== null && "error" in body
            ? body.error
            : null;
        const detail =
          typeof apiError === "string"
            ? apiError
            : typeof apiError === "object" &&
                apiError !== null &&
                "message" in apiError &&
                typeof apiError.message === "string"
              ? apiError.message
              : "Your message could not be sent. Please try again.";
        throw new Error(detail);
      }

      formRef.current?.reset();
      setState("success");
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Your message could not be sent. Please try again.",
      );
      setState("error");
    }
  }

  return (
    <Card>
      <CardContent className="p-6 sm:p-8">
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="name">Your name</Label>
              <Input
                id="name"
                name="name"
                autoComplete="name"
                placeholder="Your name"
                required
                disabled={state === "loading"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                required
                disabled={state === "loading"}
              />
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="company">Company</Label>
              <Input
                id="company"
                name="company"
                autoComplete="organization"
                placeholder="Company name"
                required
                disabled={state === "loading"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                name="website"
                type="text"
                inputMode="url"
                autoComplete="url"
                placeholder="yourcompany.com"
                disabled={state === "loading"}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="message">How can we help?</Label>
            <Textarea
              id="message"
              name="message"
              rows={6}
              placeholder="Tell us a little about your goals or question..."
              required
              disabled={state === "loading"}
            />
          </div>

          <div aria-live="polite" className="min-h-0 space-y-3">
            {state === "success" ? (
              <Alert variant="success">
                <CheckCircle2 />
                <AlertTitle>Message sent</AlertTitle>
                <AlertDescription>
                  Thanks — we received your message and will follow up using the
                  email address you provided.
                </AlertDescription>
              </Alert>
            ) : null}
            {state === "error" ? (
              <Alert variant="destructive">
                <AlertCircle />
                <AlertTitle>Could not send message</AlertTitle>
                <AlertDescription>
                  {errorMessage || "Please try again in a moment."}
                </AlertDescription>
              </Alert>
            ) : null}
          </div>

          <Button type="submit" size="lg" disabled={state === "loading"}>
            {state === "loading" ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Send aria-hidden="true" />
            )}
            {state === "loading" ? "Sending..." : "Send message"}
          </Button>

          <p className="text-xs leading-relaxed text-muted-foreground">
            We will use these details only to respond to your enquiry. See the{" "}
            <Link
              href="/privacy"
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              privacy policy
            </Link>{" "}
            for more information.
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
