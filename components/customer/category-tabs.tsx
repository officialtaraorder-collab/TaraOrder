"use client";

import { motion } from "framer-motion";
import type { Category } from "@/lib/types";

interface CategoryTabsProps {
  categories: readonly Category[];
  activeSlug: string;
  onChange: (slug: string) => void;
}

export function CategoryTabs({
  categories,
  activeSlug,
  onChange,
}: CategoryTabsProps) {
  return (
    <nav
      aria-label="Menu categories"
      style={{
        display: "flex",
        gap: 4,
        overflowX: "auto",
        borderBottom: "1px solid var(--border)",
        padding: "0 24px",
      }}
    >
      {categories.map((category) => {
        const isActive = category.slug === activeSlug;
        return (
          <button
            key={category.id}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => onChange(category.slug)}
            style={{
              position: "relative",
              border: 0,
              background: "transparent",
              color: isActive ? "var(--accent)" : "var(--muted)",
              cursor: "pointer",
              flex: "0 0 auto",
              minHeight: 44,
              padding: "10px",
            }}
          >
            {category.name}
            {isActive ? (
              <motion.span
                layoutId="category-underline"
                transition={{ duration: 0.18, ease: "easeOut" }}
                style={{
                  position: "absolute",
                  right: 8,
                  bottom: -1,
                  left: 8,
                  height: 2,
                  background: "var(--accent)",
                }}
              />
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}
