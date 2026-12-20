import type { CheckoutRequest } from "@/lib/order-validation";
import { readLastReceipt, saveLastReceipt, type LocalReceipt } from "@/lib/receipt-storage";
import type { CartLine, OrderStatus } from "@/lib/types";
import { createBrowserSupabaseClient } from "./client";

export type ValidatedOrderResult = {
  id: string;
  status: "pending";
  totalCents: number;
};

export class OrderSubmissionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderSubmissionError";
  }
}

function submissionError(status: number): OrderSubmissionError {
  if (status === 403) {
    return new OrderSubmissionError(
      "This table or verification could not be confirmed. Please refresh the QR and try again.",
    );
  }
  if (status === 429) {
    return new OrderSubmissionError(
      "You already have too many pending orders. Please wait a few minutes, then try again.",
    );
  }
  if (status >= 500) {
    return new OrderSubmissionError(
      "The café is temporarily unable to accept orders. Please try again shortly.",
    );
  }
  return new OrderSubmissionError(
    "Your order could not be accepted. Please check the details and try again.",
  );
}

export async function submitValidatedOrder(
  request: CheckoutRequest,
): Promise<ValidatedOrderResult> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !publishableKey) {
    throw new OrderSubmissionError(
      "Online ordering is unavailable until Supabase is configured.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${url.replace(/\/$/, "")}/functions/v1/validate-order`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        Authorization: `Bearer ${publishableKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    });
  } catch {
    throw new OrderSubmissionError(
      "We could not reach the café. Check your connection and try again.",
    );
  }

  if (!response.ok) throw submissionError(response.status);

  const result = await response.json() as Partial<ValidatedOrderResult>;
  const totalCents = result.totalCents;
  if (
    typeof result.id !== "string" ||
    result.status !== "pending" ||
    !Number.isSafeInteger(totalCents) ||
    (totalCents ?? -1) < 0
  ) {
    throw new OrderSubmissionError(
      "The café returned an incomplete order response. Please try again.",
    );
  }
  return {
    id: result.id,
    status: "pending",
    totalCents: totalCents as number,
  };
}

export function reconcileOrderStatus(status: unknown): OrderStatus {
  if (status === "preparing") return "preparing";
  if (status === "ready") return "ready";
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  return "received";
}

export async function loadCustomerOrder(orderId: string): Promise<LocalReceipt | null> {
  const local = readLastReceipt(orderId);
  const demoMode = process.env.NEXT_PUBLIC_TARAORDER_DEMO === "true";

  let client: ReturnType<typeof createBrowserSupabaseClient>;
  try {
    client = createBrowserSupabaseClient();
  } catch {
    return demoMode ? local : null;
  }
  if (!("from" in client)) return demoMode ? local : null;

  try {
    const orderQuery = client
      .from("orders")
      .select("id,table_name,nickname,status,total_cents,created_at")
      .eq("id", orderId);
    const orderQueryMethods = orderQuery as unknown as {
      maybeSingle?: () => Promise<{ data: Record<string, unknown> | null; error: unknown }>;
      limit?: (count: number) => Promise<{ data: Record<string, unknown>[] | null; error: unknown }>;
      then?: (resolve: (value: unknown) => unknown) => Promise<unknown>;
    };
    let orderResult: { data: Record<string, unknown> | null; error: unknown };
    if (typeof orderQueryMethods.maybeSingle === "function") {
      orderResult = await orderQueryMethods.maybeSingle();
    } else if (typeof orderQueryMethods.limit === "function") {
      const limited = await orderQueryMethods.limit(1);
      orderResult = {
        data: limited.data?.[0] ?? null,
        error: limited.error,
      };
    } else {
      const direct = await (orderQuery as unknown as Promise<{ data: Record<string, unknown> | null; error: unknown }>);
      orderResult = direct;
    }

    if (orderResult.error || !orderResult.data) return demoMode ? local : null;
    const row = orderResult.data;

    const itemQuery = client
      .from("order_items")
      .select("menu_item_id,quantity,unit_price_cents,line_total_cents,station,selected_modifier_ids,selected_modifiers,menu_items(name)")
      .eq("order_id", orderId);
    const itemResult = await itemQuery as unknown as {
      data: Record<string, unknown>[] | null;
      error: unknown;
    };
    if (itemResult.error) return demoMode ? local : null;

    const lines: CartLine[] = (itemResult.data ?? []).map((item) => {
      const menuItem = item.menu_items as { name?: string } | null;
      return {
        id: String(item.id ?? item.menu_item_id ?? ""),
        menuItemId: String(item.menu_item_id ?? ""),
        name: menuItem?.name ?? "Order item",
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price_cents),
        selectedModifierIds: Array.isArray(item.selected_modifier_ids)
          ? item.selected_modifier_ids.map(String)
          : [],
        station: item.station === "kitchen" || item.station === "both" ? item.station : "bar",
      };
    });

    const receipt: LocalReceipt = {
      shopName: "TaraOrder",
      orderNumber: String(row.id),
      dateTime: typeof row.created_at === "string" ? row.created_at : "",
      nickname: typeof row.nickname === "string" ? row.nickname : "",
      table: typeof row.table_name === "string" ? row.table_name : undefined,
      lines,
      total: Number(row.total_cents),
      vibe: "Good vibes",
    };
    saveLastReceipt(receipt);
    return receipt;
  } catch {
    return demoMode ? local : null;
  }
}
