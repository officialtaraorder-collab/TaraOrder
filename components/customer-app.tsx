"use client";

import { useState } from "react";
import { motion } from "framer-motion";

const categories = ["All", "Coffee", "Pastries", "Meals", "Merch"] as const;

const menuItems = [
  { name: "Espresso", category: "Coffee", price: "₱90", modifierFree: false },
  { name: "Butter Croissant", category: "Pastries", price: "₱140", modifierFree: true },
  { name: "Tara Rice Bowl", category: "Meals", price: "₱260", modifierFree: false },
  { name: "Tara Tote", category: "Merch", price: "₱450", modifierFree: true },
] as const;

export default function CustomerApp() {
  const [category, setCategory] = useState<(typeof categories)[number]>("All");
  const [cartCount, setCartCount] = useState(0);

  const visibleItems =
    category === "All"
      ? menuItems
      : menuItems.filter((item) => item.category === category);

  function addNoModifierItem() {
    setCartCount((count) => count + 1);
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

      <nav
        aria-label="Menu categories"
        style={{
          display: "flex",
          gap: 8,
          overflowX: "auto",
          padding: "16px 24px",
        }}
      >
        {categories.map((name) => (
          <button
            key={name}
            type="button"
            onClick={() => setCategory(name)}
            style={{
              border: "0",
              borderBottom:
                category === name ? "2px solid var(--accent)" : "2px solid transparent",
              background: "transparent",
              color: category === name ? "var(--accent)" : "var(--muted)",
              cursor: "pointer",
              padding: "8px 10px",
            }}
          >
            {name}
          </button>
        ))}
      </nav>

      <section style={{ padding: "8px 24px 32px", maxWidth: 720, margin: "0 auto" }}>
        {visibleItems.map((item) => (
          <motion.article
            layout
            key={item.name}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              borderBottom: "1px solid var(--border)",
              padding: "18px 0",
            }}
          >
            <div>
              <h2 style={{ margin: 0, fontSize: 17 }}>{item.name}</h2>
              <p
                style={{
                  margin: "5px 0 0",
                  color: "var(--muted)",
                  fontFamily: "var(--font-price)",
                }}
              >
                {item.price}
              </p>
            </div>
            {item.modifierFree ? (
              <button
                type="button"
                aria-label={`Add ${item.name}`}
                onClick={addNoModifierItem}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: "50%",
                  border: "0",
                  background: "var(--accent)",
                  color: "white",
                  cursor: "pointer",
                }}
              >
                +
              </button>
            ) : (
              <button
                type="button"
                aria-label={`Customize ${item.name}`}
                style={{
                  minHeight: 40,
                  borderRadius: 20,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  padding: "0 14px",
                }}
              >
                Add
              </button>
            )}
          </motion.article>
        ))}
      </section>
    </main>
  );
}
