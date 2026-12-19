"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import type { CartLine } from "@/lib/types";
import { formatPrice } from "@/lib/types";

interface CartSheetProps {
  open?: boolean;
  isOpen?: boolean;
  lines?: readonly CartLine[];
  cart?: readonly CartLine[];
  onClose?: () => void;
  onDismiss?: () => void;
  onCheckout?: () => void;
  onQuantityChange?: (lineId: string, quantity: number) => void;
  onRemove?: (lineId: string) => void;
}

export function CartSheet({
  open,
  isOpen,
  lines,
  cart,
  onClose,
  onDismiss,
  onCheckout,
  onQuantityChange,
  onRemove,
}: CartSheetProps) {
  const [nickname, setNickname] = useState("");
  const resolvedLines = lines ?? cart ?? [];
  const visible = open ?? isOpen ?? false;
  const closeSheet = onClose ?? onDismiss ?? (() => undefined);
  if (!visible) return null;

  const total = resolvedLines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  return (
    <motion.div
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 60,
        background: "rgba(20,20,19,0.28)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSheet();
      }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label="Cart"
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) closeSheet();
        }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        style={{
          width: "min(720px, 100%)",
          maxHeight: "84vh",
          overflowY: "auto",
          borderRadius: "24px 24px 0 0",
          background: "var(--background)",
          border: "1px solid var(--border)",
          borderBottom: 0,
          padding: "12px 24px calc(24px + env(safe-area-inset-bottom))",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 44,
            height: 5,
            borderRadius: 3,
            background: "var(--border)",
            margin: "0 auto 12px",
          }}
        />
        <h2 style={{ margin: "4px 0 16px", fontSize: 22 }}>Your cart</h2>

        {resolvedLines.length === 0 ? (
          <p style={{ color: "var(--muted)" }}>Your cart is empty.</p>
        ) : (
          resolvedLines.map((line) => (
            <div
              key={line.id}
              style={{
                display: "grid",
                gridTemplateColumns: "1fr auto",
                gap: 12,
                borderBottom: "1px solid var(--border)",
                padding: "12px 0",
              }}
            >
              <div>
                <strong>{line.name}</strong>
                <div style={{ color: "var(--muted)", fontSize: 13, marginTop: 4 }}>
                  {line.quantity} × {formatPrice(line.unitPrice)}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <button
                  type="button"
                  aria-label={`Decrease ${line.name}`}
                  onClick={() =>
                    line.quantity <= 1
                      ? onRemove?.(line.id)
                      : onQuantityChange?.(line.id, line.quantity - 1)
                  }
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label={`Increase ${line.name}`}
                  onClick={() => onQuantityChange?.(line.id, line.quantity + 1)}
                >
                  +
                </button>
              </div>
            </div>
          ))
        )}

        <section style={{ marginTop: 18 }}>
          <h3 style={{ margin: "0 0 8px", fontSize: 16 }}>Smart pairings</h3>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: 14 }}>
            Customers often add a Butter Croissant or Cinnamon Roll.
          </p>
        </section>

        <label
          htmlFor="cart-nickname"
          style={{ display: "grid", gap: 6, marginTop: 18 }}
        >
          <span style={{ fontWeight: 700 }}>Nickname</span>
          <input
            id="cart-nickname"
            name="nickname"
            aria-label="Nickname"
            value={nickname}
            onChange={(event) => setNickname(event.target.value)}
            placeholder="What should we call you?"
            style={{
              height: 48,
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              padding: "0 12px",
            }}
          />
        </label>

        <button
          type="button"
          aria-label="Checkout"
          disabled={resolvedLines.length === 0}
          onClick={onCheckout}
          style={{
            width: "100%",
            height: 54,
            marginTop: 18,
            border: 0,
            borderRadius: 27,
            background: resolvedLines.length === 0 ? "var(--muted)" : "var(--accent)",
            color: "white",
            fontWeight: 800,
          }}
        >
          Checkout · {formatPrice(total)}
        </button>
      </motion.section>
    </motion.div>
  );
}

export default CartSheet;
