import { NextResponse } from "next/server";
import { handleApiError, readJson } from "@/lib/http";
import { createAdminClient } from "@/lib/supabase/admin";
import { contactCreateSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const input = contactCreateSchema.parse(await readJson(request));
    const admin = createAdminClient();

    const { error } = await admin.from("audit_logs").insert({
      org_id: null,
      actor_user_id: null,
      action: "contact_submission",
      entity_type: "contact_message",
      entity_id: null,
      metadata: {
        name: input.name,
        email: input.email,
        company: input.company || null,
        website: input.website || null,
        message: input.message,
        source: "marketing_contact_form",
      },
    });

    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
