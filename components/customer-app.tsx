"use client";

import { useState } from "react";
import { CategoryTabs } from "@/components/customer/category-tabs";
import { MenuList } from "@/components/customer/menu-list";
import { sampleCategories, sampleMenuItems } from "@/lib/sample-data";
import {
  getVisibleMenuItems,
  type MenuItem,
} from "@/lib/types";

export default function CustomerApp() {
  const [categorySlug, setCategorySlug] = useState("all");
  const [cartCount, setCartCount] = useState(0);

  const visibleItems = getVisibleMenuItems(
    sampleCategories,
    sampleMenuItems,
    categorySlug,
  );

  function addNoModifierItem(item: MenuItem) {
    if (item.modifiers.length > 0) return;
    setCartCount((count) => count + 1);
  }

  function customizeItem() {
    // Modifier sheet is intentionally handled by Task 3.
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "var(--background)",
        color: "var(--text)",
      }}
    >
      <header
        style={{
          borderBottom: "1px solid var(--border)",
          padding: "20px 24px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <h1 style={{ margin: 0, fontSize: 20, letterSpacing: "-0.02em" }}>TaraOrder</h1>
        <span aria-live="polite" style={{ color: "var(--muted)" }}>
          {cartCount} {cartCount === 1 ? "item" : "items"}
        </span>
      </header>

      <CategoryTabs
        categories={sampleCategories}
        activeSlug={categorySlug}
        onChange={setCategorySlug}
      />

      <MenuList
        categorySlug={categorySlug}
        items={visibleItems}
        onAdd={addNoModifierItem}
        onCustomize={customizeItem}
      />
    </main>
  );
}
