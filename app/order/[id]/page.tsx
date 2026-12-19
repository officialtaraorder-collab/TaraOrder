"use client";

import { use, useEffect, useState } from "react";
import { ThermalReceipt } from "@/components/customer/thermal-receipt";
import { LiveStatus } from "@/components/customer/live-status";
import {
  readLastReceipt,
  type LocalReceipt,
} from "@/lib/receipt-storage";

export default function OrderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [receipt, setReceipt] = useState<LocalReceipt | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setReceipt(readLastReceipt(id));
    });
    return () => {
      active = false;
    };
  }, [id]);

  const resolvedReceipt: LocalReceipt = receipt ?? {
    shopName: "TaraOrder",
    orderNumber: id,
    dateTime: "",
    nickname: "",
    lines: [],
    total: 0,
    vibe: "Good vibes",
  };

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
        orderNumber={resolvedReceipt.orderNumber}
        table={resolvedReceipt.table}
        nickname={resolvedReceipt.nickname}
        lines={resolvedReceipt.lines}
        total={resolvedReceipt.total}
        status="received"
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
          status="received"
          shopName={resolvedReceipt.shopName}
          orderNumber={resolvedReceipt.orderNumber}
          dateTime={resolvedReceipt.dateTime || undefined}
          nickname={resolvedReceipt.nickname}
          lines={resolvedReceipt.lines}
          vibe={resolvedReceipt.vibe}
        />
      </div>
    </main>
  );
}
