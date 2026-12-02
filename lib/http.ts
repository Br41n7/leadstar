import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function jsonError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    { error: { message, details } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new ValidationError("Invalid JSON body");
  }
}

export class ValidationError extends Error {
  constructor(
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

export class AuthorizationError extends Error {
  constructor(message = "You do not have access to this resource") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function handleApiError(error: unknown) {
  if (error instanceof ValidationError) {
    return jsonError(error.message, 400, error.details);
  }
  if (error instanceof ZodError) {
    return jsonError("Invalid input", 400, error.issues);
  }
  if (error instanceof AuthorizationError) {
    return jsonError(error.message, 403);
  }
  console.error(
    JSON.stringify({
      level: "error",
      scope: "api",
      message: error instanceof Error ? error.message : "Unknown error",
    }),
  );
  return jsonError("Something went wrong", 500);
}
