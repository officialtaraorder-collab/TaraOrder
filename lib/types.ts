export type Station = "bar" | "kitchen" | "both";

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
  priceDelta: number;
  isAvailable?: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  selectionType: "single" | "multiple";
  isRequired: boolean;
  sortOrder: number;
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
  price: number;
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
  unitPrice: number;
  selectedModifierIds: string[];
  station: Station;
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

export function formatPrice(amount: number): string {
  if (Number.isInteger(amount)) return `₱${amount}`;

  const fixed = amount.toFixed(2).replace(/\.?0+$/, "");
  return `₱${fixed}`;
}
