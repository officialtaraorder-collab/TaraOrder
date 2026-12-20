import type { CheckoutRequest } from "@/lib/order-validation";
import { readLastReceipt, saveLastReceipt, type LocalReceipt } from "@/lib/receipt-storage";
import type { OrderStatus } from "@/lib/types";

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

  let result: Partial<ValidatedOrderResult>;
  try {
    result = await response.json() as Partial<ValidatedOrderResult>;
  } catch {
    throw new OrderSubmissionError(
      "The café returned an incomplete order response. Please try again.",
    );
  }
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

type CustomerOrderResponse = {
  receipt?: unknown;
  status?: unknown;
};

function isReceipt(value: unknown): value is LocalReceipt {
  if (typeof value !== "object" || value === null) return false;
  const receipt = value as Partial<LocalReceipt>;
  return (
    typeof receipt.shopName === "string" &&
    typeof receipt.orderNumber === "string" &&
    typeof receipt.dateTime === "string" &&
    typeof receipt.nickname === "string" &&
    Array.isArray(receipt.lines) &&
    Number.isSafeInteger(receipt.total) &&
    typeof receipt.vibe === "string"
  );
}

function configuredSupabase(): { url: string; publishableKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !publishableKey) return null;
  return { url: url.replace(/\/$/, ""), publishableKey };
}

function hasSupabaseConfiguration(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
}

function demoFallback(orderId: string): { receipt: LocalReceipt; status: OrderStatus } | null {
  const local = readLastReceipt(orderId);
  if (process.env.NEXT_PUBLIC_TARAORDER_DEMO !== "true" || !local) return null;
  return { receipt: local, status: "received" };
}

export async function loadCustomerOrder(
  orderId: string,
): Promise<{ receipt: LocalReceipt; status: OrderStatus } | null> {
  const config = configuredSupabase();
  if (!config) {
    return hasSupabaseConfiguration() ? null : demoFallback(orderId);
  }

  let response: Response;
  try {
    response = await fetch(`${config.url}/functions/v1/customer-order`, {
      method: "POST",
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ orderId }),
    });
  } catch {
    return null;
  }
  if (!response.ok) return null;

  try {
    const result = await response.json() as CustomerOrderResponse;
    if (!isReceipt(result.receipt)) return null;
    const receipt = result.receipt;
    saveLastReceipt(receipt);
    return { receipt, status: reconcileOrderStatus(result.status) };
  } catch {
    return null;
  }
}
