import type { OrderStatusValue } from "@/lib/api";

export type SavedOrder = {
  code: string;
  token: string;
  statusUrl: string;
  product?: string;
  totalCents?: number;
  status?: OrderStatusValue;
  createdAt: string;
};

const savedOrdersStorageKey = "maiara-saved-orders";
export const savedOrdersUpdatedEvent = "maiara-saved-orders-updated";
const maxSavedOrders = 10;

export function readSavedOrders(): SavedOrder[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(savedOrdersStorageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isSavedOrder).slice(0, maxSavedOrders);
  } catch {
    return [];
  }
}

export function saveTrackedOrder(order: SavedOrder): SavedOrder[] {
  if (typeof window === "undefined") return [];

  const current = readSavedOrders();
  const existing = current.find((item) => item.code === order.code);
  const merged: SavedOrder = {
    ...(existing ?? {}),
    ...order,
    product: order.product || existing?.product,
    totalCents: order.totalCents ?? existing?.totalCents,
    status: order.status ?? existing?.status,
    createdAt: existing?.createdAt ?? order.createdAt,
  };

  const next = [merged, ...current.filter((item) => item.code !== order.code)].slice(0, maxSavedOrders);
  writeSavedOrders(next);
  return next;
}

export function removeSavedOrder(code: string): SavedOrder[] {
  if (typeof window === "undefined") return [];

  const next = readSavedOrders().filter((item) => item.code !== code);
  writeSavedOrders(next);
  return next;
}

function writeSavedOrders(orders: SavedOrder[]) {
  try {
    window.localStorage.setItem(savedOrdersStorageKey, JSON.stringify(orders));
    window.dispatchEvent(new Event(savedOrdersUpdatedEvent));
  } catch {
    // Ignore storage quota errors
  }
}

function isSavedOrder(value: unknown): value is SavedOrder {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Partial<SavedOrder>;
  return (
    typeof item.code === "string" &&
    item.code.length > 0 &&
    typeof item.token === "string" &&
    item.token.length > 0 &&
    typeof item.statusUrl === "string" &&
    item.statusUrl.length > 0
  );
}
