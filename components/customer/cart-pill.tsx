"use client";

import { motion } from "framer-motion";
import { formatPrice } from "@/lib/types";

interface CartPillProps {
  itemCount?: number;
  count?: number;
  total: number;
  onClick?: () => void;
  onOpen?: () => void;
}

export function CartPill({
  itemCount,
  count,
  total,
  onClick,
  onOpen,
}: CartPillProps) {
  const resolvedCount = itemCount ?? count ?? 0;
  const handleClick = onClick ?? onOpen ?? (() => undefined);
  if (resolvedCount <= 0) return null;

  return (
    <motion.button
      type="button"
      aria-label={`View cart, ${resolvedCount} ${resolvedCount === 1 ? "item" : "items"}, ${formatPrice(total)}`}
      onClick={handleClick}
      initial={{ y: 80, scale: 0.96 }}
      animate={{ y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 24 }}
      style={{
        position: "fixed",
        zIndex: 40,
        right: 16,
        bottom: "calc(16px + env(safe-area-inset-bottom))",
        left: 16,
        maxWidth: 688,
        height: 56,
        margin: "0 auto",
        border: 0,
        borderRadius: 28,
        background: "var(--accent)",
        color: "white",
        boxShadow: "0 12px 32px rgba(62,39,35,0.24)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "0 20px",
        cursor: "pointer",
        fontWeight: 800,
      }}
    >
      <motion.span
        key={resolvedCount}
        initial={{ y: 14, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
      >
        {resolvedCount} {resolvedCount === 1 ? "item" : "items"}
      </motion.span>
      <span>{formatPrice(total)}</span>
    </motion.button>
  );
}

export default CartPill;
