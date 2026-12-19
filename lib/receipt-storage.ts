"use client";

import type { CartLine } from "@/lib/types";

export const LAST_ORDER_STORAGE_KEY = "taraorder:last-order";
export const LAST_RECEIPT_STORAGE_KEY = LAST_ORDER_STORAGE_KEY;

export interface LocalReceipt {
  shopName: string;
  orderNumber: string;
  dateTime: string;
  nickname: string;
  lines: readonly CartLine[];
  items?: readonly CartLine[];
  table?: string;
  total: number;
  vibe: string;
  photoUrl?: string;
}

export type OrderReceipt = LocalReceipt;

export function saveLastReceipt(receipt: LocalReceipt): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    LAST_ORDER_STORAGE_KEY,
    JSON.stringify(receipt),
  );
}

export function readLastReceipt(orderNumber?: string): LocalReceipt | null {
  if (typeof window === "undefined") return null;

  try {
    const saved = window.localStorage.getItem(LAST_ORDER_STORAGE_KEY);
    if (!saved) return null;
    const receipt = JSON.parse(saved) as LocalReceipt;
    if (!receipt?.orderNumber) return null;
    if (
      orderNumber &&
      String(receipt.orderNumber).trim() !== String(orderNumber).trim()
    ) {
      return null;
    }
    return {
      ...receipt,
      lines: receipt.lines ?? receipt.items ?? [],
    };
  } catch {
    return null;
  }
}

export const saveLocalReceipt = saveLastReceipt;
export const loadLocalReceipt = readLastReceipt;
export const getLastReceipt = readLastReceipt;
