"use client";

import type { KdsNextStatus, KdsOrder } from "@/lib/supabase/kds";
import { formatPrice } from "@/lib/types";

const statusLabel = {
  pending: "Waiting",
  approved: "Approved",
  preparing: "Preparing",
  ready: "Ready",
  completed: "Done",
  cancelled: "Cancelled",
  received: "Received",
} as const;

export function OrderCard({
  order,
  onTransition,
  transitioning,
}: {
  order: KdsOrder;
  onTransition: (orderId: string, nextStatus: KdsNextStatus) => void;
  transitioning: boolean;
}) {
  const action: { label: string; status: KdsNextStatus } | null =
    order.status === "pending"
      ? { label: "Approve", status: "approve" }
      : order.status === "approved"
        ? { label: "Start prep", status: "preparing" }
        : order.status === "preparing"
          ? { label: "Mark ready", status: "ready" }
          : order.status === "ready"
            ? { label: "Complete", status: "done" }
            : null;

  return (
    <article className="border-t-2 border-[#1b1b18] bg-[#f4f2ed] px-4 py-5 shadow-[0_10px_30px_rgba(36,32,24,0.07)] sm:px-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#766f64]">
            {order.tableName}
          </p>
          <h2 className="mt-1 text-xl font-semibold">{order.nickname || "Guest"}</h2>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#766f64]">
            {statusLabel[order.status]}
          </p>
          <p className="mt-1 font-mono text-sm">{formatPrice(order.totalCents)}</p>
        </div>
      </div>

      <ul className="mt-5 divide-y divide-[#d9d5cc] border-y border-[#d9d5cc]">
        {order.items.map((item) => (
          <li key={item.id} className="grid grid-cols-[2rem_1fr_auto] gap-3 py-3">
            <span className="font-mono text-sm font-bold">{item.quantity}×</span>
            <div>
              <p className="font-medium">{item.name}</p>
              {item.selectedModifiers.length > 0 && (
                <p className="mt-1 text-sm text-[#766f64]">
                  {item.selectedModifiers.join(", ")}
                </p>
              )}
            </div>
            <span className="text-xs font-bold uppercase tracking-[0.12em] text-[#766f64]">
              {item.station}
            </span>
          </li>
        ))}
      </ul>

      {action && (
        <button
          type="button"
          disabled={transitioning}
          onClick={() => onTransition(order.id, action.status)}
          className="mt-5 min-h-12 w-full border border-[#1b1b18] bg-[#1b1b18] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#3e2723] disabled:cursor-wait disabled:opacity-60"
        >
          {transitioning ? "Updating…" : action.label}
        </button>
      )}
    </article>
  );
}
