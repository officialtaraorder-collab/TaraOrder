import { createBrowserSupabaseClient } from "./client";
import type { CafeCatalog, Category, MenuItem, ModifierGroup, Station } from "@/lib/types";
import type { SupabaseUnavailableResult } from "./types";

export type CategoryInput = {
  id: string | null;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
};

export type SalesSummary = {
  orderCount: number;
  salesCents: number;
};

function isUnavailable(client: unknown): client is SupabaseUnavailableResult {
  return !!client && typeof client === "object" && "status" in client &&
    (client as { status?: unknown }).status === "unavailable";
}

export function isAdminRole(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const appMetadata = (value as { app_metadata?: { role?: unknown } }).app_metadata;
  return appMetadata?.role === "admin";
}

export function validateDailyPin(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}$/.test(value);
}

export const validatePin = validateDailyPin;

export function validateCategorySortOrder(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export const validateSortOrder = validateCategorySortOrder;

export function validateIntegerCents(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export function validateGeofence(
  latitudeOrInput: unknown,
  longitude?: unknown,
  radiusMeters?: unknown,
): boolean {
  if (latitudeOrInput && typeof latitudeOrInput === "object") {
    const input = latitudeOrInput as Record<string, unknown>;
    latitudeOrInput = input.latitude ?? input.lat ?? input.cafeLat ?? input.cafe_lat;
    longitude = input.longitude ?? input.lng ?? input.cafeLng ?? input.cafe_lng;
    radiusMeters = input.radiusMeters ?? input.radius ?? input.geofenceRadiusMeters ?? input.geofence_radius_meters;
  }
  const latitude = latitudeOrInput;
  return typeof latitude === "number" && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 &&
    typeof longitude === "number" && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180 &&
    Number.isSafeInteger(radiusMeters) && (radiusMeters as number) > 0;
}

export async function hashDailyPin(pin: string): Promise<string> {
  if (!validateDailyPin(pin)) throw new Error("Daily PIN must contain exactly four digits.");
  if (!globalThis.crypto?.subtle) throw new Error("Secure PIN hashing is unavailable.");
  const bytes = new TextEncoder().encode(pin);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function summarizeSalesRows(rows: readonly Record<string, unknown>[]): SalesSummary {
  let orderCount = 0;
  let salesCents = 0;
  for (const row of rows) {
    if (row.status !== "completed" && row.status !== "approved") continue;
    const cents = row.total_cents ?? row.totalCents;
    if (typeof cents === "number" && Number.isSafeInteger(cents) && cents >= 0) {
      orderCount += 1;
      salesCents += cents;
    }
  }
  return { orderCount, salesCents };
}

export async function upsertCategory(input: CategoryInput): Promise<boolean> {
  if (!input.name.trim() || !input.slug.trim()) return false;
  if (!validateCategorySortOrder(input.sortOrder)) return false;
  if (typeof input.isActive !== "boolean") return false;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return false;
  const { error } = await client.rpc("admin_upsert_category", {
    p_id: input.id,
    p_name: input.name.trim(),
    p_slug: input.slug.trim().toLowerCase(),
    p_sort_order: input.sortOrder,
    p_is_active: input.isActive,
  });
  return !error;
}

export type MenuItemInput = {
  id: string | null;
  categoryId: string;
  name: string;
  description: string;
  imageUrl?: string | null;
  priceCents: number;
  station: "bar" | "kitchen" | "both";
  isActive: boolean;
  sortOrder: number;
};

export async function upsertMenuItem(input: MenuItemInput): Promise<boolean> {
  if (!input.categoryId || !input.name.trim()) return false;
  if (!validateIntegerCents(input.priceCents) || !validateSortOrder(input.sortOrder)) return false;
  if (!["bar", "kitchen", "both"].includes(input.station) || typeof input.isActive !== "boolean") return false;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return false;
  const { error } = await client.rpc("admin_upsert_menu_item", {
    p_id: input.id,
    p_category_id: input.categoryId,
    p_name: input.name.trim(),
    p_description: input.description.trim(),
    p_image_url: input.imageUrl ?? null,
    p_price_cents: input.priceCents,
    p_station: input.station,
    p_is_active: input.isActive,
    p_sort_order: input.sortOrder,
  });
  return !error;
}

export type ModifierGroupInput = {
  id: string | null;
  name: string;
  selectionType: "single" | "multiple";
  isRequired: boolean;
  sortOrder: number;
  isActive: boolean;
};

export async function upsertModifierGroup(input: ModifierGroupInput): Promise<boolean> {
  if (!input.name.trim() || !["single", "multiple"].includes(input.selectionType)) return false;
  if (!validateSortOrder(input.sortOrder) || typeof input.isRequired !== "boolean" || typeof input.isActive !== "boolean") return false;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return false;
  const { error } = await client.rpc("admin_upsert_modifier_group", {
    p_id: input.id,
    p_name: input.name.trim(),
    p_selection_type: input.selectionType,
    p_is_required: input.isRequired,
    p_sort_order: input.sortOrder,
    p_is_active: input.isActive,
  });
  return !error;
}

export async function setMenuItemAvailability(itemId: string, isAvailable: boolean): Promise<boolean> {
  if (!itemId || typeof isAvailable !== "boolean") return false;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return false;
  const { error } = await client.rpc("admin_set_menu_item_availability", {
    p_item_id: itemId,
    p_is_available: isAvailable,
  });
  return !error;
}

export async function loadSalesSummary(day: string | Date = new Date().toISOString().slice(0, 10)): Promise<SalesSummary> {
  const dayValue = day instanceof Date ? day.toISOString().slice(0, 10) : day;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) throw new Error("Supabase credentials are unavailable.");
  const { data, error } = await client.rpc("admin_sales_summary", { p_day: dayValue });
  if (error) throw new Error(error.message || "Could not load sales summary.");
  if (Array.isArray(data)) {
    if (data.length > 0 && typeof data[0] === "object") {
      const first = data[0] as Record<string, unknown>;
      if ("order_count" in first || "sales_cents" in first) {
        return {
          orderCount: Number(first.order_count ?? 0),
          salesCents: Number(first.sales_cents ?? 0),
        };
      }
    }
    return summarizeSalesRows(data as Record<string, unknown>[]);
  }
  if (data && typeof data === "object") {
    const row = data as Record<string, unknown>;
    return {
      orderCount: Number(row.orderCount ?? row.order_count ?? 0),
      salesCents: Number(row.salesCents ?? row.sales_cents ?? 0),
    };
  }
  return { orderCount: 0, salesCents: 0 };
}

export async function loadAdminCatalog(): Promise<CafeCatalog> {
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) throw new Error("Supabase credentials are unavailable.");
  const [categoriesResult, itemsResult, groupsResult, optionsResult, settingsResult] = await Promise.all([
    client.from("categories").select("*"),
    client.from("menu_items").select("*"),
    client.from("modifier_groups").select("*"),
    client.from("modifier_options").select("*"),
    client.from("settings").select("key,value"),
  ]);
  const results = [categoriesResult, itemsResult, groupsResult, optionsResult, settingsResult];
  const failed = results.find((result) => result.error);
  if (failed?.error) throw new Error(failed.error.message || "Could not load administration data.");

  const categories: Category[] = (categoriesResult.data ?? []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const value = row as Record<string, unknown>;
    return [{
      id: String(value.id),
      name: String(value.name),
      slug: String(value.slug),
      sortOrder: Number(value.sort_order ?? 0),
      isActive: value.is_active === true,
    }];
  }).sort((a, b) => a.sortOrder - b.sortOrder);

  const categoryById = new Map(categories.map((category) => [category.id, category]));
  const menuItems: MenuItem[] = (itemsResult.data ?? []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const value = row as Record<string, unknown>;
    const categoryId = String(value.category_id);
    const category = categoryById.get(categoryId);
    if (!validateIntegerCents(value.price_cents)) return [];
    const station: Station = value.station === "bar" || value.station === "kitchen" || value.station === "both"
      ? value.station : "kitchen";
    return [{
      id: String(value.id),
      name: String(value.name),
      description: String(value.description ?? ""),
      price: value.price_cents,
      imageUrl: typeof value.image_url === "string" ? value.image_url : "/icon.svg",
      categorySlug: category?.slug ?? "",
      categoryId,
      station,
      isAvailable: value.is_active === true,
      sortOrder: Number(value.sort_order ?? 0),
      modifiers: [],
    }];
  }).sort((a, b) => a.sortOrder - b.sortOrder);

  const modifierGroups: ModifierGroup[] = (groupsResult.data ?? []).flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const value = row as Record<string, unknown>;
    return [{
      id: String(value.id),
      name: String(value.name),
      selectionType: (value.selection_type === "multiple" ? "multiple" : "single") as "single" | "multiple",
      isRequired: value.is_required === true,
      sortOrder: Number(value.sort_order ?? 0),
      options: [],
    }];
  }).sort((a, b) => a.sortOrder - b.sortOrder);

  const publicSettings: Record<string, unknown> = {};
  for (const row of settingsResult.data ?? []) {
    if (!row || typeof row !== "object") continue;
    const value = row as Record<string, unknown>;
    publicSettings[String(value.key)] = value.value;
  }

  return {
    categories,
    menuItems,
    modifierGroups,
    modifierOptions: [],
    publicSettings,
  };
}
