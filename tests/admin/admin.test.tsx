import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { AdminShell } from "@/components/admin/admin-shell";
import {
  isAdminRole,
  attachModifierGroupToItem,
  deleteCategory,
  deleteMenuItem,
  deleteModifierGroup,
  deleteModifierOption,
  setMenuItemAvailability,
  upsertCategory,
  validateCategorySortOrder,
  validateIntegerCents,
  validateGeofence,
  loadSalesSummary,
  summarizeSalesRows,
  validateDailyPin,
  upsertMenuItem,
  upsertModifierGroup,
  upsertModifierOption,
  detachModifierGroupFromItem,
} from "@/lib/supabase/admin";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { validateAdminSettings } from "@/lib/supabase/settings";

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createBrowserSupabaseClient);
const emptyCatalogForTest = {
  categories: [],
  menuItems: [],
  modifierGroups: [],
  modifierOptions: [],
  publicSettings: {},
};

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

  it("requires complete valid coordinates when geofencing is enabled", () => {
    expect(validateAdminSettings({
      geofenceEnabled: true,
      cafeLat: null,
      cafeLng: 120,
      geofenceRadiusMeters: 100,
    })).toMatch(/required/i);
    expect(validateAdminSettings({
      geofenceEnabled: true,
      cafeLat: 14,
      cafeLng: 181,
      geofenceRadiusMeters: 100,
    })).toMatch(/valid/i);
    expect(validateAdminSettings({
      geofenceEnabled: false,
      cafeLat: null,
      cafeLng: null,
      geofenceRadiusMeters: null,
    })).toBeNull();
    expect(validateAdminSettings({
      geofenceEnabled: false,
      cafeLat: 14,
      cafeLng: null,
      geofenceRadiusMeters: null,
    })).toMatch(/required/i);
    expect(validateAdminSettings({
      geofenceEnabled: "true",
      cafeLat: null,
      cafeLng: null,
      geofenceRadiusMeters: null,
    } as never)).toMatch(/boolean/i);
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

  it("rejects malformed or failed sales summaries instead of treating them as zero", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValueOnce({ data: [{ order_count: null, sales_cents: null }], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: "offline" } });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    await expect(loadSalesSummary("2026-12-20")).rejects.toThrow(/invalid sales summary/i);
    await expect(loadSalesSummary("2026-12-20")).rejects.toThrow(/invalid sales summary/i);
    await expect(loadSalesSummary("2026-12-20")).rejects.toThrow("offline");
  });

  it("uses protected RPCs for editing and deleting catalog records", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    await expect(upsertCategory({
      id: "category-1", name: "Coffee", slug: "coffee", sortOrder: 3, isActive: true,
    })).resolves.toBe(true);
    await expect(upsertMenuItem({
      id: "item-1", categoryId: "category-1", name: "Latte", description: "",
      priceCents: 500, station: "bar", isActive: true, sortOrder: 2,
    })).resolves.toBe(true);
    await expect(upsertModifierGroup({
      id: "group-1", name: "Milk", selectionType: "single", isRequired: false,
      sortOrder: 1, isActive: true,
    })).resolves.toBe(true);
    await expect(deleteCategory("category-1")).resolves.toBe(true);
    await expect(deleteMenuItem("item-1")).resolves.toBe(true);
    await expect(deleteModifierGroup("group-1")).resolves.toBe(true);

    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      "admin_upsert_category",
      "admin_upsert_menu_item",
      "admin_upsert_modifier_group",
      "admin_delete_category",
      "admin_delete_menu_item",
      "admin_delete_modifier_group",
    ]);
  });

  it("uses protected RPCs for modifier option and item-group association CRUD", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    await expect(upsertModifierOption({
      id: null, groupId: "group-1", name: "Oat milk", priceDeltaCents: 75,
      isAvailable: false, sortOrder: 4,
    })).resolves.toBe(true);
    await expect(deleteModifierOption("option-1")).resolves.toBe(true);
    await expect(attachModifierGroupToItem("item-1", "group-1", 2)).resolves.toBe(true);
    await expect(detachModifierGroupFromItem("item-1", "group-1")).resolves.toBe(true);

    expect(rpc.mock.calls.map(([name]) => name)).toEqual([
      "admin_upsert_modifier_option",
      "admin_delete_modifier_option",
      "admin_attach_modifier_group_to_item",
      "admin_detach_modifier_group_from_item",
    ]);
    expect(rpc).toHaveBeenNthCalledWith(1, "admin_upsert_modifier_option", {
      p_id: null,
      p_group_id: "group-1",
      p_name: "Oat milk",
      p_price_delta_cents: 75,
      p_is_available: false,
      p_sort_order: 4,
    });
    expect(rpc).toHaveBeenNthCalledWith(3, "admin_attach_modifier_group_to_item", {
      p_item_id: "item-1",
      p_group_id: "group-1",
      p_sort_order: 2,
    });
  });

  it("validates modifier option amounts, availability, and sort order before calling RPC", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    await expect(upsertModifierOption({
      id: null, groupId: "", name: "Oat milk", priceDeltaCents: 75,
      isAvailable: true, sortOrder: 0,
    })).resolves.toBe(false);
    await expect(upsertModifierOption({
      id: null, groupId: "group-1", name: "Oat milk", priceDeltaCents: -1,
      isAvailable: true, sortOrder: 0,
    })).resolves.toBe(false);
    await expect(upsertModifierOption({
      id: null, groupId: "group-1", name: "Oat milk", priceDeltaCents: 75,
      isAvailable: "yes" as never, sortOrder: 0,
    })).resolves.toBe(false);
    await expect(attachModifierGroupToItem(" ", "group-1", -1)).resolves.toBe(false);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("AdminShell", () => {
  it("shows denied state without trusting user_metadata", () => {
    render(<AdminShell claims={{ app_metadata: { role: "staff" }, user_metadata: { role: "admin" } }} />);
    expect(screen.getByText("Admin access required")).toBeInTheDocument();
  });

  it("shows loading, empty, and mutation error states", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: [{ order_count: 0, sales_cents: 0 }], error: null })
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
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: [{ order_count: 0, sales_cents: 0 }], error: null })
      .mockResolvedValue({ data: null, error: { message: "network unavailable" } });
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

  it("shows a retryable sales error instead of reporting failed sales as zero", async () => {
    const rpc = vi.fn()
      .mockResolvedValueOnce({ data: null, error: { message: "sales unavailable" } })
      .mockResolvedValueOnce({
        data: [{ order_count: 1, sales_cents: 1250 }],
        error: null,
      });
    mockedCreateClient.mockReturnValue({ rpc } as never);

    render(<AdminShell claims={{ app_metadata: { role: "admin" } }} initialCatalog={emptyCatalogForTest} />);

    expect(await screen.findByText(/sales unavailable/i)).toBeInTheDocument();
    expect(screen.queryByText("₱0.00")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry sales" }));
    expect(await screen.findByText("₱12.50")).toBeInTheDocument();
  });

  it("opens existing categories for edits and exposes a delete action", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);
    render(<AdminShell
      claims={{ app_metadata: { role: "admin" } }}
      initialCatalog={{
        ...emptyCatalogForTest,
        categories: [{ id: "category-1", name: "Coffee", slug: "coffee", sortOrder: 2, isActive: true }],
      }}
    />);

    fireEvent.click(screen.getByRole("button", { name: "Edit category Coffee" }));
    expect(screen.getByLabelText("Category name")).toHaveValue("Coffee");
    fireEvent.click(screen.getByRole("button", { name: "Save category" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_upsert_category", expect.objectContaining({
      p_id: "category-1",
    })));

    fireEvent.click(screen.getByRole("button", { name: "Delete category Coffee" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_delete_category", { p_id: "category-1" }));
  });

  it("supports editing and deleting menu items and modifier groups", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);
    render(<AdminShell
      claims={{ app_metadata: { role: "admin" } }}
      initialCatalog={{
        ...emptyCatalogForTest,
        categories: [{ id: "category-1", name: "Coffee", slug: "coffee", sortOrder: 0, isActive: true }],
        menuItems: [{
          id: "item-1", name: "Latte", description: "Milk coffee", price: 500,
          imageUrl: "/latte.png", categorySlug: "coffee", categoryId: "category-1",
          station: "bar", isAvailable: true, sortOrder: 1, modifiers: [],
        }],
        modifierGroups: [{
          id: "group-1", name: "Milk", selectionType: "single", isRequired: false,
          sortOrder: 0, options: [],
        }],
      }}
    />);

    fireEvent.click(screen.getByRole("button", { name: "Edit menu item Latte" }));
    expect(screen.getByLabelText("Item name")).toHaveValue("Latte");
    fireEvent.click(screen.getByRole("button", { name: "Save menu item" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_upsert_menu_item", expect.objectContaining({
      p_id: "item-1",
      p_price_cents: 500,
    })));
    fireEvent.click(screen.getByRole("button", { name: "Delete menu item Latte" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_delete_menu_item", { p_id: "item-1" }));

    fireEvent.click(screen.getByRole("button", { name: "Edit modifier group Milk" }));
    expect(screen.getByLabelText("Modifier name")).toHaveValue("Milk");
    fireEvent.click(screen.getByRole("button", { name: "Save modifier group" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_upsert_modifier_group", expect.objectContaining({
      p_id: "group-1",
    })));
    fireEvent.click(screen.getByRole("button", { name: "Delete modifier group Milk" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_delete_modifier_group", { p_id: "group-1" }));
  });

  it("creates, edits, and deletes modifier options with price and availability fields", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);
    render(<AdminShell
      claims={{ app_metadata: { role: "admin" } }}
      initialCatalog={{
        ...emptyCatalogForTest,
        modifierGroups: [{
          id: "group-1", name: "Milk", selectionType: "single", isRequired: false,
          sortOrder: 0, options: [{ id: "option-1", name: "Oat", priceDelta: 75, isAvailable: true }],
        }],
        modifierOptions: [{ id: "option-1", name: "Oat", priceDelta: 75, isAvailable: true }],
      }}
    />);

    fireEvent.click(screen.getByRole("button", { name: "Add option to Milk" }));
    fireEvent.change(screen.getByLabelText("Modifier option name"), { target: { value: "Soy" } });
    fireEvent.change(screen.getByLabelText("Modifier option price cents"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Modifier option sort order"), { target: { value: "2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save modifier option" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_upsert_modifier_option", expect.objectContaining({
      p_group_id: "group-1",
      p_price_delta_cents: 50,
      p_is_available: true,
      p_sort_order: 2,
    })));

    fireEvent.click(screen.getByRole("button", { name: "Edit modifier option Oat" }));
    fireEvent.change(screen.getByLabelText("Modifier option price cents"), { target: { value: "90" } });
    fireEvent.click(screen.getByRole("button", { name: "Save modifier option" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_upsert_modifier_option", expect.objectContaining({
      p_id: "option-1",
      p_price_delta_cents: 90,
    })));
    fireEvent.click(screen.getByRole("button", { name: "Delete modifier option Oat" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_delete_modifier_option", { p_id: "option-1" }));
  });

  it("attaches and detaches modifier groups from menu items", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    mockedCreateClient.mockReturnValue({ rpc } as never);
    render(<AdminShell
      claims={{ app_metadata: { role: "admin" } }}
      initialCatalog={{
        ...emptyCatalogForTest,
        menuItems: [{
          id: "item-1", name: "Latte", description: "", price: 500,
          imageUrl: "/icon.svg", categorySlug: "coffee", categoryId: "category-1",
          station: "bar", isAvailable: true, sortOrder: 0, modifiers: [],
        }],
        modifierGroups: [{
          id: "group-1", name: "Milk", selectionType: "single", isRequired: false,
          sortOrder: 0, options: [],
        }],
      }}
    />);

    fireEvent.change(screen.getByLabelText("Modifier group for Latte"), { target: { value: "group-1" } });
    fireEvent.change(screen.getByLabelText("Modifier group sort order for Latte"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Attach modifier group to Latte" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_attach_modifier_group_to_item", {
      p_item_id: "item-1",
      p_group_id: "group-1",
      p_sort_order: 3,
    }));

    fireEvent.click(screen.getByRole("button", { name: "Detach Milk from Latte" }));
    await waitFor(() => expect(rpc).toHaveBeenCalledWith("admin_detach_modifier_group_from_item", {
      p_item_id: "item-1",
      p_group_id: "group-1",
    }));
  });
});
