import type {
  Category,
  MenuItem,
  ModifierGroup,
  ModifierOption,
} from "./types";

export const sampleCategories: Category[] = [
  { id: "cat-all", name: "All", slug: "all", sortOrder: 0, isActive: true },
  { id: "cat-coffee", name: "Coffee", slug: "coffee", sortOrder: 1, isActive: true },
  { id: "cat-non-coffee", name: "Non-Coffee", slug: "non-coffee", sortOrder: 2, isActive: true },
  { id: "cat-pastries", name: "Pastries", slug: "pastries", sortOrder: 3, isActive: true },
  { id: "cat-meals", name: "Meals", slug: "meals", sortOrder: 4, isActive: true },
  { id: "cat-merch", name: "Merch", slug: "merch", sortOrder: 5, isActive: true },
];

export const categories = sampleCategories;

export const sampleModifierOptions: ModifierOption[] = [
  { id: "opt-hot", name: "Hot", priceDelta: 0 },
  { id: "opt-iced", name: "Iced", priceDelta: 1000 },
  { id: "opt-oat", name: "Oat milk", priceDelta: 3500 },
  { id: "opt-extra-shot", name: "Extra shot", priceDelta: 4500 },
  { id: "opt-warming", name: "Warm it", priceDelta: 0 },
  { id: "opt-bacon", name: "Add bacon", priceDelta: 5500 },
  { id: "opt-size-small", name: "Small", priceDelta: 0 },
  { id: "opt-size-large", name: "Large", priceDelta: 12000 },
];

export const modifierOptions = sampleModifierOptions;

export const sampleModifierGroups: ModifierGroup[] = [
  {
    id: "group-temperature",
    name: "Temperature",
    selectionType: "single",
    isRequired: true,
    sortOrder: 1,
    options: sampleModifierOptions.filter((option) =>
      ["opt-hot", "opt-iced"].includes(option.id),
    ),
  },
  {
    id: "group-milk",
    name: "Milk",
    selectionType: "single",
    isRequired: false,
    sortOrder: 2,
    options: sampleModifierOptions.filter((option) => option.id === "opt-oat"),
  },
  {
    id: "group-addons",
    name: "Extras",
    selectionType: "multiple",
    isRequired: false,
    sortOrder: 3,
    options: sampleModifierOptions.filter((option) =>
      ["opt-extra-shot", "opt-warming", "opt-bacon"].includes(option.id),
    ),
  },
  {
    id: "group-merch-size",
    name: "Size",
    selectionType: "single",
    isRequired: true,
    sortOrder: 1,
    options: sampleModifierOptions.filter((option) =>
      ["opt-size-small", "opt-size-large"].includes(option.id),
    ),
  },
];

export const modifierGroups = sampleModifierGroups;

export const sampleMenuItems: MenuItem[] = [
  {
    id: "item-spanish-latte",
    name: "Spanish Latte",
    description: "Double espresso, sweet milk",
    price: 14500,
    imageUrl: "/icon.svg",
    categorySlug: "coffee",
    categoryId: "cat-coffee",
    station: "bar",
    isAvailable: true,
    sortOrder: 1,
    modifiers: [
      { groupId: "group-temperature", sortOrder: 1 },
      { groupId: "group-milk", sortOrder: 2 },
      { groupId: "group-addons", sortOrder: 3 },
    ],
  },
  {
    id: "item-espresso",
    name: "Espresso",
    description: "One bright double shot",
    price: 9000,
    imageUrl: "/icon.svg",
    categorySlug: "coffee",
    categoryId: "cat-coffee",
    station: "bar",
    isAvailable: true,
    sortOrder: 2,
    modifiers: [],
  },
  {
    id: "item-matcha",
    name: "Iced Matcha",
    description: "Ceremonial matcha, fresh milk",
    price: 16500,
    imageUrl: "/icon.svg",
    categorySlug: "non-coffee",
    categoryId: "cat-non-coffee",
    station: "bar",
    isAvailable: true,
    sortOrder: 1,
    modifiers: [
      { groupId: "group-milk", sortOrder: 1 },
      { groupId: "group-addons", sortOrder: 2 },
    ],
  },
  {
    id: "item-croissant",
    name: "Butter Croissant",
    description: "Flaky, golden, oven warmed",
    price: 14000,
    imageUrl: "/icon.svg",
    categorySlug: "pastries",
    categoryId: "cat-pastries",
    station: "kitchen",
    isAvailable: true,
    sortOrder: 1,
    modifiers: [],
  },
  {
    id: "item-cinnamon-roll",
    name: "Cinnamon Roll",
    description: "Soft roll, brown sugar glaze",
    price: 15500,
    imageUrl: "/icon.svg",
    categorySlug: "pastries",
    categoryId: "cat-pastries",
    station: "kitchen",
    isAvailable: true,
    sortOrder: 2,
    modifiers: [{ groupId: "group-addons", sortOrder: 1 }],
  },
  {
    id: "item-rice-bowl",
    name: "Tara Rice Bowl",
    description: "Garlic rice, chicken, egg",
    price: 26000,
    imageUrl: "/icon.svg",
    categorySlug: "meals",
    categoryId: "cat-meals",
    station: "kitchen",
    isAvailable: true,
    sortOrder: 1,
    modifiers: [{ groupId: "group-addons", sortOrder: 1 }],
  },
  {
    id: "item-tote",
    name: "Tara Tote",
    description: "Heavy cotton, everyday carry",
    price: 45000,
    imageUrl: "/icon.svg",
    categorySlug: "merch",
    categoryId: "cat-merch",
    station: "both",
    isAvailable: true,
    sortOrder: 1,
    modifiers: [{ groupId: "group-merch-size", sortOrder: 1 }],
  },
];

export const menuItems = sampleMenuItems;
