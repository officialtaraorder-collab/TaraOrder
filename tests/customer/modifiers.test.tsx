import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ModifierSheet } from "@/components/customer/modifier-sheet";
import {
  calculateLineTotal,
  getRequiredMissingGroups,
} from "@/lib/cart";
import { formatPrice } from "@/lib/types";
import {
  sampleMenuItems,
  sampleModifierGroups,
  sampleModifierOptions,
} from "@/lib/sample-data";

describe("modifier pricing", () => {
  it("adds selected option deltas to the menu item base price", () => {
    expect(
      calculateLineTotal(
        14500,
        ["opt-iced", "opt-oat", "opt-extra-shot"],
        sampleModifierGroups,
        sampleModifierOptions,
      ),
    ).toBe(23500);
  });

  it("rejects invalid and unsafe integer-cent totals", () => {
    expect(() =>
      calculateLineTotal(-100, [], sampleModifierGroups, sampleModifierOptions),
    ).toThrow(RangeError);
    expect(() =>
      calculateLineTotal(145.5, [], sampleModifierGroups, sampleModifierOptions),
    ).toThrow(RangeError);
    expect(() =>
      calculateLineTotal(
        Number.MAX_SAFE_INTEGER + 1,
        [],
        sampleModifierGroups,
        sampleModifierOptions,
      ),
    ).toThrow(RangeError);

    expect(() =>
      calculateLineTotal(
        14500,
        ["opt-invalid"],
        sampleModifierGroups,
        [
          {
            id: "opt-invalid",
            name: "Invalid",
            priceDelta: 10.5,
          },
        ],
      ),
    ).toThrow(RangeError);

    expect(() =>
      calculateLineTotal(
        14500,
        ["opt-negative"],
        sampleModifierGroups,
        [
          {
            id: "opt-negative",
            name: "Negative",
            priceDelta: -1,
          },
        ],
      ),
    ).toThrow(RangeError);

    expect(() =>
      calculateLineTotal(
        14500,
        ["opt-unsafe"],
        sampleModifierGroups,
        [
          {
            id: "opt-unsafe",
            name: "Unsafe",
            priceDelta: Number.MAX_SAFE_INTEGER + 1,
          },
        ],
      ),
    ).toThrow(RangeError);

    expect(() =>
      calculateLineTotal(
        Number.MAX_SAFE_INTEGER,
        ["opt-extra"],
        sampleModifierGroups,
        [
          {
            id: "opt-extra",
            name: "Extra",
            priceDelta: 1,
          },
        ],
      ),
    ).toThrow(RangeError);

    expect(() => formatPrice(-100)).toThrow(RangeError);
    expect(() => formatPrice(10.5)).toThrow(RangeError);
    expect(() => formatPrice(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });

  it("identifies missing required group names", () => {
    expect(
      getRequiredMissingGroups(sampleMenuItems[0], ["opt-oat"]),
    ).toEqual(["Temperature"]);
  });
});

describe("modifier sheet", () => {
  it("blocks add until required selections are made and identifies the missing group", () => {
    const onAdd = vi.fn();
    render(
      <ModifierSheet
        open
        item={sampleMenuItems[0]}
        groups={sampleModifierGroups}
        options={sampleModifierOptions}
        onClose={() => undefined}
        onAdd={onAdd}
      />,
    );

    expect(screen.getByText("Choose Temperature")).toBeTruthy();
    const addButton = screen.getByRole("button", {
      name: /add · ₱145/i,
    });
    expect(addButton).toBeDisabled();
    fireEvent.click(addButton);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("updates live price and adds an exact selected modifier line", () => {
    const onAdd = vi.fn();
    render(
      <ModifierSheet
        open
        item={sampleMenuItems[0]}
        groups={sampleModifierGroups}
        options={sampleModifierOptions}
        onClose={() => undefined}
        onAdd={onAdd}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Iced" }));
    fireEvent.click(screen.getByRole("button", { name: "Oat milk" }));
    fireEvent.click(screen.getByRole("button", { name: "Extra shot" }));

    fireEvent.click(
      screen.getByRole("button", { name: "Add · ₱235" }),
    );
    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        menuItemId: "item-spanish-latte",
        unitPrice: 23500,
        selectedModifierIds: ["opt-iced", "opt-oat", "opt-extra-shot"],
      }),
    );
  });

  it("keeps add success visible before closing 650 ms after onAdd", () => {
    vi.useFakeTimers();
    const onAdd = vi.fn();
    const onClose = vi.fn();
    render(
      <ModifierSheet
        open
        item={sampleMenuItems[0]}
        groups={sampleModifierGroups}
        options={sampleModifierOptions}
        onClose={onClose}
        onAdd={onAdd}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Iced" }));
    fireEvent.click(screen.getByRole("button", { name: "Oat milk" }));
    fireEvent.click(screen.getByRole("button", { name: "Add · ₱190" }));

    expect(onAdd).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Added" })).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(649);
    });
    expect(onClose).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onClose).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("ignores repeated add taps while the success state is active", () => {
    vi.useFakeTimers();
    const onAdd = vi.fn();
    const onClose = vi.fn();
    render(
      <ModifierSheet
        open
        item={sampleMenuItems[0]}
        groups={sampleModifierGroups}
        options={sampleModifierOptions}
        onClose={onClose}
        onAdd={onAdd}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Iced" }));
    fireEvent.click(screen.getByRole("button", { name: "Oat milk" }));

    const addButton = screen.getByRole("button", { name: "Add · ₱190" });
    fireEvent.click(addButton);
    fireEvent.click(addButton);
    fireEvent.click(addButton);

    expect(onAdd).toHaveBeenCalledOnce();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });
});
