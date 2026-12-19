import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import CustomerApp from "@/components/customer-app";
import { formatPrice, getVisibleMenuItems } from "@/lib/types";
import { sampleCategories, sampleMenuItems } from "@/lib/sample-data";

describe("customer menu", () => {
  it("changes the rendered item list when categories switch", () => {
    render(<CustomerApp />);

    expect(screen.getByText("Espresso")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pastries" }));
    expect(screen.getByText("Butter Croissant")).toBeTruthy();
    expect(screen.queryByText("Espresso")).toBeNull();
  });

  it("includes every required category and filters menus by category slug", () => {
    expect(sampleCategories.map((category) => category.name)).toEqual([
      "All",
      "Coffee",
      "Non-Coffee",
      "Pastries",
      "Meals",
      "Merch",
    ]);

    expect(
      getVisibleMenuItems(sampleCategories, sampleMenuItems, "non-coffee").map(
        (item) => item.name,
      ),
    ).toContain("Iced Matcha");
  });

  it("formats whole peso prices with the peso sign", () => {
    expect(formatPrice(14500)).toBe("₱145");
  });

  it("adds a no-modifier item directly", () => {
    render(<CustomerApp />);

    fireEvent.click(screen.getByRole("button", { name: "Add Butter Croissant" }));
    expect(screen.getByText("1 item")).toBeTruthy();
  });

  it("shows a customize action for a modifier item", () => {
    render(<CustomerApp />);

    expect(
      screen.getByRole("button", { name: "Customize Spanish Latte" }),
    ).toBeTruthy();
  });
});
