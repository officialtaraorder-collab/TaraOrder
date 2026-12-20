"use client";

import { use, useEffect, useState } from "react";
import { ThermalReceipt } from "@/components/customer/thermal-receipt";
import { LiveStatus } from "@/components/customer/live-status";
import {
  readLastReceipt,
  type LocalReceipt,
} from "@/lib/receipt-storage";
import { loadCustomerOrder } from "@/lib/supabase/orders";
import { subscribeToOrder } from "@/lib/supabase/realtime";
import type { OrderStatus } from "@/lib/types";

export default function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [receipt, setReceipt] = useState<LocalReceipt | null>(null);
  const [status, setStatus] = useState<OrderStatus>("received");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const demoMode = process.env.NEXT_PUBLIC_TARAORDER_DEMO === "true";
    void loadCustomerOrder(id).then((loaded) => {
      if (!active) return;
      if (loaded) {
        setReceipt(loaded);
        setError(null);
      } else if (demoMode) {
        const local = readLastReceipt(id);
        setReceipt(local);
      } else {
        setReceipt(null);
        setError("This order is not available. Check the link and try again.");
      }
      setLoading(false);
    });
    const unsubscribe = subscribeToOrder(id, (nextStatus) => {
      if (active) setStatus(nextStatus);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [id]);

  if (loading) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        <p role="status" aria-live="polite">Loading order…</p>
      </main>
    );
  }

  if (!receipt) {
    return (
      <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
        <p role="alert">{error ?? "This order is not available."}</p>
      </main>
    );
  }

  const receiptStatus =
    status === "preparing"
      ? "preparing"
      : status === "ready"
        ? "ready"
        : "received";

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--background)",
        color: "var(--text)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-start",
        padding: "8vh 16px 32px",
      }}
    >
      <ThermalReceipt
        orderNumber={receipt.orderNumber}
        table={receipt.table}
        nickname={receipt.nickname}
        lines={receipt.lines}
        total={receipt.total}
        status={receiptStatus}
      />
      <div
        style={{
          width: "min(360px, calc(100vw - 32px))",
          marginTop: 18,
          padding: "16px",
          borderRadius: 16,
          background: "var(--surface)",
          border: "1px solid var(--border)",
        }}
      >
        <LiveStatus
          status={status}
          shopName={receipt.shopName}
          orderNumber={receipt.orderNumber}
          dateTime={receipt.dateTime || undefined}
          nickname={receipt.nickname}
          lines={receipt.lines}
          vibe={receipt.vibe}
        />
      </div>
    </main>
  );
}
