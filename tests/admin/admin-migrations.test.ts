import { readdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const migrationDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../../supabase/migrations");
const migrations = readdirSync(migrationDirectory)
  .filter((name) => name.endsWith(".sql"))
  .sort()
  .map((name) => readFileSync(resolve(migrationDirectory, name), "utf8"))
  .join("\n");

function latestFunctionBody(name: string): string {
  const pattern = new RegExp(
    `create or replace function public\\.${name}\\b[\\s\\S]*?as \\$\\$([\\s\\S]*?)\\$\\$;`,
    "gi",
  );
  const matches = [...migrations.matchAll(pattern)];
  return matches.at(-1)?.[1] ?? "";
}

describe("protected admin migration contracts", () => {
  it("rejects non-admin sales summary callers", () => {
    expect(latestFunctionBody("admin_sales_summary")).toMatch(
      /coalesce\(auth\.jwt\(\)->'app_metadata'->>'role',\s*''\)\s*<>\s*'admin'/i,
    );
  });

  it("validates the geofence flag and requires valid coordinates when enabled", () => {
    const body = latestFunctionBody("admin_save_settings");
    expect(body).toMatch(/jsonb_typeof\(p_settings->'geofence_enabled'\)\s*(?:<>|is distinct from)\s*'boolean'/i);
    expect(body).toMatch(/geofence_enabled/i);
    expect(body).toMatch(/cafe_lat/i);
    expect(body).toMatch(/cafe_lng/i);
    expect(body).toMatch(/geofence_radius_meters/i);
  });

  it("protects the full catalog CRUD RPC surface with the app-metadata admin role", () => {
    const names = [
      "admin_delete_category",
      "admin_delete_menu_item",
      "admin_delete_modifier_group",
      "admin_upsert_modifier_option",
      "admin_delete_modifier_option",
      "admin_attach_modifier_group_to_item",
      "admin_detach_modifier_group_from_item",
    ];
    for (const name of names) {
      expect(latestFunctionBody(name), name).toMatch(
        /coalesce\(auth\.jwt\(\)->'app_metadata'->>'role',\s*''\)\s*<>\s*'admin'/i,
      );
    }
  });
});
