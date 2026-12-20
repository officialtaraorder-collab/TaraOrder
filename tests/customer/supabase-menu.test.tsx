import { afterEach, describe, expect, it, vi } from "vitest";

import { loadCafeCatalog } from "@/lib/supabase/menu";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createBrowserSupabaseClient);
const originalSupabaseEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
};

function supabaseFixture() {
  const tables: Record<string, unknown[]> = {
    categories: [
      { id: "cat-coffee", name: "Coffee", slug: "coffee", sort_order: 2, is_active: true },
      { id: "cat-pastries", name: "Pastries", slug: "pastries", sort_order: 1, is_active: true },
      { id: "cat-hidden", name: "Archived", slug: "archived", sort_order: 0, is_active: false },
    ],
    menu_items: [
      { id: "item-latte", category_id: "cat-coffee", name: "Latte", description: "Coffee", image_url: null, price_cents: 14500, station: "bar", is_active: true, sort_order: 2 },
      { id: "item-hidden", category_id: "cat-coffee", name: "Archived latte", description: "", image_url: null, price_cents: 9000, station: "bar", is_active: false, sort_order: 1 },
      { id: "item-croissant", category_id: "cat-pastries", name: "Croissant", description: "Baked", image_url: "/croissant.svg", price_cents: 14050, station: "kitchen", is_active: true, sort_order: 1 },
    ],
    modifier_groups: [
      { id: "group-size", name: "Size", selection_type: "single", is_required: true, is_active: true, sort_order: 2 },
      { id: "group-hidden", name: "Archived extras", selection_type: "multiple", is_required: false, is_active: false, sort_order: 1 },
    ],
    modifier_options: [
      { id: "opt-large", group_id: "group-size", name: "Large", price_delta_cents: 12000, is_available: true, sort_order: 1 },
      { id: "opt-hidden", group_id: "group-size", name: "Sold out", price_delta_cents: 500, is_available: false, sort_order: 2 },
    ],
    item_modifiers: [
      { item_id: "item-latte", group_id: "group-size", sort_order: 3 },
      { item_id: "item-latte", group_id: "group-hidden", sort_order: 1 },
    ],
    settings: [
      { key: "cafe_name", value: "Tara Cafe" },
      { key: "theme", value: { accent: "green" } },
    ],
  };

  return {
    from(table: string) {
      return {
        select() {
          return Promise.resolve({ data: tables[table] ?? [], error: null });
        },
      };
    },
  } as never;
}

function setConfiguredCredentials() {
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://configured.example";
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
}

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.NEXT_PUBLIC_TARAORDER_DEMO;
  if (originalSupabaseEnv.url === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseEnv.url;
  }
  if (originalSupabaseEnv.publishableKey === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalSupabaseEnv.publishableKey;
  }
  if (originalSupabaseEnv.anonKey === undefined) {
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  } else {
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalSupabaseEnv.anonKey;
  }
});

describe("Supabase cafe catalog", () => {
  it("returns only active, sorted catalog data with attached modifiers and integer cents", async () => {
    setConfiguredCredentials();
    mockedCreateClient.mockReturnValue(supabaseFixture());

    const result = await loadCafeCatalog();

    expect(result.status).toBe("ready");
    if (result.status !== "ready") throw new Error("Expected ready catalog");
    expect(result.catalog.categories.map((category) => category.name)).toEqual(["Pastries", "Coffee"]);
    expect(result.catalog.menuItems.map((item) => item.name)).toEqual(["Croissant", "Latte"]);
    expect(result.catalog.menuItems.some((item) => item.id === "item-hidden")).toBe(false);
    expect(result.catalog.menuItems.find((item) => item.id === "item-latte")?.modifiers).toEqual([
      { groupId: "group-size", sortOrder: 3 },
    ]);
    expect(result.catalog.modifierGroups).toEqual([
      {
        id: "group-size",
        name: "Size",
        selectionType: "single",
        isRequired: true,
        sortOrder: 2,
        options: [
          { id: "opt-large", name: "Large", priceDelta: 12000, isAvailable: true },
        ],
      },
    ]);
    expect(result.catalog.menuItems.find((item) => item.id === "item-croissant")?.price).toBe(14050);
    expect(result.catalog.publicSettings).toEqual({
      cafe_name: "Tara Cafe",
      theme: { accent: "green" },
    });
  });

  it("uses sample data only when demo mode is explicitly enabled and credentials are missing", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    mockedCreateClient.mockReturnValue({
      status: "unavailable",
      available: false,
      reason: "missing_credentials",
      message: "Supabase credentials are unavailable.",
    } as never);

    const unavailable = await loadCafeCatalog();
    expect(unavailable.status).toBe("unavailable");

    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    const demo = await loadCafeCatalog();
    expect(demo.status).toBe("ready");
    expect(demo.source).toBe("sample");
  });

  it("does not silently substitute sample data when configured credentials fail", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    setConfiguredCredentials();
    mockedCreateClient.mockReturnValue({
      from() {
        return {
          select() {
            return Promise.resolve({ data: null, error: { message: "Network unavailable" } });
          },
        };
      },
    } as never);

    const result = await loadCafeCatalog();

    expect(result.status).toBe("unavailable");
    if (result.status !== "unavailable") throw new Error("Expected unavailable catalog");
    expect(result.reason).toBe("fetch_error");
  });

  it("reports configured credential construction failures instead of using demo data", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://invalid.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "invalid-key";
    mockedCreateClient.mockImplementation(() => {
      throw new Error("Invalid Supabase credentials");
    });

    const result = await loadCafeCatalog();

    expect(result.status).toBe("unavailable");
    if (result.status !== "unavailable") throw new Error("Expected unavailable catalog");
    expect(result.reason).toBe("fetch_error");
  });
});
