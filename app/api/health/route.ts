import { NextResponse } from "next/server";

const required = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];

export async function GET() {
  const missing = required.filter((name) => !process.env[name]);
  return NextResponse.json(
    {
      status: missing.length ? "degraded" : "ok",
      missing,
      demoMode: process.env.LEADSTAR_DEMO_MODE === "true",
    },
    { status: missing.length ? 503 : 200 },
  );
}
