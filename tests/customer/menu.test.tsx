import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import CustomerApp from "@/components/customer-app";
import { formatPrice, getVisibleMenuItems } from "@/lib/types";
import { sampleCategories, sampleMenuItems } from "@/lib/sample-data";
import { loadCafeCatalog } from "@/lib/supabase/menu";

vi.mock("@/lib/supabase/menu", () => ({
  loadCafeCatalog: vi.fn(),
}));

const mockedLoadCafeCatalog = vi.mocked(loadCafeCatalog);

beforeEach(() => {
  mockedLoadCafeCatalog.mockResolvedValue({
    status: "ready",
    source: "sample",
    catalog: {
      categories: sampleCategories,
      menuItems: sampleMenuItems,
      modifierGroups: [],
      modifierOptions: [],
      publicSettings: {},
    },
  });
});

describe("customer menu", () => {
  it("changes the rendered item list when categories switch", async () => {
    render(<CustomerApp />);

    expect(await screen.findByText("Espresso")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pastries" }));
    expect(await screen.findByText("Butter Croissant")).toBeTruthy();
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

  it("adds a no-modifier item directly", async () => {
    render(<CustomerApp />);

    await screen.findByText("Butter Croissant");
    fireEvent.click(screen.getByRole("button", { name: "Add Butter Croissant" }));
    expect(screen.getByText("1 item")).toBeTruthy();
  });

  it("shows a customize action for a modifier item", async () => {
    render(<CustomerApp />);

    expect(
      await screen.findByRole("button", { name: "Customize Spanish Latte" }),
    ).toBeTruthy();
  });

  it("shows an unavailable menu with retry instead of falling back silently", async () => {
    mockedLoadCafeCatalog.mockResolvedValue({
      status: "unavailable",
      source: "supabase",
      reason: "fetch_error",
      message: "Could not load the menu.",
    });

    render(<CustomerApp />);

    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toBe("Menu unavailable"),
    );
    expect(screen.queryByText("Espresso")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Retry menu" }));
    await waitFor(() => expect(mockedLoadCafeCatalog).toHaveBeenCalledTimes(2));
  });
});
