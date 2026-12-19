import type {
  CartLine,
  MenuItem,
  ModifierGroup,
  ModifierOption,
} from "./types";

export function calculateLineTotal(
  unitPrice: number,
  selectedOptionIds: readonly string[],
  _groups: readonly ModifierGroup[],
  options: readonly ModifierOption[],
): number {
  const selected = new Set(selectedOptionIds);
  const modifiersTotal = options
    .filter((option) => selected.has(option.id) && option.isAvailable !== false)
    .reduce((total, option) => total + option.priceDelta, 0);
  return unitPrice + modifiersTotal;
}

export function addCartLine(
  cart: readonly CartLine[],
  line: CartLine,
): CartLine[] {
  const next = cart.map((entry) => ({ ...entry }));
  const matchIndex = next.findIndex(
    (entry) =>
      entry.menuItemId === line.menuItemId &&
      entry.selectedModifierIds.length === line.selectedModifierIds.length &&
      entry.selectedModifierIds.every(
        (optionId, index) => optionId === line.selectedModifierIds[index],
      ),
  );

  if (matchIndex >= 0) {
    next[matchIndex] = {
      ...next[matchIndex],
      quantity: next[matchIndex].quantity + line.quantity,
    };
    return next;
  }

  return [
    ...next,
    {
      ...line,
      id:
        line.id ||
        `line-${line.menuItemId}-${line.selectedModifierIds.join("-") || "base"}`,
    },
  ];
}

export function getRequiredMissingGroups(
  item: MenuItem,
  selections: readonly string[] | Readonly<Record<string, string | readonly string[]>>,
  groups?: readonly ModifierGroup[],
): string[] {
  const selectedIds = new Set(
    Array.isArray(selections)
      ? selections
      : Object.values(selections).flatMap((value) =>
          Array.isArray(value) ? value : value ? [value] : [],
        ),
  );

  const fallbackNames: Record<string, string> = {
    "group-temperature": "Temperature",
    "group-milk": "Milk",
    "group-addons": "Extras",
    "group-merch-size": "Size",
  };
  const fallbackRequired = new Set([
    "group-temperature",
    "group-merch-size",
  ]);

  return item.modifiers
    .map((modifier) => {
      const group = groups?.find((entry) => entry.id === modifier.groupId);
      const isRequired = group?.isRequired ?? fallbackRequired.has(modifier.groupId);
      if (!isRequired) return null;

      const hasSelection =
        group?.options.some((option) => selectedIds.has(option.id)) ??
        Array.from(selectedIds).some((selectedId) =>
          selectedId.startsWith("opt-size") ||
          (modifier.groupId === "group-temperature" &&
            ["opt-hot", "opt-iced"].includes(selectedId)),
        );
      return hasSelection
        ? null
        : group?.name ?? fallbackNames[modifier.groupId] ?? modifier.groupId;
    })
    .filter((name): name is string => name !== null);
}
