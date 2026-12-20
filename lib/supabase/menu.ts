import { createBrowserSupabaseClient } from "./client";
import type {
  CafeCatalog,
  Category,
  MenuItem,
  ModifierGroup,
  ModifierOption,
  Station,
} from "@/lib/types";
import {
  sampleCategories,
  sampleMenuItems,
  sampleModifierGroups,
  sampleModifierOptions,
} from "@/lib/sample-data";

export type CafeCatalogLoadResult =
  | {
      status: "ready";
      source: "supabase" | "sample";
      catalog: CafeCatalog;
    }
  | {
      status: "unavailable";
      source: "supabase";
      reason: "missing_credentials" | "fetch_error";
      message: string;
    };

type QueryError = { message?: string } | null;
type QueryResult = { data: unknown[] | null; error: QueryError };

function safeCents(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new RangeError("Catalog values must be non-negative integer cents");
  }
  return value as number;
}

function asStation(value: unknown): Station {
  if (value === "bar" || value === "kitchen" || value === "both") return value;
  throw new Error("Invalid menu station");
}

function demoCatalog(): CafeCatalog {
  return {
    categories: sampleCategories,
    menuItems: sampleMenuItems,
    modifierGroups: sampleModifierGroups,
    modifierOptions: sampleModifierOptions,
    publicSettings: {},
  };
}

export async function loadCafeCatalog(): Promise<CafeCatalogLoadResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    if (process.env.NEXT_PUBLIC_TARAORDER_DEMO === "true") {
      return { status: "ready", source: "sample", catalog: demoCatalog() };
    }
    return {
      status: "unavailable",
      source: "supabase",
      reason: "missing_credentials",
      message: "Menu unavailable: Supabase credentials are not configured.",
    };
  }

  let client: ReturnType<typeof createBrowserSupabaseClient>;
  try {
    client = createBrowserSupabaseClient();
  } catch (error) {
    return {
      status: "unavailable",
      source: "supabase",
      reason: "fetch_error",
      message: error instanceof Error ? error.message : "Could not initialize Supabase client.",
    };
  }

  if (!("from" in client)) {
    return {
      status: "unavailable",
      source: "supabase",
      reason: "fetch_error",
      message: client.message || "Could not initialize Supabase client.",
    };
  }

  try {
    const [
      categoriesResult,
      itemsResult,
      groupsResult,
      optionsResult,
      attachmentsResult,
      settingsResult,
    ] = await Promise.all([
      client.from("categories").select("*") as unknown as Promise<QueryResult>,
      client.from("menu_items").select("*") as unknown as Promise<QueryResult>,
      client.from("modifier_groups").select("*") as unknown as Promise<QueryResult>,
      client.from("modifier_options").select("*") as unknown as Promise<QueryResult>,
      client.from("item_modifiers").select("*") as unknown as Promise<QueryResult>,
      client.from("settings").select("key,value") as unknown as Promise<QueryResult>,
    ]);

    const results = [
      categoriesResult,
      itemsResult,
      groupsResult,
      optionsResult,
      attachmentsResult,
      settingsResult,
    ];
    const queryError = results.find((result) => result.error);
    if (queryError?.error) {
      throw new Error(queryError.error.message || "Supabase catalog request failed");
    }

    const categories: Category[] = (categoriesResult.data ?? [])
      .filter((row): row is Record<string, unknown> => Boolean(row))
      .filter((row) => row.is_active === true)
      .map((row) => ({
        id: String(row.id),
        name: String(row.name),
        slug: String(row.slug),
        sortOrder: Number(row.sort_order ?? 0),
        isActive: true,
      }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const categoryById = new Map(categories.map((category) => [category.id, category]));
    const menuItems: MenuItem[] = (itemsResult.data ?? [])
      .filter((row): row is Record<string, unknown> => Boolean(row))
      .filter((row) => row.is_active === true)
      .map((row) => {
        const categoryId = String(row.category_id);
        const category = categoryById.get(categoryId);
        return {
          id: String(row.id),
          name: String(row.name),
          description: String(row.description ?? ""),
          price: safeCents(row.price_cents),
          imageUrl: typeof row.image_url === "string" ? row.image_url : "/icon.svg",
          categorySlug: category?.slug ?? "",
          categoryId,
          station: asStation(row.station),
          isAvailable: true,
          sortOrder: Number(row.sort_order ?? 0),
          modifiers: [],
        };
      })
      .filter((item) => item.categorySlug !== "")
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const optionsByGroup = new Map<string, ModifierOption[]>();
    for (const row of optionsResult.data ?? []) {
      if (!row || typeof row !== "object") continue;
      const entry = row as Record<string, unknown>;
      if (entry.is_available !== true) continue;
      const groupId = String(entry.group_id);
      const option: ModifierOption = {
        id: String(entry.id),
        name: String(entry.name),
        priceDelta: safeCents(entry.price_delta_cents),
        isAvailable: true,
      };
      optionsByGroup.set(groupId, [...(optionsByGroup.get(groupId) ?? []), option]);
    }
    for (const [groupId, options] of optionsByGroup) {
      optionsByGroup.set(
        groupId,
        [...options].sort((a, b) => {
          const rowA = (optionsResult.data ?? []).find(
            (row) =>
              row &&
              typeof row === "object" &&
              (row as Record<string, unknown>).id === a.id,
          ) as Record<string, unknown> | undefined;
          const rowB = (optionsResult.data ?? []).find(
            (row) =>
              row &&
              typeof row === "object" &&
              (row as Record<string, unknown>).id === b.id,
          ) as Record<string, unknown> | undefined;
          return Number(rowA?.sort_order ?? 0) - Number(rowB?.sort_order ?? 0);
        }),
      );
    }

    const modifierGroups: ModifierGroup[] = (groupsResult.data ?? [])
      .filter((row): row is Record<string, unknown> => Boolean(row))
      .filter((row) => row.is_active === true)
      .map((row) => {
        const id = String(row.id);
        const selectionType: "single" | "multiple" =
          row.selection_type === "multiple" ? "multiple" : "single";
        return {
          id,
          name: String(row.name),
          selectionType,
          isRequired: row.is_required === true,
          sortOrder: Number(row.sort_order ?? 0),
          options: optionsByGroup.get(id) ?? [],
        };
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const activeGroupIds = new Set(modifierGroups.map((group) => group.id));
    for (const row of attachmentsResult.data ?? []) {
      if (!row || typeof row !== "object") continue;
      const attachment = row as Record<string, unknown>;
      const itemId = String(attachment.item_id);
      const groupId = String(attachment.group_id);
      if (!activeGroupIds.has(groupId)) continue;
      const item = menuItems.find((entry) => entry.id === itemId);
      if (!item) continue;
      item.modifiers.push({
        groupId,
        sortOrder: Number(attachment.sort_order ?? 0),
      });
    }
    for (const item of menuItems) {
      item.modifiers.sort((a, b) => a.sortOrder - b.sortOrder);
    }

    const publicSettings: Record<string, unknown> = {};
    for (const row of settingsResult.data ?? []) {
      if (!row || typeof row !== "object") continue;
      const setting = row as Record<string, unknown>;
      publicSettings[String(setting.key)] = setting.value;
    }

    return {
      status: "ready",
      source: "supabase",
      catalog: {
        categories,
        menuItems,
        modifierGroups,
        modifierOptions: modifierGroups.flatMap((group) => group.options),
        publicSettings,
      },
    };
  } catch (error) {
    return {
      status: "unavailable",
      source: "supabase",
      reason: "fetch_error",
      message: error instanceof Error ? error.message : "Could not load the menu.",
    };
  }
}
