import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  AuthorizationError,
  ValidationError,
  handleApiError,
  jsonError,
  jsonOk,
  readJson,
} from "@/lib/http";

afterEach(() => {
  vi.restoreAllMocks();
});

async function bodyOf(response: Response): Promise<unknown> {
  return response.json();
}

describe("HTTP helpers", () => {
  it("serializes success and error responses without caching", async () => {
    const ok = jsonOk({ hello: "world" }, 201);
    expect(ok.status).toBe(201);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await bodyOf(ok)).toEqual({ hello: "world" });

    const error = jsonError("Not allowed", 403, { reason: "role" });
    expect(error.status).toBe(403);
    expect(error.headers.get("cache-control")).toBe("no-store");
    expect(await bodyOf(error)).toEqual({
      error: { message: "Not allowed", details: { reason: "role" } },
    });
  });

  it("turns invalid JSON into a validation error", async () => {
    const request = new Request("http://localhost/api/test", {
      method: "POST",
      body: "{not-json",
      headers: { "content-type": "application/json" },
    });
    await expect(readJson(request)).rejects.toBeInstanceOf(ValidationError);
  });

  it("maps validation failures to a 400 response", async () => {
    const failure = z.object({ name: z.string().min(2) }).safeParse({ name: "" });
    expect(failure.success).toBe(false);
    if (failure.success) return;

    const response = handleApiError(failure.error);
    expect(response.status).toBe(400);

    const body = (await bodyOf(response)) as {
      error: { message: string; details: unknown[] };
    };
    expect(body.error.message).toBe("Invalid input");
    expect(Array.isArray(body.error.details)).toBe(true);
  });

  it("maps authorization and explicit validation errors to client responses", async () => {
    expect(handleApiError(new AuthorizationError()).status).toBe(403);

    const custom = handleApiError(new ValidationError("Invalid payload", { field: "name" }));
    expect(custom.status).toBe(400);
    expect(await bodyOf(custom)).toEqual({
      error: { message: "Invalid payload", details: { field: "name" } },
    });
  });

  it("does not leak unexpected errors to clients", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const response = handleApiError(new Error("database password leaked"));

    expect(response.status).toBe(500);
    expect(await bodyOf(response)).toEqual({
      error: { message: "Something went wrong", details: undefined },
    });
    expect(logged).toHaveBeenCalledOnce();
  });
});
