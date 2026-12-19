import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();

function read(relativePath: string): string {
  return readFileSync(join(root, relativePath), "utf8");
}

describe("Task 6 server and route contracts", () => {
  it("defines the initial cafe schema with RLS and public read grants", () => {
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");

    for (const table of [
      "settings",
      "categories",
      "menu_items",
      "modifier_groups",
      "modifier_options",
      "item_modifiers",
      "orders",
      "order_items",
    ]) {
      expect(sql).toContain(`create table if not exists public.${table}`);
      expect(sql).toContain(`alter table public.${table} enable row level security`);
    }

    expect(sql).toMatch(/character varying\(15\)|varchar\(15\)/i);
    expect(sql).toMatch(/station[\s\S]*kitchen[\s\S]*bar/i);
    expect(sql).toMatch(/status[\s\S]*pending[\s\S]*approved[\s\S]*preparing[\s\S]*ready[\s\S]*completed[\s\S]*cancelled/i);
    expect(sql).toContain("grant select");
    expect(sql).toMatch(/revoke all[\s\S]*orders/i);
  });

  it("defines an order validation Edge Function contract", () => {
    const source = read("supabase/functions/validate-order/index.ts");

    for (const contract of [
      "signedTableToken",
      "turnstileToken",
      "daily PIN",
      "geofence",
      "pending",
      "availability",
      "modifier",
      "total",
      "service_role",
    ]) {
      expect(source.toLowerCase()).toContain(contract.toLowerCase());
    }
  });

  it("exposes the protected KDS filter shell", () => {
    const source = read("app/kds/page.tsx");

    for (const label of ["All", "Bar", "Kitchen", "Pending Approval"]) {
      expect(source).toContain(label);
    }
    expect(source).toMatch(/protected auth/i);
    expect(source).toMatch(/realtime/i);
  });

  it("exposes the protected admin placeholder shell", () => {
    const source = read("app/admin/page.tsx");

    for (const label of [
      "Categories",
      "Menu",
      "Modifiers",
      "Theme",
      "Geofence",
      "PIN",
      "Sales",
    ]) {
      expect(source).toContain(label);
    }
    expect(source).toMatch(/protected auth/i);
    expect(source).toMatch(/crud/i);
  });
});
