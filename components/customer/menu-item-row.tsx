"use client";

import { motion } from "framer-motion";
import Image from "next/image";
import type { MenuItem } from "@/lib/types";
import { formatPrice } from "@/lib/types";

interface MenuItemRowProps {
  item: MenuItem;
  onAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
}

export function MenuItemRow({ item, onAdd, onCustomize }: MenuItemRowProps) {
  const hasModifiers = item.modifiers.length > 0;

  return (
    <motion.article
      layout
      style={{
        display: "grid",
        gridTemplateColumns: "56px minmax(0, 1fr) auto",
        alignItems: "center",
        gap: 12,
        borderBottom: "1px solid var(--border)",
        minHeight: 84,
      }}
    >
      <Image
        src={item.imageUrl}
        alt=""
        width={56}
        height={56}
        style={{
          width: 56,
          height: 56,
          objectFit: "cover",
          borderRadius: 8,
          border: "1px solid var(--border)",
          background: "var(--surface)",
        }}
      />

      <div style={{ minWidth: 0 }}>
        <h2
          style={{
            margin: 0,
            fontSize: 16,
            lineHeight: 1.2,
            letterSpacing: "-0.01em",
          }}
        >
          {item.name}
        </h2>
        <p
          title={item.description}
          style={{
            margin: "5px 0 0",
            overflow: "hidden",
            color: "var(--muted)",
            fontSize: 13,
            lineHeight: 1.3,
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {item.description}
        </p>
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <span
          style={{
            color: "var(--text)",
            fontFamily: "var(--font-price)",
            fontSize: 13,
            whiteSpace: "nowrap",
          }}
        >
          {formatPrice(item.price)}
        </span>
        {hasModifiers ? (
          <button
            type="button"
            aria-label={`Customize ${item.name}`}
            onClick={() => onCustomize(item)}
            style={{
              minWidth: 56,
              height: 40,
              border: "1px solid var(--border)",
              borderRadius: 20,
              background: "var(--surface)",
              color: "var(--text)",
              cursor: "pointer",
            }}
          >
            Add
          </button>
        ) : (
          <motion.button
            type="button"
            aria-label={`Add ${item.name}`}
            onClick={() => onAdd(item)}
            whileTap={{ scale: 0.92 }}
            style={{
              width: 40,
              height: 40,
              border: 0,
              borderRadius: "50%",
              background: "var(--accent)",
              color: "white",
              cursor: "pointer",
              fontSize: 22,
              lineHeight: 1,
            }}
          >
            +
          </motion.button>
        )}
      </div>
    </motion.article>
  );
}
