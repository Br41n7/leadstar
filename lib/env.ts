export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export function optionalEnv(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

function cleanUrl(value?: string | null): string | undefined {
  return value?.replace(/\/+$/, "");
}

export const appUrl =
  cleanUrl(
    process.env.NEXT_PUBLIC_APP_URL ||
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.VERCEL_URL,
  ) || "http://localhost:3000";

export const siteUrl =
  cleanUrl(process.env.NEXT_PUBLIC_SITE_URL) ||
  (process.env.NODE_ENV === "production" ? appUrl : "http://localhost:3000");

export const isDemoMode =
  process.env.LEADSTAR_DEMO_MODE === "true" ||
  process.env.NODE_ENV !== "production";

export function envFlag(name: string, fallback: string): string {
  return (process.env[name] || fallback).trim().toLowerCase();
}
