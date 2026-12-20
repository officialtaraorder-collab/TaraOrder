import { readFileSync, readdirSync } from "node:fs";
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

  it("fails closed for an invalid or missing daily PIN hash", () => {
    const source = read("supabase/functions/validate-order/index.ts");

    expect(source).toContain("typeof storedPinHash");
    expect(source).toContain("{64}");
    expect(source).toMatch(/missing or invalid daily PIN hash/i);
  });

  it("validates exact checkout line shape and modifier selections", () => {
    const source = read("supabase/functions/validate-order/index.ts");

    expect(source).toMatch(/Object\.keys\([^)]*\)\.sort\(\)/);
    expect(source).toMatch(/Duplicate modifier/i);
    expect(source).toMatch(/selection_type/);
    expect(source).toMatch(/is_required|min_selections|max_selections/);
  });

  it("serializes pending-limit trigger checks by device", () => {
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");

    expect(sql).toMatch(/pg_advisory_xact_lock/);
    expect(sql).toMatch(/device_id/);
  });

  it("requires order line totals to equal unit price multiplied by quantity", () => {
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");
    const source = read("supabase/functions/validate-order/index.ts");

    expect(sql).toMatch(/line_total_cents\s*=\s*unit_price_cents\s*\*\s*quantity/i);
    expect(source).toContain("lineTotalCents");
  });

  it("uses exact integer-cent checkout totals and rejects fractional cents", () => {
    const source = read("supabase/functions/validate-order/index.ts");
    const client = read("lib/order-validation.ts");
    const types = read("lib/types.ts");

    expect(source).toMatch(/Number\.isSafeInteger\(request\.total\)/);
    expect(source).toMatch(/request\.total\s*>=\s*0/);
    expect(source).not.toContain("Math.round(checkout.total * 100)");
    expect(source).toMatch(/checkout\.total\s*!==\s*serverTotalCents/);
    expect(client).toContain("computedTotalCents");
    expect(client).toMatch(/unitPrice/);
    expect(types).toContain("export type CentAmount");
  });

  it("makes geofencing opt-in and windowed pending limits", () => {
    const checkout = read("components/customer/checkout-sheet.tsx");
    const edge = read("supabase/functions/validate-order/index.ts");
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");

    expect(checkout).not.toMatch(/shopLat\s*=\s*14\.5995/);
    expect(checkout).toContain("geofenceEnabled");
    expect(edge).toContain("geofence_enabled");
    expect(edge).toContain("pending_device_minutes");
    expect(sql).toContain("pending_device_minutes");
    expect(sql).toMatch(/created_at\s*>=/);
  });

  it("creates orders atomically with modifier snapshots", () => {
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");
    const edge = read("supabase/functions/validate-order/index.ts");

    expect(sql).toContain("create_order_atomic");
    expect(sql).toContain("selected_modifiers");
    expect(sql).toMatch(/jsonb/);
    expect(edge).toContain("/rpc/create_order_atomic");
  });

  it("allows geofence-optional GPS and server-owned atomic order items", () => {
    const edge = read("supabase/functions/validate-order/index.ts");

    expect(edge).toMatch(/gpsLat\?: number/);
    expect(edge).toMatch(/gpsLng\?: number/);
    expect(edge).not.toContain("order_id: orderId");
  });

  it("normalizes setting JSON and rejects inactive modifier groups", () => {
    const sql = read("supabase/migrations/20261219100000_initial_cafe_schema.sql");
    const edge = read("supabase/functions/validate-order/index.ts");

    expect(sql).toMatch(/coalesce\([^;]*value->>'value'[^;]*value::text/);
    expect(edge).toContain("is_active");
    expect(edge).toMatch(/Number\.isInteger\(configuredPendingLimit\)/);
    expect(edge).toMatch(/Number\.isInteger\(configuredPendingMinutes\)/);
    expect(sql).toMatch(/numeric_value_out_of_range/);
    expect(edge).toContain("2147483647");
  });

  it("keeps modifier group selection limits consistent across SQL and Edge validation", () => {
    const migrationDirectory = join(root, "supabase", "migrations");
    const migrationFile = readdirSync(migrationDirectory)
      .filter((name) => name.includes("modifier_group_selection_limits"))
      .sort()
      .at(-1);
    expect(migrationFile).toBeTruthy();
    const migration = readFileSync(
      join(migrationDirectory, migrationFile!),
      "utf8",
    );
    const edge = read("supabase/functions/validate-order/index.ts");

    expect(migration).toMatch(/create or replace function public\.admin_upsert_modifier_group\s*\(\s*p_id uuid,\s*p_name text,\s*p_selection_type text,\s*p_is_required boolean,\s*p_sort_order integer,\s*p_is_active boolean\s*\)/i);
    expect(migration).toMatch(/case\s+p_selection_type[\s\S]*when 'single' then 1[\s\S]*when 'multiple' then 99/i);
    expect(migration).toMatch(/selection_type\s*=\s*excluded\.selection_type/);
    expect(migration).toMatch(/max_selections\s*=\s*excluded\.max_selections/);
    expect(migration).toMatch(/selection_type\s*=\s*'single'[\s\S]*max_selections\s*=\s*1/);
    expect(migration).toMatch(/selection_type\s*=\s*'multiple'[\s\S]*max_selections\s*=\s*99/);
    expect(edge).toMatch(/group\.selection_type\s*===\s*"single"\s*\?\s*1/);
    expect(edge).toMatch(/maximum[\s\S]*?99/);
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
