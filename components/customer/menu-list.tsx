"use client";

import { motion } from "framer-motion";
import type { MenuItem } from "@/lib/types";
import { MenuItemRow } from "./menu-item-row";

interface MenuListProps {
  categorySlug: string;
  items: readonly MenuItem[];
  onAdd: (item: MenuItem) => void;
  onCustomize: (item: MenuItem) => void;
}

export function MenuList({
  categorySlug,
  items,
  onAdd,
  onCustomize,
}: MenuListProps) {
  return (
    <motion.section
      key={categorySlug}
      initial={{ y: 6, opacity: 0.72 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.18, ease: "easeOut" }}
      aria-label="Menu items"
      style={{
        maxWidth: 720,
        margin: "0 auto",
        padding: "0 24px 96px",
      }}
    >
      {items.map((item) => (
        <MenuItemRow
          key={item.id}
          item={item}
          onAdd={onAdd}
          onCustomize={onCustomize}
        />
      ))}
    </motion.section>
  );
}
