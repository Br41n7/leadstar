import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import {
  escapeLikePattern,
  getUnsubscribeSecret,
  verifyUnsubscribeToken,
} from "@/lib/phase3/suppression";
import { createAdminClient } from "@/lib/supabase/admin";
import { unsubscribeQuerySchema } from "@/lib/validation";

function page(title: string, message: string, status: number) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex" />
<title>${title} · Leadstar</title>
<style>
  body { font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif; background: #0b0f14; color: #e6edf3; display: grid; place-items: center; min-height: 100vh; margin: 0; }
  main { max-width: 30rem; padding: 2rem; border: 1px solid #2a3441; border-radius: 1rem; background: #121820; }
  h1 { font-size: 1.25rem; margin: 0 0 .75rem; }
  p { line-height: 1.6; margin: 0; color: #9fb0c2; }
</style>
</head>
<body><main><h1>${title}</h1><p>${message}</p></main></body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function GET(request: Request) {
  let orgId: string;
  let email: string;

  try {
    const parsed = unsubscribeQuerySchema.parse({
      token: new URL(request.url).searchParams.get("token") ?? "",
    });
    const verified = verifyUnsubscribeToken(parsed.token, getUnsubscribeSecret());
    if (!verified) {
      return page(
        "Link not valid",
        "This unsubscribe link is invalid or has been altered. Please reply to the sender to opt out.",
        400,
      );
    }
    orgId = verified.orgId;
    email = verified.email;

    const tokenHash = createHash("sha256").update(parsed.token).digest("hex");
    const admin = createAdminClient();

    const { error: recordError } = await admin.from("unsubscribe_records").insert({
      org_id: orgId,
      email,
      reason: "recipient_request",
      token: tokenHash,
    });
    if (recordError && recordError.code !== "23505") {
      throw new Error(recordError.message);
    }

    const { error: suppressionError } = await admin
      .from("suppression_lists")
      .insert({ org_id: orgId, email, reason: "unsubscribe" });
    if (suppressionError && suppressionError.code !== "23505") {
      throw new Error(suppressionError.message);
    }

    const { data: leads } = await admin
      .from("leads")
      .select("id")
      .eq("org_id", orgId)
      .ilike("business_email", escapeLikePattern(email));
    const leadIds = (leads ?? []).map((lead) => lead.id as string);

    if (leadIds.length) {
      await admin
        .from("leads")
        .update({ status: "unsubscribed" })
        .eq("org_id", orgId)
        .in("id", leadIds);
      await admin
        .from("campaign_leads")
        .update({ status: "suppressed" })
        .eq("org_id", orgId)
        .in("lead_id", leadIds);
      await admin
        .from("campaign_emails")
        .update({ status: "cancelled", error: "Recipient unsubscribed" })
        .eq("org_id", orgId)
        .in("lead_id", leadIds)
        .in("status", ["queued", "scheduled"]);
    }

    await admin.from("audit_logs").insert({
      org_id: orgId,
      actor_user_id: null,
      action: "suppression.unsubscribed",
      entity_type: "suppression_list",
      entity_id: null,
      metadata: { email, matchedLeads: leadIds.length },
    });

    return page(
      "You are unsubscribed",
      "Your address has been added to the organization's suppression list. No further outreach emails will be delivered to you.",
      200,
    );
  } catch (error) {
    console.error(
      JSON.stringify({
        level: "error",
        scope: "unsubscribe",
        message: error instanceof Error ? error.message : "Unknown error",
      }),
    );
    return page(
      "Could not process request",
      "The unsubscribe request could not be completed. Please reply to the sender to opt out.",
      500,
    );
  }
}
