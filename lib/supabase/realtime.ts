import type { OrderStatus } from "@/lib/types";
import { reconcileOrderStatus } from "./orders";
import { createBrowserSupabaseClient } from "./client";

export function subscribeToOrder(
  orderId: string,
  callback: (status: OrderStatus) => void,
): () => void {
  let client: ReturnType<typeof createBrowserSupabaseClient>;
  try {
    client = createBrowserSupabaseClient();
  } catch {
    return () => undefined;
  }
  if (!("channel" in client)) return () => undefined;

  let lastStatus: OrderStatus | null = null;
  const channel = client
    .channel(`customer-order-${orderId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "orders",
        filter: `id=eq.${orderId}`,
      },
      (payload: { new?: Record<string, unknown> }) => {
        const status = reconcileOrderStatus(payload.new?.status);
        if (status === lastStatus) return;
        lastStatus = status;
        callback(status);
      },
    )
    .subscribe();

  return () => {
    if ("unsubscribe" in channel && typeof channel.unsubscribe === "function") {
      void channel.unsubscribe();
    }
  };
}
