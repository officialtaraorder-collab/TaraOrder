import { afterEach, describe, expect, it, vi } from "vitest";

import {
  submitValidatedOrder,
  loadCustomerOrder,
} from "@/lib/supabase/orders";
import { subscribeToOrder } from "@/lib/supabase/realtime";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

vi.mock("@/lib/supabase/client", () => ({
  createBrowserSupabaseClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createBrowserSupabaseClient);
const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalEnv.url === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalEnv.url;
  if (originalEnv.publishableKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalEnv.publishableKey;
  if (originalEnv.anonKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = originalEnv.anonKey;
});

describe("live checkout", () => {
  it("invokes validate-order with the exact checkout payload", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: "order-1", status: "pending", totalCents: 9000 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const request = {
      table: "Table 4",
      nickname: "Avery",
      paymentMethod: "cash" as const,
      pin: "1234",
      deviceId: "device-1",
      lines: [{ menuItemId: "espresso", quantity: 1, selectedModifierIds: [] }],
      total: 9000,
      signedTableToken: "signed-token",
      turnstileToken: "turnstile-token",
    };

    await expect(submitValidatedOrder(request)).resolves.toEqual({
      id: "order-1",
      status: "pending",
      totalCents: 9000,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://project.example/functions/v1/validate-order",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          apikey: "publishable-key",
          Authorization: "Bearer publishable-key",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify(request),
      }),
    );
  });

  it.each([
    [403, "This table or verification could not be confirmed. Please refresh the QR and try again."],
    [429, "You already have too many pending orders. Please wait a few minutes, then try again."],
    [500, "The café is temporarily unable to accept orders. Please try again shortly."],
  ])("maps HTTP %i to a clear non-hostile error", async (status, message) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));

    await expect(submitValidatedOrder({
      table: "Table 4",
      nickname: "Avery",
      paymentMethod: "cash",
      pin: "1234",
      deviceId: "device-1",
      lines: [],
      total: 0,
    })).rejects.toMatchObject({ message });
  });

  it("maps network failures to a clear retry message", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await expect(submitValidatedOrder({
      table: "Table 4",
      nickname: "Avery",
      paymentMethod: "cash",
      pin: "1234",
      deviceId: "device-1",
      lines: [],
      total: 0,
    })).rejects.toMatchObject({
      message: "We could not reach the café. Check your connection and try again.",
    });
  });

  it("recovers a live receipt when local storage is empty", async () => {
    window.localStorage.clear();
    mockedCreateClient.mockReturnValue({
      from(table: string) {
        if (table === "orders") {
          return {
            select() {
              return {
                eq() {
                  return {
                    maybeSingle: () => Promise.resolve({
                      data: {
                        id: "order-1",
                        table_name: "Table 4",
                        nickname: "Avery",
                        status: "preparing",
                        total_cents: 9000,
                        created_at: "2026-12-20T00:00:00.000Z",
                      },
                      error: null,
                    }),
                  };
                },
              };
            },
          };
        }
        return {
          select() {
            return {
              eq: () => Promise.resolve({
                data: [{
                  id: "item-1",
                  menu_item_id: "espresso",
                  quantity: 1,
                  unit_price_cents: 9000,
                  line_total_cents: 9000,
                  station: "bar",
                  selected_modifier_ids: [],
                  selected_modifiers: [],
                  menu_items: { name: "Espresso" },
                }],
                error: null,
              }),
            };
          },
        };
      },
    } as never);

    await expect(loadCustomerOrder("order-1")).resolves.toEqual(expect.objectContaining({
      orderNumber: "order-1",
      nickname: "Avery",
      table: "Table 4",
      total: 9000,
      lines: [expect.objectContaining({
        menuItemId: "espresso",
        name: "Espresso",
        quantity: 1,
        unitPrice: 9000,
      })],
    }));
  });

  it("subscribes to live status and forwards one reconciliation per status change", () => {
    let postgresCallback: ((payload: { new: Record<string, unknown> }) => void) | undefined;
    const unsubscribe = vi.fn();
    const channel = {
      on: vi.fn((_event, _config, callback) => {
        postgresCallback = callback;
        return channel;
      }),
      subscribe: vi.fn(() => channel),
      unsubscribe,
    };
    mockedCreateClient.mockReturnValue({
      channel: vi.fn(() => channel),
    } as never);
    const callback = vi.fn();

    const result = subscribeToOrder("order-1", callback);
    postgresCallback?.({ new: { id: "order-1", status: "pending", updated_at: "1" } });
    postgresCallback?.({ new: { id: "order-1", status: "pending", updated_at: "2" } });
    postgresCallback?.({ new: { id: "order-1", status: "preparing", updated_at: "3" } });

    expect(callback).toHaveBeenNthCalledWith(1, "received");
    expect(callback).toHaveBeenNthCalledWith(2, "preparing");
    expect(callback).toHaveBeenCalledTimes(2);
    result();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });
});
