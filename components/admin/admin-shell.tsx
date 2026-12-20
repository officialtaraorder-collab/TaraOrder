"use client";

import { useEffect, useState } from "react";
import type { CafeCatalog } from "@/lib/types";
import {
  isAdminRole,
  loadAdminCatalog,
  loadSalesSummary,
  setMenuItemAvailability,
  upsertCategory,
  upsertMenuItem,
  upsertModifierGroup,
  validateCategorySortOrder,
  validateGeofence,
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
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [categorySort, setCategorySort] = useState("0");
  const [itemOpen, setItemOpen] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemPrice, setItemPrice] = useState("");
  const [itemCategory, setItemCategory] = useState("");
  const [itemStation, setItemStation] = useState<"bar" | "kitchen" | "both">("kitchen");
  const [itemSort, setItemSort] = useState("0");
  const [groupOpen, setGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSort, setGroupSort] = useState("0");
  const [sales, setSales] = useState<SalesSummary>({ orderCount: 0, salesCents: 0 });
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
        const day = new Date().toISOString().slice(0, 10);
        try {
          setSales(await loadSalesSummary(day));
        } catch {
          setSales({ orderCount: 0, salesCents: 0 });
        }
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
      id: null,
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
    setCategoryName("");
    setCategorySlug("");
    setCategorySort("0");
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
      id: null,
      categoryId: itemCategory,
      name: itemName,
      description: "",
      priceCents,
      station: itemStation,
      isActive: true,
      sortOrder,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("Could not save the menu item.");
      return;
    }
    setItemOpen(false);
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
      id: null,
      name: groupName,
      selectionType: "multiple",
      isRequired: false,
      sortOrder,
      isActive: true,
    });
    setSaving(false);
    if (!ok) {
      setMutationError("Could not save the modifier group.");
      return;
    }
    setGroupOpen(false);
    setRetry((value) => value + 1);
  }

  async function handleSettingsSave() {
    const lat = cafeLat.trim() === "" ? null : Number(cafeLat);
    const lng = cafeLng.trim() === "" ? null : Number(cafeLng);
    const radius = geofenceRadius.trim() === "" ? null : Number(geofenceRadius);
    if (geofenceEnabled && (!validateGeofence(lat, lng, radius))) {
      setMutationError("Enter valid geofence coordinates and a positive radius.");
      return;
    }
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
                <button type="button" onClick={() => setCategoryOpen(true)}
                  className="min-h-11 border border-[#1b1b18] px-4 text-sm font-bold">Add category</button>
              </div>
              {catalog.categories.length === 0 ? (
                <p className="py-5 text-sm text-[#766f64]">No categories yet</p>
              ) : catalog.categories.map((category) => (
                <div key={category.id} className="flex items-center justify-between border-b border-[#d9d5cc] py-3">
                  <div><p className="font-semibold">{category.name}</p><p className="text-xs text-[#766f64]">{category.slug}</p></div>
                  <p className="font-mono text-xs text-[#766f64]">{category.sortOrder}</p>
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
                  <button type="button" disabled={saving}
                    aria-label={item.isAvailable ? `Mark ${item.name} sold out` : `Mark ${item.name} available`}
                    onClick={() => void handleAvailability(item.id, !item.isAvailable)}
                    className="min-h-11 border border-[#d9d5cc] px-3 text-sm font-bold">
                    {item.isAvailable ? "Available" : "Sold out"}
                  </button>
                </div>
              ))}
              {itemOpen && (
                <form className="mt-4 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleMenuSave(); }}>
                  <label className="grid gap-1 text-sm font-semibold">Item name
                    <input aria-label="Item name" value={itemName} onChange={(event) => setItemName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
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
                  <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save menu item</button>
                </form>
              )}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between border-b border-[#d9d5cc] pb-2">
                <h2 className="text-lg font-semibold">Modifier groups</h2>
                <button type="button" onClick={() => setGroupOpen(true)} className="min-h-11 border border-[#1b1b18] px-4 text-sm font-bold">Add modifier</button>
              </div>
              {catalog.modifierGroups.length === 0 ? (
                <p className="py-5 text-sm text-[#766f64]">No modifier groups yet</p>
              ) : catalog.modifierGroups.map((group) => (
                <div key={group.id} className="border-b border-[#d9d5cc] py-3"><p className="font-semibold">{group.name}</p></div>
              ))}
              {groupOpen && (
                <form className="mt-4 grid gap-3 border-l-2 border-[#1b1b18] pl-4" onSubmit={(event) => { event.preventDefault(); void handleModifierSave(); }}>
                  <label className="grid gap-1 text-sm font-semibold">Modifier name
                    <input aria-label="Modifier name" value={groupName} onChange={(event) => setGroupName(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <label className="grid gap-1 text-sm font-semibold">Modifier sort order
                    <input aria-label="Modifier sort order" type="number" min="0" step="1" value={groupSort} onChange={(event) => setGroupSort(event.target.value)} className="min-h-11 border border-[#d9d5cc] px-3" />
                  </label>
                  <button type="submit" disabled={saving} className="min-h-12 bg-[#1b1b18] px-5 text-sm font-bold text-white">Save modifier</button>
                </form>
              )}
            </section>
          </div>

          <aside className="space-y-8">
            <section className="border-t-2 border-[#1b1b18] pt-4">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#766f64]">Today</p>
              <p className="mt-2 text-4xl font-semibold">₱{(sales.salesCents / 100).toFixed(2)}</p>
              <p className="mt-1 text-sm text-[#766f64]">{sales.orderCount} completed or approved orders</p>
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
