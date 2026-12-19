"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { formatPrice, type MenuItem, type ModifierGroup, type ModifierOption } from "@/lib/types";
import { calculateLineTotal, getRequiredMissingGroups } from "@/lib/cart";
import type { CartLine } from "@/lib/types";

interface ModifierSheetProps {
  open?: boolean;
  isOpen?: boolean;
  item: MenuItem | null;
  groups: readonly ModifierGroup[];
  options: readonly ModifierOption[];
  onClose?: () => void;
  onDismiss?: () => void;
  onAdd: (line: CartLine) => void;
}

export function ModifierSheet({
  open,
  isOpen,
  item,
  groups,
  options,
  onClose,
  onDismiss,
  onAdd,
}: ModifierSheetProps) {
  const [selections, setSelections] = useState<string[]>([]);
  const [added, setAdded] = useState(false);
  const addInFlightRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const visible = open ?? isOpen ?? false;
  const closeCallback = onClose ?? onDismiss ?? (() => undefined);

  function closeSheet() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    closeCallback();
  }

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, []);

  const applicableGroups = useMemo(() => {
    if (!item) return [];
    const groupIds = new Set(item.modifiers.map((modifier) => modifier.groupId));
    return groups
      .filter((group) => groupIds.has(group.id))
      .sort((left, right) => {
        const leftSort = item.modifiers.find((entry) => entry.groupId === left.id)?.sortOrder ?? 0;
        const rightSort = item.modifiers.find((entry) => entry.groupId === right.id)?.sortOrder ?? 0;
        return leftSort - rightSort;
      });
  }, [groups, item]);

  if (!visible || !item) return null;
  const activeItem = item;

  const missingGroupNames = getRequiredMissingGroups(activeItem, selections, applicableGroups);
  const missingGroups = applicableGroups.filter(
    (group) => missingGroupNames.includes(group.name),
  );
  const total = calculateLineTotal(activeItem.price, selections, applicableGroups, options);

  function choose(group: ModifierGroup, optionId: string) {
    setSelections((current) => {
      if (group.selectionType === "single") {
        const groupIds = new Set(group.options.map((option) => option.id));
        return [
          ...current.filter((selectedId) => !groupIds.has(selectedId)),
          optionId,
        ];
      }
      return current.includes(optionId)
        ? current.filter((selectedId) => selectedId !== optionId)
        : [...current, optionId];
    });
  }

  function addLine() {
    if (missingGroups.length > 0 || addInFlightRef.current) return;
    addInFlightRef.current = true;
    setAdded(true);
    onAdd({
      id: "",
      menuItemId: activeItem.id,
      name: activeItem.name,
      quantity: 1,
      unitPrice: total,
      selectedModifierIds: selections,
      station: activeItem.station,
    });
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      addInFlightRef.current = false;
      setAdded(false);
      closeSheet();
    }, 650);
  }

  return (
    <motion.div
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(20,20,19,0.28)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSheet();
      }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label={`Customize ${activeItem.name}`}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) closeSheet();
        }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        style={{
          width: "min(720px, 100%)",
          maxHeight: "82vh",
          overflowY: "auto",
          borderRadius: "24px 24px 0 0",
          background: "var(--background)",
          border: "1px solid var(--border)",
          borderBottom: 0,
          padding: "12px 24px calc(24px + env(safe-area-inset-bottom))",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 44,
            height: 5,
            borderRadius: 3,
            background: "var(--border)",
            margin: "0 auto 12px",
          }}
        />
        <h2 style={{ margin: "4px 0", fontSize: 22 }}>{activeItem.name}</h2>
        <p style={{ margin: "0 0 18px", color: "var(--muted)", fontSize: 14 }}>
          {activeItem.description}
        </p>

        {missingGroups.map((group) => (
          <p
            key={group.id}
            role="status"
            style={{ color: "#a33b31", margin: "8px 0" }}
          >
            Choose {group.name}
          </p>
        ))}

        {applicableGroups.map((group) => (
          <fieldset
            key={group.id}
            style={{ border: 0, margin: "16px 0", padding: 0 }}
          >
            <legend style={{ marginBottom: 8, fontWeight: 700 }}>
              {group.name}
              {group.isRequired ? (
                <span style={{ color: "#a33b31" }}> Required</span>
              ) : null}
            </legend>
            <div style={{ display: "grid", gap: 8 }}>
              {group.options.map((option) => {
                const selected = selections.includes(option.id);
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    aria-label={option.name}
                    disabled={option.isAvailable === false}
                    onClick={() => choose(group, option.id)}
                    style={{
                      minHeight: 48,
                      borderRadius: 12,
                      border: `1px solid ${selected ? "var(--accent)" : "var(--border)"}`,
                      background: selected ? "var(--surface)" : "transparent",
                      color: "var(--text)",
                      padding: "10px 12px",
                      display: "flex",
                      justifyContent: "space-between",
                      cursor: "pointer",
                    }}
                  >
                    <span>{option.name}</span>
                    <span>{option.priceDelta > 0 ? `+${formatPrice(option.priceDelta)}` : "Included"}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        ))}

        <motion.button
          type="button"
          aria-label={added ? "Added" : `Add · ${formatPrice(total)}`}
          onClick={addLine}
          disabled={missingGroups.length > 0 || added}
          whileTap={{ scale: 0.92 }}
          animate={added ? { scale: [0.92, 1.04, 1] } : { scale: 1 }}
          style={{
            width: "100%",
            height: 54,
            border: 0,
            borderRadius: 27,
            background: missingGroups.length > 0 ? "var(--muted)" : "var(--accent)",
            color: "white",
            fontWeight: 800,
            cursor: missingGroups.length > 0 ? "not-allowed" : "pointer",
          }}
        >
          {added ? "✓" : `Add · ${formatPrice(total)}`}
        </motion.button>
      </motion.section>
    </motion.div>
  );
}

export default ModifierSheet;
