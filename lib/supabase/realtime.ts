import type { OrderStatus } from "@/lib/types";
import { loadCustomerOrder } from "./orders";

const ORDER_POLL_INTERVAL_MS = 5_000;

export function subscribeToOrder(
  orderId: string,
  callback: (status: OrderStatus) => void,
): () => void {
  let active = true;
  let lastStatus: OrderStatus | undefined;

  const poll = async () => {
    const order = await loadCustomerOrder(orderId);
    if (!active || !order || order.status === lastStatus) return;
    lastStatus = order.status;
    callback(order.status);
  };

  void poll();
  const interval = setInterval(() => void poll(), ORDER_POLL_INTERVAL_MS);
  return () => {
    active = false;
    clearInterval(interval);
  };
}
