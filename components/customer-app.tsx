"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CategoryTabs } from "@/components/customer/category-tabs";
import { MenuList } from "@/components/customer/menu-list";
import { ModifierSheet } from "@/components/customer/modifier-sheet";
import { CartPill } from "@/components/customer/cart-pill";
import { CartSheet } from "@/components/customer/cart-sheet";
import { CheckoutSheet } from "@/components/customer/checkout-sheet";
import { ThermalReceipt } from "@/components/customer/thermal-receipt";
import { LiveStatus } from "@/components/customer/live-status";
import {
  sampleCategories,
  sampleMenuItems,
  sampleModifierGroups,
  sampleModifierOptions,
} from "@/lib/sample-data";
import { addCartLine } from "@/lib/cart";
import { saveLastReceipt } from "@/lib/receipt-storage";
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
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [table] = useState(() => {
    if (typeof window === "undefined") return "Table";
    const tableParam = new URLSearchParams(window.location.search).get("table");
    return tableParam ? `Table ${tableParam}` : "Table";
  });
  const [signedTableToken] = useState<string | undefined>(() => {
    if (typeof window === "undefined") return undefined;
    const params = new URLSearchParams(window.location.search);
    return (
      params.get("token") ??
      params.get("tableToken") ??
      params.get("qr") ??
      undefined
    );
  });
  const [receipt, setReceipt] = useState<{
    request: {
      table: string;
      nickname: string;
      paymentMethod: "cash" | "pay-first";
      pin: string;
      deviceId: string;
      lines?: readonly CartLine[];
      total?: number;
    };
  } | null>(null);

  useEffect(() => {
    const openCheckout = () => {
      setCartOpen(false);
      setCheckoutOpen(true);
    };
    window.addEventListener("taraorder:checkout", openCheckout);
    return () =>
      window.removeEventListener("taraorder:checkout", openCheckout);
  }, []);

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
        onAdd={addModifiedLine}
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

      <CheckoutSheet
        open={checkoutOpen}
        lines={cart}
        table={table}
        signedTableToken={signedTableToken}
        pendingCount={pendingCount}
        onClose={() => setCheckoutOpen(false)}
        onPlaceOrder={(request) => {
          setPendingCount((count) => count + 1);
          setCheckoutOpen(false);
          setReceipt({ request });
          const lines = request.lines ?? cart;
          const total = request.total ?? cartTotal;
          saveLastReceipt({
            shopName: "TaraOrder",
            orderNumber: "A-104",
            dateTime: new Date().toISOString(),
            nickname: request.nickname,
            table: request.table,
            lines,
            total,
            vibe: "Good vibes",
          });
        }}
      />

      {receipt ? (
        <motion.div
          role="region"
          aria-label="Order confirmation"
          initial={{ y: "100%", opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", damping: 30, stiffness: 300 }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(20,20,19,0.38)",
            display: "flex",
            alignItems: "flex-start",
            justifyContent: "center",
            paddingTop: "10vh",
            overflowY: "auto",
          }}
        >
          <div style={{ width: "100%", paddingBottom: 32 }}>
            <ThermalReceipt
              orderNumber="A-104"
              table={receipt.request.table}
              nickname={receipt.request.nickname}
              lines={receipt.request.lines ?? cart}
              total={receipt.request.total ?? cartTotal}
              status="received"
            />
            <div
              style={{
                width: "min(360px, calc(100vw - 32px))",
                margin: "18px auto 0",
                padding: "16px",
                borderRadius: 16,
                background: "var(--background)",
                border: "1px solid var(--border)",
              }}
            >
              <LiveStatus
                status="received"
                shopName="TaraOrder"
                orderNumber="A-104"
                dateTime={new Date()}
                nickname={receipt.request.nickname}
                lines={receipt.request.lines ?? cart}
                vibe="Good vibes"
              />
            </div>
          </div>
        </motion.div>
      ) : null}
    </main>
  );
}
