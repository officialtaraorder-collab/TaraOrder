import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), "utf8");
}

describe("Task 1 Supabase browser/auth contracts", () => {
  it("uses only publishable browser configuration and never a service-role key", () => {
    const browser = read("lib/supabase/client.ts");
    const server = read("lib/supabase/server.ts");
    const env = read(".env.example");

    expect(browser).toMatch(/NEXT_PUBLIC_SUPABASE_URL/);
    expect(browser).toMatch(/NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY|NEXT_PUBLIC_SUPABASE_ANON_KEY/);
    expect(browser).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
    expect(server).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
    expect(env).toContain("NEXT_PUBLIC_SUPABASE_URL=");
    expect(env).toContain("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=");
    expect(env).not.toMatch(/SUPABASE_SERVICE_ROLE_KEY|NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY/);
  });

  it("reads staff authorization only from app_metadata.role", () => {
    const auth = read("lib/supabase/auth.ts");

    expect(auth).toContain("app_metadata");
    expect(auth).not.toMatch(/user_metadata/);
  });

  it("returns an explicit unavailable result when credentials are missing", () => {
    const auth = read("lib/supabase/auth.ts");
    const types = read("lib/supabase/types.ts");

    expect(types).toMatch(/unavailable/i);
    expect(auth).toMatch(/unavailable/i);
  });

  it("returns unavailable at runtime when public credentials are absent", async () => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    try {
      const { createBrowserSupabaseClient } = await import(
        "../../lib/supabase/client"
      );
      const { getStaffSession } = await import("../../lib/supabase/auth");

      expect(createBrowserSupabaseClient()).toMatchObject({
        status: "unavailable",
        available: false,
        reason: "missing_credentials",
      });
      await expect(getStaffSession()).resolves.toMatchObject({
        status: "unavailable",
        available: false,
        reason: "missing_credentials",
      });
    } finally {
      if (url !== undefined) process.env.NEXT_PUBLIC_SUPABASE_URL = url;
      if (publishableKey !== undefined) {
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey;
      }
      if (anonKey !== undefined) process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = anonKey;
    }
  });
});
