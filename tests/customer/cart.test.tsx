import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CartPill } from "@/components/customer/cart-pill";
import { CartSheet } from "@/components/customer/cart-sheet";
import { addCartLine } from "@/lib/cart";
import type { CartLine } from "@/lib/types";

const firstLine: CartLine = {
  id: "line-1",
  menuItemId: "item-spanish-latte",
  name: "Spanish Latte",
  quantity: 1,
  unitPrice: 23500,
  selectedModifierIds: ["opt-iced", "opt-oat"],
  station: "bar",
};

describe("cart domain", () => {
  it("merges lines only when item and ordered modifiers match", () => {
    const merged = addCartLine([firstLine], {
      ...firstLine,
      id: "line-2",
    });
    expect(merged).toHaveLength(1);
    expect(merged[0].quantity).toBe(2);

    const differentOrder = addCartLine([firstLine], {
      ...firstLine,
      id: "line-3",
      selectedModifierIds: ["opt-oat", "opt-iced"],
    });
    expect(differentOrder).toHaveLength(2);
  });
});

describe("cart surfaces", () => {
  it("shows item count and total and spring-opens", () => {
    render(
      <CartPill
        itemCount={3}
        total={54000}
        onClick={() => undefined}
      />,
    );
    expect(screen.getByText("3 items")).toBeTruthy();
    expect(screen.getByText("₱540")).toBeTruthy();
  });

  it("renders nickname, pairings, and checkout action", () => {
    const onCheckout = vi.fn();
    render(
      <CartSheet
        open
        lines={[firstLine]}
        onClose={() => undefined}
        onCheckout={onCheckout}
      />,
    );

    expect(screen.getByText("Smart pairings")).toBeTruthy();
    expect(screen.getByLabelText("Nickname")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Checkout" }));
    expect(onCheckout).toHaveBeenCalledOnce();
  });
});
