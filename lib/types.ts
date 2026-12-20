export type Station = "bar" | "kitchen" | "both";

export type CentAmount = number;

export type OrderStatus =
  | "received"
  | "preparing"
  | "ready"
  | "completed"
  | "cancelled";

export interface Category {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ModifierOption {
  id: string;
  name: string;
  priceDelta: CentAmount;
  isAvailable?: boolean;
  sortOrder?: number;
}

export interface ModifierGroup {
  id: string;
  name: string;
  selectionType: "single" | "multiple";
  isRequired: boolean;
  sortOrder: number;
  isActive?: boolean;
  options: ModifierOption[];
}

export interface ItemModifier {
  groupId: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: CentAmount;
  imageUrl: string;
  categorySlug: string;
  categoryId?: string;
  station: Station;
  isAvailable: boolean;
  sortOrder: number;
  modifiers: ItemModifier[];
}

export interface CartLine {
  id: string;
  menuItemId: string;
  name: string;
  quantity: number;
  unitPrice: CentAmount;
  selectedModifierIds: string[];
  station: Station;
}

export interface CafeCatalog {
  categories: Category[];
  menuItems: MenuItem[];
  modifierGroups: ModifierGroup[];
  modifierOptions: ModifierOption[];
  publicSettings: Record<string, unknown>;
}

export function getVisibleMenuItems(
  categories: readonly Category[],
  items: readonly MenuItem[],
  categorySlug: string,
): MenuItem[] {
  if (categorySlug === "all") return [...items];

  const category = categories.find((entry) => entry.slug === categorySlug);
  return items.filter((item) => {
    if (item.categorySlug === categorySlug) return true;
    return category ? item.categoryId === category.id : false;
  });
}

export function formatPrice(amountCents: CentAmount): string {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new RangeError("Price must be non-negative integer cents");
  }

  const pesos = Math.floor(amountCents / 100);
  const centavos = amountCents % 100;
  if (centavos === 0) return `₱${pesos}`;

  return `₱${pesos}.${centavos.toString().padStart(2, "0")}`;
}
