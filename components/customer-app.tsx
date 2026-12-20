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
  loadCafeCatalog,
  type CafeCatalogLoadResult,
} from "@/lib/supabase/menu";
import { addCartLine, calculateLineTotal } from "@/lib/cart";
import { saveLastReceipt } from "@/lib/receipt-storage";
import { submitValidatedOrder } from "@/lib/supabase/orders";
import {
  type CafeCatalog,
  type Category,
  getVisibleMenuItems,
  type CartLine,
  type MenuItem,
} from "@/lib/types";
import type { CheckoutRequest } from "@/lib/order-validation";

export default function CustomerApp() {
  const demoMode =
    process.env.NEXT_PUBLIC_TARAORDER_DEMO === "true" &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !(
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ));
  const [categorySlug, setCategorySlug] = useState("all");
  const [catalogState, setCatalogState] = useState<
    | { status: "loading"; catalog: null; error: null }
    | { status: "ready"; catalog: CafeCatalog; error: null }
    | { status: "unavailable"; catalog: null; error: Exclude<CafeCatalogLoadResult, { status: "ready" }> }
  >({ status: "loading", catalog: null, error: null });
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
    request: CheckoutRequest;
    orderId: string;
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

  useEffect(() => {
    let active = true;
    void loadCafeCatalog().then((result) => {
      if (!active) return;
      if (result.status === "ready") {
        setCatalogState({ status: "ready", catalog: result.catalog, error: null });
      } else {
        setCatalogState({ status: "unavailable", catalog: null, error: result });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const catalog = catalogState.catalog;
  const categories: readonly Category[] = catalog
    ? catalog.categories.some((category) => category.slug === "all")
      ? catalog.categories
      : [
          { id: "cat-all", name: "All", slug: "all", sortOrder: -1, isActive: true },
          ...catalog.categories,
        ]
    : [];
  const visibleItems = getVisibleMenuItems(
    categories,
    catalog?.menuItems ?? [],
    categorySlug,
  ).filter((item) => item.isAvailable);

  function addNoModifierItem(item: MenuItem) {
    if (item.modifiers.length > 0) return;
    const unitPrice = calculateLineTotal(
      item.price,
      [],
      [],
      [],
    );
    setCart((current) =>
      addCartLine(current, {
        id: "",
        menuItemId: item.id,
        name: item.name,
        quantity: 1,
        unitPrice,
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

      {catalogState.status === "loading" ? (
        <div
          role="status"
          aria-live="polite"
          style={{ maxWidth: 720, margin: "24px auto", padding: "0 24px" }}
        >
          Loading menu…
        </div>
      ) : catalogState.status === "unavailable" ? (
        <div
          style={{ maxWidth: 720, margin: "24px auto", padding: "0 24px" }}
        >
          <p role="status" aria-live="polite" style={{ margin: "0 0 12px" }}>
            Menu unavailable
          </p>
          <button
            type="button"
            aria-label="Retry menu"
            onClick={() => {
              setCatalogState({ status: "loading", catalog: null, error: null });
              void loadCafeCatalog().then((result) => {
                if (result.status === "ready") {
                  setCatalogState({ status: "ready", catalog: result.catalog, error: null });
                } else {
                  setCatalogState({ status: "unavailable", catalog: null, error: result });
                }
              });
            }}
            style={{
              minHeight: 44,
              border: "1px solid var(--border)",
              borderRadius: 22,
              background: "var(--surface)",
              color: "var(--text)",
              padding: "10px 16px",
              cursor: "pointer",
            }}
          >
            Retry
          </button>
        </div>
      ) : (
        <>
          <CategoryTabs
            categories={categories}
            activeSlug={categorySlug}
            onChange={setCategorySlug}
          />

          <MenuList
            categorySlug={categorySlug}
            items={visibleItems}
            onAdd={addNoModifierItem}
            onCustomize={customizeItem}
          />
        </>
      )}

      <ModifierSheet
        key={selectedItem?.id ?? "closed"}
        open={selectedItem !== null}
        item={selectedItem}
        groups={catalog?.modifierGroups ?? []}
        options={catalog?.modifierOptions ?? []}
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
        turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
        demoMode={demoMode}
        onClose={() => setCheckoutOpen(false)}
        onPlaceOrder={async (request) => {
          let orderId = "A-104";
          if (!demoMode) {
            const result = await submitValidatedOrder(request);
            orderId = result.id;
          }

          setPendingCount((count) => count + 1);
          setCheckoutOpen(false);
          setReceipt({ request, orderId });
          const lines = cart;
          const total = request.total ?? cartTotal;
          saveLastReceipt({
            shopName: "TaraOrder",
            orderNumber: orderId,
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
              orderNumber={receipt.orderId}
              table={receipt.request.table}
              nickname={receipt.request.nickname}
              lines={cart}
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
                orderNumber={receipt.orderId}
                dateTime={new Date()}
                nickname={receipt.request.nickname}
                lines={cart}
                vibe="Good vibes"
              />
            </div>
          </div>
        </motion.div>
      ) : null}
    </main>
  );
}
