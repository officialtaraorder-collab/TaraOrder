"use client";

import { useEffect, useState } from "react";
import type { CafeCatalog } from "@/lib/types";
import {
  isAdminRole,
  attachModifierGroupToItem,
  deleteCategory,
  deleteMenuItem,
  deleteModifierGroup,
  deleteModifierOption,
  detachModifierGroupFromItem,
  loadAdminCatalog,
  loadSalesSummary,
  setMenuItemAvailability,
  upsertCategory,
  upsertMenuItem,
  upsertModifierGroup,
  upsertModifierOption,
  validateCategorySortOrder,
  validateIntegerCents,
  type SalesSummary,
} from "@/lib/supabase/admin";
import { saveAdminSettings, validateAdminSettings } from "@/lib/supabase/settings";

type AdminShellProps = {
  claims: Record<string, unknown>;
  initialCatalog?: CafeCatalog;
  initialLoading?: boolean;
};

const emptyCatalog: CafeCatalog = {
  categories: [],
  menuItems: [],
  modifierGroups: [],
  modifierOptions: [],
  publicSettings: {},
};

export function AdminShell({
  claims,
  initialCatalog,
  initialLoading = false,
}: AdminShellProps) {
  if (!isAdminRole(claims)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-5">
        <section className="w-full border-t-2 border-[#1b1b18] py-8">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Access denied</p>
          <h1 className="mt-3 text-3xl font-semibold">Admin access required</h1>
          <p className="mt-3 text-sm text-[#766f64]">
            Sign in with an account assigned the admin role.
          </p>
        </section>
      </main>
    );
  }

  return <AdminDashboard initialCatalog={initialCatalog} initialLoading={initialLoading} />;
}

function AdminDashboard({
  initialCatalog,
  initialLoading,
}: {
  initialCatalog?: CafeCatalog;
  initialLoading: boolean;
}) {
  const [catalog, setCatalog] = useState<CafeCatalog>(initialCatalog ?? emptyCatalog);
  const [loading, setLoading] = useState(initialLoading || !initialCatalog);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [categoryEditingId, setCategoryEditingId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categorySort, setCategorySort] = useState("0");
  const [itemOpen, setItemOpen] = useState(false);
  const [itemEditingId, setItemEditingId] = useState<string | null>(null);
  const [itemName, setItemName] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemStation, setItemStation] = useState<"bar" | "kitchen" | "both">("kitchen");
  const [itemSort, setItemSort] = useState("0");
  const [itemIsActive, setItemIsActive] = useState(true);
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupEditingId, setGroupEditingId] = useState<string | null>(null);
  const [groupName, setGroupName] = useState("");
  const [groupSort, setGroupSort] = useState("0");
  const [groupSelectionType, setGroupSelectionType] = useState<"single" | "multiple">("multiple");
  const [groupIsRequired, setGroupIsRequired] = useState(false);
  const [groupIsActive, setGroupIsActive] = useState(true);
  const [optionOpen, setOptionOpen] = useState(false);
  const [optionEditingId, setOptionEditingId] = useState<string | null>(null);
  const [optionGroupId, setOptionGroupId] = useState("");
  const [optionName, setOptionName] = useState("");
  const [optionPrice, setOptionPrice] = useState("0");
  const [optionSort, setOptionSort] = useState("0");
  const [optionIsAvailable, setOptionIsAvailable] = useState(true);
  const [selectedGroupByItem, setSelectedGroupByItem] = useState<Record<string, string>>({});
  const [attachmentSortByItem, setAttachmentSortByItem] = useState<Record<string, string>>({});
  const [sales, setSales] = useState<SalesSummary | null>(null);
  const [salesError, setSalesError] = useState<string | null>(null);
  const [salesRetry, setSalesRetry] = useState(0);
  const [cafeName, setCafeName] = useState("");
  const [accent, setAccent] = useState("#3e2723");
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);
  const [cafeLat, setCafeLat] = useState("");
  const [cafeLng, setCafeLng] = useState("");
  const [geofenceRadius, setGeofenceRadius] = useState("");
  const [dailyPin, setDailyPin] = useState("");

  useEffect(() => {
    let active = true;
    if (initialCatalog && !initialLoading) return () => {
      active = false;
    };
    async function load() {
      try {
        const next = await loadAdminCatalog();
        if (!active) return;
        setCatalog(next);
        setLoadError(null);
        setCafeName(typeof next.publicSettings.cafe_name === "string" ? next.publicSettings.cafe_name : "");
        const theme = next.publicSettings.theme;
        if (theme && typeof theme === "object" && typeof (theme as { accent?: unknown }).accent === "string") {
          setAccent((theme as { accent: string }).accent);
        }
        setGeofenceEnabled(next.publicSettings.geofence_enabled === true);
        setCafeLat(typeof next.publicSettings.cafe_lat === "number" ? String(next.publicSettings.cafe_lat) : "");
        setCafeLng(typeof next.publicSettings.cafe_lng === "number" ? String(next.publicSettings.cafe_lng) : "");
        setGeofenceRadius(typeof next.publicSettings.geofence_radius_meters === "number"
          ? String(next.publicSettings.geofence_radius_meters)
          : "");
      } catch (error) {
        if (active) setLoadError(error instanceof Error ? error.message : "Could not load administration.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [retry, initialCatalog, initialLoading]);

  useEffect(() => {
    let active = true;
    async function loadSales() {
      try {
        const summary = await loadSalesSummary(new Date().toISOString().slice(0, 10));
        if (!active) return;
        setSales(summary);
        setSalesError(null);
      } catch (error) {
        if (!active) return;
        setSales(null);
        setSalesError(error instanceof Error ? error.message : "Could not load sales summary.");
      }
    }
    void loadSales();
    return () => {
      active = false;
    };
  }, [salesRetry]);

  async function handleCategorySave() {
    const sortOrder = Number(categorySort);
    if (!categoryName.trim() || !categorySlug.trim()) {
      setMutationError("Enter a category name and slug.");
      return;
    }
    if (!validateCategorySortOrder(sortOrder)) {
      setMutationError("Category sort order must be a non-negative integer.");
      return;
    }
    setSaving(true);
    setMutationError(null);
    const ok = await upsertCategory({
      id: categoryEditingId,
      name: categoryName,
      slug: categorySlug,
      sortOrder,
      isActive: true,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("save failed");
      return;
    }
    setCategoryOpen(false);
    setCategoryEditingId(null);
    setCategoryName("");
    setCategorySlug("");
    setCategorySort("0");
    setCatalog((current) => ({
      ...current,
      categories: categoryEditingId
        ? current.categories.map((category) => category.id === categoryEditingId
          ? { ...category, name: categoryName.trim(), slug: categorySlug.trim().toLowerCase(), sortOrder }
          : category)
        : current.categories,
    }));
    setRetry((value) => value + 1);
  }

  function editCategory(category: CafeCatalog["categories"][number]) {
    setCategoryEditingId(category.id);
    setCategoryName(category.name);
    setCategorySlug(category.slug);
    setCategorySort(String(category.sortOrder));
    setCategoryOpen(true);
  }

  async function handleCategoryDelete(id: string) {
    setSaving(true);
    setMutationError(null);
    const ok = await deleteCategory(id);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not delete the category. Remove its menu items first.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      categories: current.categories.filter((category) => category.id !== id),
    }));
    setRetry((value) => value + 1);
  }

  async function handleMenuSave() {
    const priceCents = Number(itemPrice);
    const sortOrder = Number(itemSort);
    if (!itemName.trim() || !itemCategory) {
      setMutationError("Enter an item name and category.");
      return;
    }
    if (!validateIntegerCents(priceCents) || !validateCategorySortOrder(sortOrder)) {
      setMutationError("Menu price and sort order must be non-negative integers.");
      return;
    }
    setSaving(true);
    setMutationError(null);
    const ok = await upsertMenuItem({
      id: itemEditingId,
      categoryId: itemCategory,
      name: itemName,
      description: itemDescription,
      priceCents,
      station: itemStation,
      isActive: itemIsActive,
      sortOrder,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("Could not save the menu item.");
      return;
    }
    setItemOpen(false);
    setItemEditingId(null);
    setItemName("");
    setItemDescription("");
    setItemPrice("");
    setItemCategory("");
    setItemStation("kitchen");
    setItemSort("0");
    setItemIsActive(true);
    setCatalog((current) => ({
      ...current,
      menuItems: itemEditingId
        ? current.menuItems.map((item) => item.id === itemEditingId
          ? {
            ...item,
            name: itemName.trim(),
            description: itemDescription.trim(),
            price: priceCents,
            categoryId: itemCategory,
            categorySlug: current.categories.find((category) => category.id === itemCategory)?.slug ?? "",
            station: itemStation,
            isAvailable: itemIsActive,
            sortOrder,
          }
          : item)
        : current.menuItems,
    }));
    setRetry((value) => value + 1);
  }

  function editMenuItem(item: CafeCatalog["menuItems"][number]) {
    setItemEditingId(item.id);
    setItemName(item.name);
    setItemDescription(item.description);
    setItemPrice(String(item.price));
    setItemCategory(item.categoryId ?? "");
    setItemStation(item.station);
    setItemSort(String(item.sortOrder));
    setItemIsActive(item.isAvailable);
    setItemOpen(true);
  }

  async function handleMenuItemDelete(id: string) {
    setSaving(true);
    setMutationError(null);
    const ok = await deleteMenuItem(id);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not delete the menu item.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      menuItems: current.menuItems.filter((item) => item.id !== id),
    }));
    setRetry((value) => value + 1);
  }

  async function handleAvailability(itemId: string, isAvailable: boolean) {
    setSaving(true);
    setMutationError(null);
    const ok = await setMenuItemAvailability(itemId, isAvailable);
    setSaving(false);
    if (!ok) {
      setMutationError("network unavailable");
      return;
    }
    setCatalog((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) =>
        item.id === itemId ? { ...item, isAvailable } : item,
      ),
    }));
  }

  async function handleModifierSave() {
    const sortOrder = Number(groupSort);
    if (!groupName.trim() || !validateCategorySortOrder(sortOrder)) {
      setMutationError("Enter a modifier name and non-negative sort order.");
      return;
    }
    setSaving(true);
    setMutationError(null);
    const ok = await upsertModifierGroup({
      id: groupEditingId,
      name: groupName,
      selectionType: groupSelectionType,
      isRequired: groupIsRequired,
      sortOrder,
      isActive: groupIsActive,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("Could not save the modifier group.");
      return;
    }
    setGroupOpen(false);
    setGroupEditingId(null);
    setGroupName("");
    setGroupSort("0");
    setGroupSelectionType("multiple");
    setGroupIsRequired(false);
    setGroupIsActive(true);
    setCatalog((current) => ({
      ...current,
      modifierGroups: groupEditingId
        ? current.modifierGroups.map((group) => group.id === groupEditingId
          ? {
            ...group,
            name: groupName.trim(),
            selectionType: groupSelectionType,
            isRequired: groupIsRequired,
            sortOrder,
          }
          : group)
        : current.modifierGroups,
    }));
    setRetry((value) => value + 1);
  }

  function editModifierGroup(group: CafeCatalog["modifierGroups"][number]) {
    setGroupEditingId(group.id);
    setGroupName(group.name);
    setGroupSort(String(group.sortOrder));
    setGroupSelectionType(group.selectionType);
    setGroupIsRequired(group.isRequired);
    setGroupIsActive(true);
    setGroupOpen(true);
  }

  async function handleModifierGroupDelete(id: string) {
    setSaving(true);
    setMutationError(null);
    const ok = await deleteModifierGroup(id);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not delete the modifier group.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.filter((group) => group.id !== id),
      modifierOptions: current.modifierOptions.filter((option) =>
        !current.modifierGroups.find((group) => group.id === id)?.options.some((entry) => entry.id === option.id),
      ),
      menuItems: current.menuItems.map((item) => ({
        ...item,
        modifiers: item.modifiers.filter((modifier) => modifier.groupId !== id),
      })),
    }));
    setRetry((value) => value + 1);
  }

  function openModifierOption(groupId: string, option?: CafeCatalog["modifierGroups"][number]["options"][number]) {
    setOptionEditingId(option?.id ?? null);
    setOptionGroupId(groupId);
    setOptionName(option?.name ?? "");
    setOptionPrice(String(option?.priceDelta ?? 0));
    setOptionSort(String(option?.sortOrder ?? 0));
    setOptionIsAvailable(option?.isAvailable !== false);
    setOptionOpen(true);
  }

  async function handleModifierOptionSave() {
    const priceDeltaCents = Number(optionPrice);
    const sortOrder = Number(optionSort);
    if (!catalog.modifierGroups.some((group) => group.id === optionGroupId)) {
      setMutationError("Choose a valid modifier group.");
      return;
    }
    if (!optionName.trim() || !validateIntegerCents(priceDeltaCents) || !validateCategorySortOrder(sortOrder)) {
      setMutationError("Enter a modifier name, non-negative cents, and a valid sort order.");
      return;
    }
    setSaving(true);
    setMutationError(null);
    const ok = await upsertModifierOption({
      id: optionEditingId,
      groupId: optionGroupId,
      name: optionName,
      priceDeltaCents,
      isAvailable: optionIsAvailable,
      sortOrder,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("Could not save the modifier option.");
      return;
    }
    setOptionOpen(false);
    setOptionEditingId(null);
    setRetry((value) => value + 1);
  }

  async function handleModifierOptionDelete(id: string) {
    setSaving(true);
    setMutationError(null);
    const ok = await deleteModifierOption(id);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not delete the modifier option.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      modifierGroups: current.modifierGroups.map((group) => ({
        ...group,
        options: group.options.filter((option) => option.id !== id),
      })),
      modifierOptions: current.modifierOptions.filter((option) => option.id !== id),
    }));
    setRetry((value) => value + 1);
  }

  async function handleModifierGroupAttach(itemId: string) {
    const groupId = selectedGroupByItem[itemId] ?? "";
    const sortOrder = Number(attachmentSortByItem[itemId] ?? "0");
    if (!catalog.menuItems.some((item) => item.id === itemId) ||
        !catalog.modifierGroups.some((group) => group.id === groupId) ||
        !validateCategorySortOrder(sortOrder)) {
      setMutationError("Choose a valid menu item and modifier group with a non-negative sort order.");
      return;
    }
    setSaving(true);
    setMutationError(null);
    const ok = await attachModifierGroupToItem(itemId, groupId, sortOrder);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not attach the modifier group.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) => item.id === itemId
        ? {
          ...item,
          modifiers: [
            ...item.modifiers.filter((modifier) => modifier.groupId !== groupId),
            { groupId, sortOrder },
          ].sort((a, b) => a.sortOrder - b.sortOrder),
        }
        : item),
    }));
    setSelectedGroupByItem((current) => ({ ...current, [itemId]: "" }));
  }

  async function handleModifierGroupDetach(itemId: string, groupId: string) {
    setSaving(true);
    setMutationError(null);
    const ok = await detachModifierGroupFromItem(itemId, groupId);
    setSaving(false);
    if (!ok) {
      setMutationError("Could not detach the modifier group.");
      return;
    }
    setCatalog((current) => ({
      ...current,
      menuItems: current.menuItems.map((item) => item.id === itemId
        ? { ...item, modifiers: item.modifiers.filter((modifier) => modifier.groupId !== groupId) }
        : item),
    }));
  }

  async function handleSettingsSave() {
    const lat = cafeLat.trim() === "" ? null : Number(cafeLat);
    const lng = cafeLng.trim() === "" ? null : Number(cafeLng);
    const radius = geofenceRadius.trim() === "" ? null : Number(geofenceRadius);
    const validationError = validateAdminSettings({
      cafeName,
      accent,
      geofenceEnabled,
      cafeLat: lat,
      cafeLng: lng,
      geofenceRadiusMeters: radius,
      ...(dailyPin ? { dailyPin } : {}),
    });
    if (validationError) {
      setMutationError(validationError);
      return;
    }
    setSaving(true);
    setMutationError(null);
    const result = await saveAdminSettings({
      cafeName,
      accent,
      geofenceEnabled,
      cafeLat: lat,
      cafeLng: lng,
      geofenceRadiusMeters: radius,
      ...(dailyPin ? { dailyPin } : {}),
    });
    setSaving(false);
    if (!result.ok) {
      setMutationError(result.error);
      return;
    }
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex items-end justify-between border-b-2 border-[#1b1b18] pb-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Cafe operations</p>
          <h1 className="mt-2 text-4xl font-semibold tracking-tight">Admin</h1>
        </div>
        <p className="font-mono text-xs text-[#766f64]">admin</p>
      </header>

      {mutationError && <p role="alert" className="mb-5 border-l-2 border-[#a83d32] px-4 py-3 text-sm">{mutationError}</p>}

      {loading ? (
        <div className="border-y border-[#d9d5cc] py-10 text-center text-sm text-[#766f64]">Loading administration…</div>
      ) : loadError ? (
        <div className="border-y border-[#d9d5cc] py-10 text-center">
          <p role="alert" className="text-sm text-[#a83d32]">{loadError}</p>
          <button type="button" className="mt-4 min-h-11 border border-[#1b1b18] px-5 text-sm font-bold"
            onClick={() => { setLoadError(null); setLoading(true); setRetry((value) => value + 1); }}>
            Retry
          </button>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[1.35fr_1fr]">
          <div className="space-y-8">
            <section>
              <div className="mb-3 flex items-center justify-between border-b border-[#d9d5cc] pb-2">
                <h2 className="text-lg font-semibold">Categories</h2>
                <button type="button" onClick={() => {
                  setCategoryEditingId(null);
                  setCategoryName("");
                  setCategorySlug("");
                  setCategorySort("0");
                  setCategoryOpen(true);
                }}
                  className="min-h-11 border border-[#1b1b18] px-4 text-sm font-bold">Add category</button>
              </div>
              {catalog.categories.length === 0 ? (
                <p className="py-5 text-sm text-[#766f64]">No categories yet</p>
              ) : catalog.categories.map((category) => (
                <div key={category.id} className="flex items-center justify-between border-b border-[#d9d5cc] py-3">
                  <div><p className="font-semibold">{category.name}</p><p className="text-xs text-[#766f64]">{category.slug}</p></div>
                  <div className="flex items-center gap-2">
                    <p className="font-mono text-xs text-[#766f64]">{category.sortOrder}</p>
                    <button type="button" disabled={saving} aria-label={`Edit category ${category.name}`}
                      onClick={() => editCategory(category)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Edit</button>
                    <button type="button" disabled={saving} aria-label={`Delete category ${category.name}`}
                      onClick={() => void handleCategoryDelete(category.id)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Delete</button>
                  </div>
                </div>
              ))}
              {categoryOpen && (
                <form className="mt-4 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleCategorySave(); }}>
                  <label className="grid gap-1 text-sm font-semibold">Category name
                    <input aria-label="Category name" value={categoryName} onChange={(event) => setCategoryName(event.target.value)}
                      className="min-h-11 border border-[#d9d5cc] bg-transparent px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Category slug
                    <input aria-label="Category slug" value={categorySlug} onChange={(event) => setCategorySlug(event.target.value)}
                      className="min-h-11 border border-[#d9d5cc] bg-transparent px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Category sort order
                    <input aria-label="Category sort order" type="number" min="0" step="1" value={categorySort}
                      onChange={(event) => setCategorySort(event.target.value)}
                      className="min-h-11 border border-[#d9d5cc] bg-transparent px-3" />
                  </label>
                  <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save category</button>
                </form>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between border-b border-[#d9d5cc] pb-2">
                <h2 className="text-lg font-semibold">Menu</h2>
                <button type="button" onClick={() => setItemOpen(true)}
                  className="min-h-11 border border-[#1b1b18] px-4 text-sm font-bold">Add menu item</button>
              </div>
              {catalog.menuItems.length === 0 ? (
                <p className="py-5 text-sm text-[#766f64]">No menu items yet</p>
              ) : catalog.menuItems.map((item) => (
                <div key={item.id} className="flex items-center justify-between border-b border-[#d9d5cc] py-3">
                  <div><p className="font-semibold">{item.name}</p><p className="text-xs text-[#766f64]">{item.station} · ₱{(item.price / 100).toFixed(2)}</p></div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={saving}
                      aria-label={item.isAvailable ? `Mark ${item.name} sold out` : `Mark ${item.name} available`}
                      onClick={() => void handleAvailability(item.id, !item.isAvailable)}
                      className="min-h-11 border border-[#d9d5cc] px-3 text-sm font-bold">
                      {item.isAvailable ? "Available" : "Sold out"}
                    </button>
                    <button type="button" disabled={saving} aria-label={`Edit menu item ${item.name}`}
                      onClick={() => editMenuItem(item)} className="min-h-11 border border-[#d9d5cc] px-3 text-xs font-bold">Edit</button>
                    <button type="button" disabled={saving} aria-label={`Delete menu item ${item.name}`}
                      onClick={() => void handleMenuItemDelete(item.id)} className="min-h-11 border border-[#d9d5cc] px-3 text-xs font-bold">Delete</button>
                  </div>
                </div>
              ))}
              {itemOpen && (
                <form className="mt-4 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleMenuSave(); }}>
                  <label className="grid gap-1 text-sm font-semibold">Item name
                    <input aria-label="Item name" value={itemName} onChange={(event) => setItemName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Description
                    <textarea aria-label="Menu item description" value={itemDescription} onChange={(event) => setItemDescription(event.target.value)} className="min-h-20 border border-[#d9d5cc] px-3 py-2" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Category
                    <select aria-label="Menu category" value={itemCategory} onChange={(event) => setItemCategory(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3">
                      <option value="">Select category</option>
                      {catalog.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Price in cents
                    <input aria-label="Menu item price cents" type="number" min="0" step="1" value={itemPrice} onChange={(event) => setItemPrice(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Station
                    <select aria-label="Menu station" value={itemStation} onChange={(event) => setItemStation(event.target.value as "bar" | "kitchen" | "both")} className="min-h-11 border border-[#d9d5cc] px-3">
                      <option value="bar">Bar</option><option value="kitchen">Kitchen</option><option value="both">Both</option>
                    </select>
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Sort order
                    <input aria-label="Menu item sort order" type="number" min="0" step="1" value={itemSort} onChange={(event) => setItemSort(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                    <input aria-label="Menu item active" type="checkbox" checked={itemIsActive} onChange={(event) => setItemIsActive(event.target.checked)} />
                    Active
                  </label>
                  <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save menu item</button>
                </form>
              )}
              {catalog.menuItems.map((item) => {
                const attachedGroupIds = new Set(item.modifiers.map((modifier) => modifier.groupId));
                const selectedGroup = selectedGroupByItem[item.id] ?? "";
                return (
                  <div key={`${item.id}-modifier-groups`} className="mt-3 border-l-2 border-[#d9d5cc] pl-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-[#766f64]">Modifiers for {item.name}</p>
                    {item.modifiers.map((modifier) => {
                      const group = catalog.modifierGroups.find((entry) => entry.id === modifier.groupId);
                      if (!group) return null;
                      return (
                        <div key={modifier.groupId} className="flex items-center justify-between py-1 text-sm">
                          <span>{group.name} · order {modifier.sortOrder}</span>
                          <button type="button" disabled={saving} aria-label={`Detach ${group.name} from ${item.name}`}
                            onClick={() => void handleModifierGroupDetach(item.id, group.id)}
                            className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Detach</button>
                        </div>
                      );
                    })}
                    <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_8rem_auto]">
                      <label className="sr-only" htmlFor={`modifier-group-${item.id}`}>Modifier group for {item.name}</label>
                      <select id={`modifier-group-${item.id}`} aria-label={`Modifier group for ${item.name}`}
                        value={selectedGroup} onChange={(event) => setSelectedGroupByItem((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="min-h-11 border border-[#d9d5cc] px-3">
                        <option value="">Select modifier group</option>
                        {catalog.modifierGroups.filter((group) => !attachedGroupIds.has(group.id))
                          .map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                      </select>
                      <label className="sr-only" htmlFor={`modifier-sort-${item.id}`}>Modifier group sort order for {item.name}</label>
                      <input id={`modifier-sort-${item.id}`} aria-label={`Modifier group sort order for ${item.name}`}
                        type="number" min="0" step="1" value={attachmentSortByItem[item.id] ?? "0"}
                        onChange={(event) => setAttachmentSortByItem((current) => ({ ...current, [item.id]: event.target.value }))}
                        className="min-h-11 border border-[#d9d5cc] px-3" />
                      <button type="button" disabled={saving} onClick={() => void handleModifierGroupAttach(item.id)}
                        aria-label={`Attach modifier group to ${item.name}`}
                        className="min-h-11 border border-[#1b1b18] px-3 text-xs font-bold">Attach group</button>
                    </div>
                  </div>
                );
              })}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between border-b border-[#d9d5cc] pb-2">
                <h2 className="text-lg font-semibold">Modifier groups</h2>
                <button type="button" onClick={() => {
                  setGroupEditingId(null);
                  setGroupName("");
                  setGroupSort("0");
                  setGroupSelectionType("multiple");
                  setGroupIsRequired(false);
                  setGroupIsActive(true);
                  setGroupOpen(true);
                }} className="min-h-11 border border-[#1b1b18] px-4 text-sm font-bold">Add modifier group</button>
              </div>
              {catalog.modifierGroups.length === 0 ? (
                <p className="py-5 text-sm text-[#766f64]">No modifier groups yet</p>
              ) : catalog.modifierGroups.map((group) => (
                <div key={group.id} className="border-b border-[#d9d5cc] py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{group.name}</p>
                    <div className="flex gap-2">
                      <button type="button" disabled={saving} aria-label={`Edit modifier group ${group.name}`}
                        onClick={() => editModifierGroup(group)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Edit</button>
                      <button type="button" disabled={saving} aria-label={`Delete modifier group ${group.name}`}
                        onClick={() => void handleModifierGroupDelete(group.id)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Delete</button>
                      <button type="button" disabled={saving} aria-label={`Add option to ${group.name}`}
                        onClick={() => openModifierOption(group.id)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Add option</button>
                    </div>
                  </div>
                  {group.options.map((option) => (
                    <div key={option.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 pl-3 text-sm">
                      <span>{option.name} · +₱{(option.priceDelta / 100).toFixed(2)} · {option.isAvailable === false ? "Unavailable" : "Available"} · order {option.sortOrder ?? 0}</span>
                      <div className="flex gap-2">
                        <button type="button" disabled={saving} aria-label={`Edit modifier option ${option.name}`}
                          onClick={() => openModifierOption(group.id, option)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Edit option</button>
                        <button type="button" disabled={saving} aria-label={`Delete modifier option ${option.name}`}
                          onClick={() => void handleModifierOptionDelete(option.id)} className="min-h-10 border border-[#d9d5cc] px-3 text-xs font-bold">Delete option</button>
                      </div>
                    </div>
                  ))}
                  {optionOpen && optionGroupId === group.id && (
                    <form className="mt-3 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleModifierOptionSave(); }}>
                      <label className="grid gap-1 text-sm font-semibold">Modifier option name
                        <input aria-label="Modifier option name" value={optionName} onChange={(event) => setOptionName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                      </label>
                      <label className="grid gap-1 text-sm font-semibold">Price delta in cents
                        <input aria-label="Modifier option price cents" type="number" min="0" step="1" value={optionPrice} onChange={(event) => setOptionPrice(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                      </label>
                      <label className="grid gap-1 text-sm font-semibold">Sort order
                        <input aria-label="Modifier option sort order" type="number" min="0" step="1" value={optionSort} onChange={(event) => setOptionSort(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                      </label>
                      <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                        <input aria-label="Modifier option available" type="checkbox" checked={optionIsAvailable} onChange={(event) => setOptionIsAvailable(event.target.checked)} />
                        Available
                      </label>
                      <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save modifier option</button>
                    </form>
                  )}
                </div>
              ))}
              {groupOpen && (
                <form className="mt-4 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleModifierSave(); }}>
                  <label className="grid gap-1 text-sm font-semibold">Modifier name
                    <input aria-label="Modifier name" value={groupName} onChange={(event) => setGroupName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Modifier sort order
                    <input aria-label="Modifier sort order" type="number" min="0" step="1" value={groupSort} onChange={(event) => setGroupSort(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Selection type
                    <select aria-label="Modifier selection type" value={groupSelectionType} onChange={(event) => setGroupSelectionType(event.target.value as "single" | "multiple")} className="min-h-11 border border-[#d9d5cc] px-3">
                      <option value="single">Single</option><option value="multiple">Multiple</option>
                    </select>
                  </label>
                  <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                    <input aria-label="Modifier required" type="checkbox" checked={groupIsRequired} onChange={(event) => setGroupIsRequired(event.target.checked)} />
                    Required
                  </label>
                  <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
                    <input aria-label="Modifier group active" type="checkbox" checked={groupIsActive} onChange={(event) => setGroupIsActive(event.target.checked)} />
                    Active
                  </label>
                  <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save modifier group</button>
                </form>
              )}
            </section>
          </div>

          <aside className="space-y-8">
            <section className="border-t-2 border-[#1b1b18] pt-4">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Today</p>
              {salesError ? (
                <div className="mt-2">
                  <p role="alert" className="text-sm text-[#a83d32]">{salesError}</p>
                  <button type="button" className="mt-3 min-h-11 border border-[#1b1b18] px-4 text-sm font-bold"
                    onClick={() => { setSalesError(null); setSalesRetry((value) => value + 1); }}>
                    Retry sales
                  </button>
                </div>
              ) : sales ? (
                <>
                  <p className="mt-2 text-4xl font-semibold">₱{(sales.salesCents / 100).toFixed(2)}</p>
                  <p className="mt-1 text-sm text-[#766f64]">{sales.orderCount} completed or approved orders</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-[#766f64]">Loading sales summary…</p>
              )}
            </section>

            <section className="border-t-2 border-[#1b1b18] pt-4">
              <h2 className="text-lg font-semibold">Theme and shop</h2>
              <div className="mt-4 grid gap-3">
                <label className="grid gap-1 text-sm font-semibold">Cafe name
                  <input aria-label="Cafe name" value={cafeName} onChange={(event) => setCafeName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                </label>
                <label className="grid gap-1 text-sm font-semibold">Accent
                  <input aria-label="Accent color" type="color" value={accent} onChange={(event) => setAccent(event.target.value)} className="h-11 w-full border border-[#d9d5cc] p-1" />
                </label>
              </div>
            </section>

            <section className="border-t-2 border-[#1b1b18] pt-4">
              <h2 className="text-lg font-semibold">Geofence</h2>
              <label className="mt-4 flex min-h-11 items-center gap-3 text-sm font-semibold">
                <input aria-label="Geofence enabled" type="checkbox" checked={geofenceEnabled} onChange={(event) => setGeofenceEnabled(event.target.checked)} />
                Enable geofence
              </label>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-sm font-semibold">Latitude
                  <input aria-label="Cafe latitude" type="number" step="any" value={cafeLat} onChange={(event) => setCafeLat(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                </label>
                <label className="grid gap-1 text-sm font-semibold">Longitude
                  <input aria-label="Cafe longitude" type="number" step="any" value={cafeLng} onChange={(event) => setCafeLng(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                </label>
                <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Radius in meters
                  <input aria-label="Geofence radius meters" type="number" min="1" step="1" value={geofenceRadius} onChange={(event) => setGeofenceRadius(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                </label>
              </div>
            </section>

            <section className="border-t-2 border-[#1b1b18] pt-4">
              <h2 className="text-lg font-semibold">Daily PIN</h2>
              <label className="mt-4 grid gap-1 text-sm font-semibold">New four-digit PIN
                <input aria-label="Daily PIN" type="password" inputMode="numeric" maxLength={4} value={dailyPin} onChange={(event) => setDailyPin(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
              </label>
              <button type="button" disabled={saving} onClick={() => void handleSettingsSave()}
                className="mt-4 min-h-12 w-full bg-[#1b1b18] px-5 text-sm font-bold text-white">Save settings</button>
            </section>
          </aside>
        </div>
      )}
    </main>
  );
}
