import { createBrowserSupabaseClient } from "./client";
import type { Station } from "@/lib/types";
import type { SupabaseClientResult, SupabaseUnavailableResult } from "./types";

export type KdsStationFilter = "all" | "bar" | "kitchen" | "pending";
export type KdsNextStatus = "approve" | "preparing" | "ready" | "done";
export type KdsOrderStatus = "pending" | "approved" | "preparing" | "ready" | "completed" | "cancelled" | "received";

export type KdsOrderItem = {
  id: string;
  name: string;
  quantity: number;
  station: Station;
  selectedModifiers: string[];
};

export type KdsOrder = {
  id: string;
  tableName: string;
  nickname: string;
  status: KdsOrderStatus;
  totalCents: number;
  createdAt: string;
  items: KdsOrderItem[];
};

export class KdsOrdersLoadError extends Error {
  readonly code = "KDS_ORDERS_LOAD_FAILED";
  readonly originalError: unknown;

  constructor(originalError?: unknown) {
    super("Unable to load active orders. Please try again.");
    this.name = "KdsOrdersLoadError";
    this.originalError = originalError;
  }
}

function isUnavailable(client: SupabaseClientResult | undefined): client is SupabaseUnavailableResult {
  return !!client && "status" in client && client.status === "unavailable";
}

function normalizeStatus(value: unknown): KdsOrderStatus {
  if (value === "approved" || value === "preparing" || value === "ready" || value === "completed" || value === "cancelled") {
    return value;
  }
  if (value === "received") return "received";
  return "pending";
}

function normalizeStation(value: unknown): Station {
  if (value === "bar" || value === "kitchen" || value === "both") return value;
  return "kitchen";
}

function itemName(row: Record<string, unknown>): string {
  if (typeof row.name === "string") return row.name;
  const menuItem = row.menu_items;
  if (menuItem && typeof menuItem === "object" && typeof (menuItem as { name?: unknown }).name === "string") {
    return (menuItem as { name: string }).name;
  }
  return "Menu item";
}

function normalizeOrder(row: Record<string, unknown>): KdsOrder | null {
  if (typeof row.id !== "string") return null;
  const rawItems = Array.isArray(row.order_items) ? row.order_items : [];
  const items = rawItems.flatMap((raw) => {
    if (!raw || typeof raw !== "object") return [];
    const item = raw as Record<string, unknown>;
    if (typeof item.id !== "string") return [];
    const quantity = typeof item.quantity === "number" ? item.quantity : 1;
    const selectedModifiers = Array.isArray(item.selected_modifiers)
      ? item.selected_modifiers.flatMap((entry) =>
          typeof entry === "string"
            ? [entry]
            : entry && typeof entry === "object" && typeof (entry as { name?: unknown }).name === "string"
              ? [(entry as { name: string }).name]
              : [],
        )
      : [];
    return [{
      id: item.id,
      name: itemName(item),
      quantity,
      station: normalizeStation(item.station),
      selectedModifiers,
    }];
  });
  return {
    id: row.id,
    tableName: typeof row.table_name === "string" ? row.table_name : "Table",
    nickname: typeof row.nickname === "string" ? row.nickname : "",
    status: normalizeStatus(row.status),
    totalCents: typeof row.total_cents === "number" ? row.total_cents : 0,
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
    items,
  };
}

export function filterKdsOrders(
  orders: readonly KdsOrder[],
  filter: KdsStationFilter,
): KdsOrder[] {
  if (filter === "pending") return orders.filter((order) => order.status === "pending");
  if (filter === "all") return [...orders];
  return orders.filter((order) =>
    order.items.some((item) => item.station === filter || item.station === "both"),
  );
}

export function deduplicateKdsOrders(orders: readonly KdsOrder[]): KdsOrder[] {
  const byId = new Map<string, KdsOrder>();
  for (const order of orders) byId.set(order.id, order);
  return [...byId.values()];
}

export async function loadKdsOrders(
  stationFilter: KdsStationFilter = "all",
): Promise<KdsOrder[]> {
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) throw new KdsOrdersLoadError(client.message);
  try {
    const query = client
      .from("orders")
      .select("*, order_items(*, menu_items(name))");
    let response;
    if (
      "in" in query &&
      typeof (query as { in?: unknown }).in === "function"
    ) {
      response = await (query as unknown as {
        in(column: string, values: string[]): {
          order(column: string, options: { ascending: boolean }): Promise<{
            data: unknown[] | null;
            error: unknown;
          }>;
        };
      })
        .in("status", ["pending", "approved", "preparing", "ready"])
        .order("created_at", { ascending: true });
    } else {
      response = await (query as unknown as Promise<{
        data: unknown[] | null;
        error: unknown;
      }>);
    }
    const { data, error } = response;
    if (error || !Array.isArray(data)) throw new KdsOrdersLoadError(error);
    return filterKdsOrders(deduplicateKdsOrders(
      data
        .map((row) => normalizeOrder(row as unknown as Record<string, unknown>))
        .filter((order): order is KdsOrder => order !== null),
    ), stationFilter);
  } catch (error) {
    if (error instanceof KdsOrdersLoadError) throw error;
    throw new KdsOrdersLoadError(error);
  }
}

export async function transitionOrder(
  orderId: string,
  nextStatus: KdsNextStatus,
): Promise<boolean> {
  if (!["approve", "preparing", "ready", "done"].includes(nextStatus)) return false;
  const client = createBrowserSupabaseClient();
  if (isUnavailable(client)) return false;
  const { error } = await client.rpc("transition_order_status", {
    order_id: orderId,
    next_status: nextStatus,
  });
  return !error;
}

export function subscribeToKdsOrders(
  callback: (orders: KdsOrder[]) => void,
  onError?: (error: KdsOrdersLoadError) => void,
): () => void {
  const client = createBrowserSupabaseClient();
  if (!client || isUnavailable(client) || typeof (client as { channel?: unknown }).channel !== "function") {
    return () => undefined;
  }

  let timer: ReturnType<typeof setTimeout> | null = null;
  let active = true;
  let lastSignature: string | null = null;

  const reload = async () => {
    if (!active) return;
    let orders: KdsOrder[];
    try {
      orders = await loadKdsOrders("all");
    } catch (error) {
      if (active) {
        onError?.(
          error instanceof KdsOrdersLoadError
            ? error
            : new KdsOrdersLoadError(error),
        );
      }
      return;
    }
    if (!active) return;
    const signature = orders
      .map((order) => `${order.id}:${order.status}:${JSON.stringify(order.items)}`)
      .join("|");
    if (signature !== lastSignature) {
      lastSignature = signature;
      callback(deduplicateKdsOrders(orders));
    }
  };

  const scheduleReload = () => {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void reload();
    }, 40);
  };

  const channel = client
    .channel("taraorder-kds")
    .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, scheduleReload)
    .on("postgres_changes", { event: "*", schema: "public", table: "order_items" }, scheduleReload)
    .subscribe();

  void reload();

  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    client.removeChannel(channel);
  };
}
