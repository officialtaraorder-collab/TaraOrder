import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), "utf8");
}

describe("Task 6 Supabase deployment contracts", () => {
  it("defines staff and admin RPC contracts using app_metadata role claims", () => {
    const sql = read("supabase/migrations/20261220000000_staff_admin_rpcs.sql");

    expect(sql).toContain("transition_order_status");
    expect(sql).toContain("admin_upsert_category");
    expect(sql).toContain("admin_upsert_menu_item");
    expect(sql).toContain("admin_save_settings");
    expect(sql).toMatch(/app_metadata/);
    expect(sql).not.toMatch(/user_metadata/);
    expect(sql).toMatch(/revoke all on function[\s\S]*from public, anon/);
    expect(sql).toMatch(/grant execute[\s\S]*to authenticated/);
  });

  it("removes public order reads and narrows staff read policies", () => {
    const migration = read("supabase/migrations/20261220000000_staff_admin_rpcs.sql");
    const initial = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");

    expect(initial).toContain("revoke all on table public.orders from anon, authenticated");
    expect(initial).toContain("revoke all on table public.order_items from anon, authenticated");
    expect(migration).toMatch(/drop policy if exists "Staff can read orders"/);
    expect(migration).toMatch(/drop policy if exists "Staff can read order items"/);
    expect(migration).toMatch(/app_metadata['"]?[\s\S]*staff[\s\S]*admin/i);
  });

  it("uses an opaque customer-order Edge Function without public order grants", () => {
    const edge = read("supabase/functions/customer-order/index.ts");
    const migration = read("supabase/migrations/20261220000000_staff_admin_rpcs.sql");

    expect(edge).toContain('Object.keys(body).sort().join(",") !== "orderId"');
    expect(edge).toContain("isOpaqueOrderId");
    expect(edge).toContain("if (!isOpaqueOrderId(orderId))");
    expect(edge.indexOf("if (!isOpaqueOrderId(orderId))")).toBeLessThan(
      edge.indexOf('Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")'),
    );
    expect(edge).toContain("Deno.env.get(\"SUPABASE_SERVICE_ROLE_KEY\")");
    expect(edge).not.toContain("NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY");
    expect(migration).not.toContain('create policy "Public can read orders"');
  });

  it("publishes only staff-visible realtime order changes", () => {
    const migration = read("supabase/migrations/20261220000000_staff_admin_rpcs.sql");
    const kdsMigration = read("supabase/migrations/20261220093000_kds_staff_access_rpc.sql");

    expect(migration).toMatch(/supabase_realtime/);
    expect(migration).toMatch(/tablename\s*=\s*'orders'/);
    expect(migration).not.toMatch(/alter publication supabase_realtime add table public\.order_items/i);
    expect(kdsMigration).not.toMatch(/alter publication supabase_realtime add table public\.order_items/i);
  });

  it("keeps service-role credentials out of browser and deployment docs expose server secrets", () => {
    const env = read(".env.example");
    const docs = read("docs/deployment/taraorder-supabase.md");
    const validate = read("supabase/functions/validate-order/index.ts");

    expect(env).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(docs).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(docs).toContain("TURNSTILE_SECRET_KEY");
    expect(docs).toContain("TABLE_SIGNING_SECRET");
    expect(docs).toContain("app_metadata.role");
    expect(validate).toContain('Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")');
  });

  it("documents hosted and local migration, Edge deployment, QR, roles, and smoke tests", () => {
    const docs = read("docs/deployment/taraorder-supabase.md");

    for (const required of [
      "Local",
      "Hosted",
      "migration",
      "Edge",
      "Turnstile",
      "QR",
      "staff",
      "admin",
      "smoke",
    ]) {
      expect(docs.toLowerCase()).toContain(required.toLowerCase());
    }
  });

  it("hardened Edge validation rejects unknown fields and non-integer cents", () => {
    const validate = read("supabase/functions/validate-order/index.ts");

    expect(validate).toMatch(/Object\.keys\([^)]*\)\.sort\(\)/);
    expect(validate).toMatch(/Number\.isSafeInteger\(request\.total\)/);
    expect(validate).toMatch(/lineTotalCents/);
  });
});
