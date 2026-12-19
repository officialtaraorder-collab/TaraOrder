"use client";

import { motion } from "framer-motion";
import type { OrderStatus } from "@/lib/types";

interface LiveStatusProps {
  status?: OrderStatus;
  orderStatus?: OrderStatus;
  stage?: OrderStatus;
}

const stages: { value: OrderStatus; label: string }[] = [
  { value: "received", label: "Received" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready for Pickup" },
];

export function LiveStatus({ status, orderStatus, stage }: LiveStatusProps) {
  const current = status ?? orderStatus ?? stage ?? "received";
  const currentIndex =
    current === "ready"
      ? 2
      : current === "preparing"
        ? 1
        : current === "completed"
          ? 2
          : 0;

  return (
    <section aria-label="Live order status" style={{ width: "100%" }}>
      <ol
        style={{
          listStyle: "none",
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 8,
          margin: 0,
          padding: 0,
        }}
      >
        {stages.map((stage, index) => {
          const active = index === currentIndex;
          const complete = index < currentIndex;
          return (
            <li
              key={stage.value}
              aria-current={active ? "step" : undefined}
              style={{ minWidth: 0, textAlign: "center" }}
            >
              <motion.span
                animate={
                  active
                    ? { scale: [1, 1.25, 1], opacity: [1, 0.55, 1] }
                    : { scale: 1, opacity: 1 }
                }
                transition={
                  active
                    ? { duration: 1.4, repeat: Number.POSITIVE_INFINITY }
                    : { duration: 0.2 }
                }
                style={{
                  display: "block",
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  margin: "0 auto 9px",
                  background:
                    active || complete ? "#d97757" : "var(--border)",
                  boxShadow: active ? "0 0 0 5px rgba(217,119,87,0.12)" : "none",
                }}
              />
              <span
                style={{
                  display: "block",
                  color: active || complete ? "var(--text)" : "var(--muted)",
                  fontSize: 12,
                  fontWeight: active ? 800 : 600,
                  lineHeight: 1.25,
                }}
              >
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export default LiveStatus;
