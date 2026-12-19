"use client";

import { motion } from "framer-motion";
import type { CartLine } from "@/lib/types";
import { formatPrice } from "@/lib/types";

export interface ThermalReceiptProps {
  orderNumber?: string;
  orderId?: string;
  table?: string;
  tableNumber?: string | number;
  nickname?: string;
  lines?: readonly CartLine[];
  items?: readonly CartLine[];
  cart?: readonly CartLine[];
  total?: number;
  grandTotal?: number;
  status?: "received" | "preparing" | "ready";
}

export function ThermalReceipt({
  orderNumber,
  orderId,
  table,
  tableNumber,
  nickname,
  lines,
  items,
  cart,
  total,
  grandTotal,
  status,
}: ThermalReceiptProps) {
  const resolvedLines = lines ?? items ?? cart ?? [];
  const resolvedTotal = total ?? grandTotal ?? 0;
  const resolvedTable = table ?? tableNumber;

  return (
    <motion.article
      aria-label="Thermal receipt"
      initial={{ y: -24, opacity: 0, scaleY: 0.96 }}
      animate={{ y: 0, opacity: 1, scaleY: 1 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      style={{
        width: "min(360px, calc(100vw - 32px))",
        margin: "0 auto",
        background: "#fffdf8",
        color: "#181713",
        border: "1px solid rgba(24,23,19,0.12)",
        borderTop: "10px solid #181713",
        padding: "22px 22px 18px",
        boxShadow: "0 18px 44px rgba(20,20,19,0.18)",
        fontFamily: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace',
      }}
    >
      <div style={{ textAlign: "center", borderBottom: "1px dashed #777", paddingBottom: 14 }}>
        <div style={{ fontWeight: 900, letterSpacing: "0.12em", fontSize: 13 }}>
          TARAORDER
        </div>
        <div style={{ fontSize: 11, marginTop: 5 }}>Order</div>
        <strong style={{ display: "block", fontSize: 26, marginTop: 2 }}>
          {orderNumber ?? orderId ?? "A-100"}
        </strong>
        {nickname ? <div style={{ marginTop: 8 }}>for {nickname}</div> : null}
        {resolvedTable ? <div>{resolvedTable}</div> : null}
      </div>

      <div style={{ display: "grid", gap: 8, padding: "14px 0", borderBottom: "1px dashed #777" }}>
        {resolvedLines.map((line) => (
          <div
            key={line.id}
            style={{ display: "grid", gridTemplateColumns: "auto 1fr auto", gap: 8 }}
          >
            <span>{line.quantity}×</span>
            <span>{line.name}</span>
            <span>{formatPrice(line.unitPrice * line.quantity)}</span>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          paddingTop: 12,
          fontWeight: 900,
          fontSize: 16,
        }}
      >
        <span>Total</span>
        <span>{formatPrice(resolvedTotal)}</span>
      </div>
      {status ? (
        <div style={{ marginTop: 12, textAlign: "center", fontSize: 11 }}>
          {status === "ready"
            ? "READY FOR PICKUP"
            : status === "preparing"
              ? "PREPARING"
              : "RECEIVED"}
        </div>
      ) : null}
    </motion.article>
  );
}

export default ThermalReceipt;
