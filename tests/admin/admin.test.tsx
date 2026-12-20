import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminShell } from "@/components/admin/admin-shell";
import {
  isAdminRole,
  setMenuItemAvailability,
  upsertCategory,
  validateCategorySortOrder,
  validateIntegerCents,
  validateGeofence,
  loadSalesSummary,
  summarizeSalesRows,
  validateDailyPin,
} from "@/lib/supabase/admin";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createBrowserSupabaseClient);

describe("protected admin contracts", () => {
  it("requires app_metadata.role admin and ignores user_metadata", () => {
    expect(isAdminRole({ app_metadata: { role: "admin" }, user_metadata: { role: "admin" } })).toBe(true);
    expect(isAdminRole({ app_metadata: { role: "staff" }, user_metadata: { role: "admin" } })).toBe(false);
    expect(isAdminRole({ user_metadata: { role: "admin" } })).toBe(false);
  });

  it("accepts only four daily PIN digits", () => {
    expect(validateDailyPin("1234")).toBe(true);
    expect(validateDailyPin("0000")).toBe(true);
    expect(validateDailyPin("123")).toBe(false);
    expect(validateDailyPin("12a4")).toBe(false);
    expect(validateDailyPin(" 1234")).toBe(false);
  });

  it("validates sort order and integer cents", () => {
    expect(validateCategorySortOrder(0)).toBe(true);
    expect(validateCategorySortOrder(42)).toBe(true);
    expect(validateCategorySortOrder(-1)).toBe(false);
    expect(validateCategorySortOrder(1.5)).toBe(false);
    expect(validateIntegerCents(0)).toBe(true);
    expect(validateIntegerCents(1250)).toBe(true);
    expect(validateIntegerCents(-1)).toBe(false);
    expect(validateIntegerCents(12.5)).toBe(false);
  });

  it("validates geofence coordinates and positive integer radius", () => {
    expect(validateGeofence(14.5995, 120.9842, 150)).toBe(true);
    expect(validateGeofence(91, 120, 150)).toBe(false);
    expect(validateGeofence(14, -181, 150)).toBe(false);
    expect(validateGeofence(14, 120, 0)).toBe(false);
    expect(validateGeofence(14, 120, 12.5)).toBe(false);
  });

  it("sums completed and approved sales only", () => {
    expect(summarizeSalesRows([
      { status: "completed", total_cents: 1250 },
      { status: "approved", total_cents: 3400 },
      { status: "cancelled", total_cents: 9900 },
      { status: "preparing", total_cents: 2000 },
    ])).toEqual({ orderCount: 2, salesCents: 4650 });
  });

  it("uses protected category and availability RPCs instead of table mutations", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const from = vi.fn(() => {
      throw new Error("direct table mutation is forbidden");
    });
    mockedCreateClient.mockReturnValue({ rpc, from } as never);

    await expect(upsertCategory({
      id: null,
      name: "Coffee",
      slug: "coffee",
      sortOrder: 2,
      isActive: true,
    })).resolves.toBe(true);
    await expect(setMenuItemAvailability("item-1", false)).resolves.toBe(true);

    expect(rpc).toHaveBeenNthCalledWith(1, "admin_upsert_category", {
      p_id: null,
      p_name: "Coffee",
      p_slug: "coffee",
      p_sort_order: 2,
      p_is_active: true,
    });
    expect(rpc).toHaveBeenNthCalledWith(2, "admin_set_menu_item_availability", {
      p_item_id: "item-1",
      p_is_available: false,
    });
    expect(from).not.toHaveBeenCalled();
  });

  it("loads sales through the protected summary RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: [{ status: "completed", total_cents: 1250 }, { status: "approved", total_cents: 3400 }],
      error: null,
    });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    await expect(loadSalesSummary("2026-12-20")).resolves.toEqual({
      orderCount: 2,
      salesCents: 4650,
    });
    expect(rpc).toHaveBeenCalledWith("admin_sales_summary", {
      p_day: "2026-12-20",
    });
  });
});

describe("AdminShell", () => {
  it("shows denied state without trusting user_metadata", () => {
    render(<AdminShell claims={{ app_metadata: { role: "staff" }, user_metadata: { role: "admin" } }} />);
    expect(screen.getByText("Admin access required")).toBeInTheDocument();
  });

  it("shows loading, empty, and mutation error states", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "save failed" } });
    mockedCreateClient.mockReturnValue({ rpc, from: vi.fn(() => ({ select: vi.fn().mockResolvedValue({ data: [], error: null }) })) } as never);

    render(<AdminShell claims={{ app_metadata: { role: "admin" } }} initialLoading />);

    expect(screen.getByText("Loading administration…")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Loading administration…")).not.toBeInTheDocument());
    expect(screen.getByText("No categories yet")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Add category" }));
    fireEvent.change(screen.getByLabelText("Category name"), { target: { value: "Coffee" } });
    fireEvent.change(screen.getByLabelText("Category slug"), { target: { value: "coffee" } });
    fireEvent.change(screen.getByLabelText("Category sort order"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("save failed");
  });

  it("preserves availability UI state when an availability mutation fails", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { message: "network unavailable" } });
    const select = vi.fn().mockResolvedValue({
      data: [{
        id: "item-1",
        name: "Latte",
        description: "",
        category_id: "cat-1",
        price_cents: 1250,
        station: "bar",
        is_active: true,
        sort_order: 1,
        image_url: null,
      }],
      error: null,
    });
    mockedCreateClient.mockReturnValue({
      rpc,
      from: vi.fn(() => ({ select })),
    } as never);

    render(<AdminShell
      claims={{ app_metadata: { role: "admin" } }}
      initialCatalog={{
        categories: [{ id: "cat-1", name: "Coffee", slug: "coffee", sortOrder: 0, isActive: true }],
        menuItems: [{
          id: "item-1",
          name: "Latte",
          description: "",
          price: 1250,
          imageUrl: "/icon.svg",
          categoryId: "cat-1",
          categorySlug: "coffee",
          station: "bar",
          isAvailable: true,
          sortOrder: 1,
          modifiers: [],
        }],
        modifierGroups: [],
        modifierOptions: [],
        publicSettings: {},
      }}
    />);

    fireEvent.click(screen.getByRole("button", { name: "Mark Latte sold out" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("network unavailable"));
    expect(screen.getByRole("button", { name: "Mark Latte sold out" })).toBeInTheDocument();
  });
});
