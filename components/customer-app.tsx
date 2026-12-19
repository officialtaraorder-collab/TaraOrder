"use client";

import { useMemo, useState } from "react";
import { CategoryTabs } from "@/components/customer/category-tabs";
import { MenuList } from "@/components/customer/menu-list";
import { ModifierSheet } from "@/components/customer/modifier-sheet";
import { CartPill } from "@/components/customer/cart-pill";
import { CartSheet } from "@/components/customer/cart-sheet";
import {
  sampleCategories,
  sampleMenuItems,
  sampleModifierGroups,
  sampleModifierOptions,
} from "@/lib/sample-data";
import { addCartLine } from "@/lib/cart";
import {
  getVisibleMenuItems,
  type CartLine,
  type MenuItem,
} from "@/lib/types";

export default function CustomerApp() {
  const [categorySlug, setCategorySlug] = useState("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);

  const visibleItems = getVisibleMenuItems(
    sampleCategories,
    sampleMenuItems,
    categorySlug,
  );

  function addNoModifierItem(item: MenuItem) {
    if (item.modifiers.length > 0) return;
    setCart((current) =>
      addCartLine(current, {
        id: "",
        menuItemId: item.id,
        name: item.name,
        quantity: 1,
        unitPrice: item.price,
        selectedModifierIds: [],
        station: item.station,
      }),
    );
  }

  function customizeItem(item: MenuItem) {
    setSelectedItem(item);
  }

  function addModifiedLine(line: CartLine) {
    setCart((current) => addCartLine(current, line));
  }

  function changeQuantity(lineId: string, quantity: number) {
    setCart((current) =>
      current.map((line) =>
        line.id === lineId ? { ...line, quantity: Math.max(1, quantity) } : line,
      ),
    );
  }

  function removeLine(lineId: string) {
    setCart((current) => current.filter((line) => line.id !== lineId));
  }

  const itemCount = useMemo(
    () => cart.reduce((count, line) => count + line.quantity, 0),
    [cart],
  );
  const cartTotal = useMemo(
    () => cart.reduce((total, line) => total + line.unitPrice * line.quantity, 0),
    [cart],
  );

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
          {itemCount} in cart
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

      <ModifierSheet
        key={selectedItem?.id ?? "closed"}
        open={selectedItem !== null}
        item={selectedItem}
        groups={sampleModifierGroups}
        options={sampleModifierOptions}
        onClose={() => setSelectedItem(null)}
        onAdd={(line) => {
          addModifiedLine(line);
          setSelectedItem(null);
        }}
      />

      <CartPill
        itemCount={itemCount}
        total={cartTotal}
        onClick={() => setCartOpen(true)}
      />

      <CartSheet
        open={cartOpen}
        lines={cart}
        onClose={() => setCartOpen(false)}
        onCheckout={() => {
          window.dispatchEvent(new CustomEvent("taraorder:checkout"));
        }}
        onQuantityChange={changeQuantity}
        onRemove={removeLine}
      />
    </main>
  );
}
