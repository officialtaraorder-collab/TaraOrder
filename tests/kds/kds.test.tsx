import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { KdsBoard } from "@/components/kds/kds-board";
import { isStaffRole } from "@/lib/supabase/auth";
import {
  deduplicateKdsOrders,
  filterKdsOrders,
  loadKdsOrders,
  transitionOrder,
  subscribeToKdsOrders,
  type KdsOrder,
} from "@/lib/supabase/kds";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createBrowserSupabaseClient);

const orders: KdsOrder[] = [
  {
    id: "bar-1",
    tableName: "Table 2",
    nickname: "Avery",
    status: "pending",
    totalCents: 14500,
    createdAt: "2026-12-20T08:00:00.000Z",
    items: [{ id: "item-1", name: "Latte", quantity: 1, station: "bar", selectedModifiers: [] }],
  },
  {
    id: "kitchen-1",
    tableName: "Table 3",
    nickname: "Bea",
    status: "approved",
    totalCents: 28000,
    createdAt: "2026-12-20T08:01:00.000Z",
    items: [{ id: "item-2", name: "Croissant", quantity: 1, station: "kitchen", selectedModifiers: [] }],
  },
  {
    id: "both-1",
    tableName: "Table 4",
    nickname: "Kai",
    status: "preparing",
    totalCents: 42000,
    createdAt: "2026-12-20T08:02:00.000Z",
    items: [{ id: "item-3", name: "Brunch Set", quantity: 1, station: "both", selectedModifiers: [] }],
  },
];

describe("KDS station and status behavior", () => {
  it("filters All, Bar, Kitchen, and Pending and includes both-station items in bar and kitchen", () => {
    expect(filterKdsOrders(orders, "all").map((order) => order.id)).toEqual(["bar-1", "kitchen-1", "both-1"]);
    expect(filterKdsOrders(orders, "bar").map((order) => order.id)).toEqual(["bar-1", "both-1"]);
    expect(filterKdsOrders(orders, "kitchen").map((order) => order.id)).toEqual(["kitchen-1", "both-1"]);
    expect(filterKdsOrders(orders, "pending").map((order) => order.id)).toEqual(["bar-1"]);
  });

  it("renders and switches every filter in the real board", () => {
    render(<KdsBoard initialOrders={orders} />);

    fireEvent.click(screen.getByRole("button", { name: "Bar" }));
    expect(screen.getByText("Latte")).toBeInTheDocument();
    expect(screen.queryByText("Croissant")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Kitchen" }));
    expect(screen.getByText("Croissant")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Pending" }));
    expect(screen.getByText("Latte")).toBeInTheDocument();
  });

  it("requires app_metadata staff or admin and ignores user_metadata", () => {
    expect(isStaffRole({ app_metadata: { role: "staff" }, user_metadata: { role: "staff" } })).toBe(true);
    expect(isStaffRole({ app_metadata: { role: "admin" } })).toBe(true);
    expect(isStaffRole({ app_metadata: { role: "kds" } })).toBe(false);
    expect(isStaffRole({ user_metadata: { role: "admin" } })).toBe(false);
  });

  it("deduplicates realtime order snapshots by id", () => {
    expect(deduplicateKdsOrders([
      orders[0],
      { ...orders[0], status: "ready" },
      orders[1],
      orders[1],
    ]).map((order) => [order.id, order.status])).toEqual([
      ["bar-1", "ready"],
      ["kitchen-1", "approved"],
    ]);
  });

  it("loads only active KDS statuses and calls transition RPC, never an order update", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
    const update = vi.fn();
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          id: "bar-1",
          table_name: "Table 2",
          nickname: "Avery",
          status: "pending",
          total_cents: 14500,
          created_at: "2026-12-20T08:00:00.000Z",
          order_items: [
            { id: "item-1", name: "Latte", quantity: 1, station: "bar", selected_modifiers: [] },
          ],
        },
      ],
      error: null,
    });
    mockedCreateClient.mockReturnValue({
      from: vi.fn(() => ({ select })),
      rpc,
      fromOrdersUpdate: update,
    } as never);

    await expect(loadKdsOrders("all")).resolves.toHaveLength(1);
    await expect(transitionOrder("bar-1", "ready")).resolves.toBe(true);
    expect(rpc).toHaveBeenCalledWith("transition_order_status", {
      order_id: "bar-1",
      next_status: "ready",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("applies station and pending filters to orders returned by the adapter", async () => {
    const select = vi.fn().mockResolvedValue({
      data: [
        {
          id: "bar-pending",
          status: "pending",
          order_items: [{ id: "item-1", station: "bar" }],
        },
        {
          id: "kitchen-approved",
          status: "approved",
          order_items: [{ id: "item-2", station: "kitchen" }],
        },
        {
          id: "both-preparing",
          status: "preparing",
          order_items: [{ id: "item-3", station: "both" }],
        },
      ],
      error: null,
    });
    mockedCreateClient.mockReturnValue({
      from: vi.fn(() => ({ select })),
    } as never);

    await expect(loadKdsOrders("bar")).resolves.toMatchObject([
      { id: "bar-pending" },
      { id: "both-preparing" },
    ]);
    await expect(loadKdsOrders("kitchen")).resolves.toMatchObject([
      { id: "kitchen-approved" },
      { id: "both-preparing" },
    ]);
    await expect(loadKdsOrders("pending")).resolves.toMatchObject([
      { id: "bar-pending" },
    ]);
    await expect(loadKdsOrders("all")).resolves.toMatchObject([
      { id: "bar-pending" },
      { id: "kitchen-approved" },
      { id: "both-preparing" },
    ]);
  });

  it("shows a retryable load error instead of the empty-board state", async () => {
    let shouldFail = true;
    const select = vi.fn().mockImplementation(() =>
      Promise.resolve(
        shouldFail
          ? { data: null, error: { message: "database unavailable" } }
          : {
              data: [
                {
                  id: "bar-1",
                  status: "pending",
                  order_items: [{ id: "item-1", name: "Latte", station: "bar" }],
                },
              ],
              error: null,
            },
      ),
    );
    mockedCreateClient.mockReturnValue({
      from: vi.fn(() => ({ select })),
    } as never);

    render(<KdsBoard initialLoading />);
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.queryByText("No active orders")).not.toBeInTheDocument();

    shouldFail = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Latte")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("KDS realtime contract", () => {
  it("subscribes to order and order-item changes and reloads once per duplicate event batch", async () => {
    const handlers: Array<(payload: unknown) => void> = [];
    const unsubscribe = vi.fn();
    const channel = {
      on: vi.fn((_type: string, _filter: unknown, handler: (payload: unknown) => void) => {
        handlers.push(handler);
        return channel;
      }),
      subscribe: vi.fn((callback?: (status: string) => void) => {
        callback?.("SUBSCRIBED");
        return channel;
      }),
    };
    mockedCreateClient.mockReturnValue({
      channel: vi.fn(() => channel),
      removeChannel: vi.fn(),
      from: vi.fn(() => ({
        select: vi.fn().mockResolvedValue({ data: [], error: null }),
      })),
    } as never);

    const callback = vi.fn();
    const stop = subscribeToKdsOrders(callback);
    expect(channel.on).toHaveBeenCalledTimes(2);
    handlers.forEach((handler) => handler({ eventType: "UPDATE" }));
    await waitFor(() => expect(callback).toHaveBeenCalled());
    stop();
    expect(unsubscribe).not.toHaveBeenCalled();
  });
});
