import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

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
const testsDirectory = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(testsDirectory, "..", "..");
const originalEnv = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  demoMode: process.env.NEXT_PUBLIC_TARAORDER_DEMO,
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
  if (originalEnv.demoMode === undefined) delete process.env.NEXT_PUBLIC_TARAORDER_DEMO;
  else process.env.NEXT_PUBLIC_TARAORDER_DEMO = originalEnv.demoMode;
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

  it("wraps malformed successful JSON as an incomplete response error", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("not-json", { status: 200 }),
    ));

    await expect(submitValidatedOrder({
      table: "Table 4",
      nickname: "Avery",
      paymentMethod: "cash",
      pin: "1234",
      deviceId: "device-1",
      lines: [],
      total: 0,
    })).rejects.toMatchObject({
      name: "OrderSubmissionError",
      message: "The café returned an incomplete order response. Please try again.",
    });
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

  it("loads a live receipt and its database status without direct table reads", async () => {
    window.localStorage.clear();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    const from = vi.fn();
    mockedCreateClient.mockReturnValue({ from } as never);
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      receipt: {
        shopName: "TaraOrder",
        orderNumber: "order-1",
        dateTime: "2026-12-20T00:00:00.000Z",
        nickname: "Avery",
        table: "Table 4",
        total: 9000,
        vibe: "Good vibes",
        lines: [{
          id: "item-1",
          menuItemId: "espresso",
          name: "Espresso",
          quantity: 1,
          unitPrice: 9000,
          selectedModifierIds: [],
          station: "bar",
        }],
      },
      status: "preparing",
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(loadCustomerOrder("order-1")).resolves.toEqual(expect.objectContaining({
      status: "preparing",
      receipt: expect.objectContaining({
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
      }),
    }));
    expect(fetchMock).toHaveBeenCalledWith(
      "https://project.example/functions/v1/customer-order",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          apikey: "publishable-key",
          Authorization: "Bearer publishable-key",
        }),
        body: JSON.stringify({ orderId: "order-1" }),
      }),
    );
    expect(from).not.toHaveBeenCalled();
  });

  it("uses the local demo receipt only when demo mode is enabled and credentials are absent", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const receipt = {
      shopName: "TaraOrder",
      orderNumber: "order-demo",
      dateTime: "",
      nickname: "Avery",
      lines: [],
      total: 100,
      vibe: "Good vibes",
    };
    window.localStorage.setItem("taraorder:last-order", JSON.stringify(receipt));

    await expect(loadCustomerOrder("order-demo")).resolves.toEqual({
      receipt,
      status: "received",
    });
  });

  it("does not use a local demo receipt when Supabase configuration is partial", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    window.localStorage.setItem("taraorder:last-order", JSON.stringify({
      shopName: "TaraOrder",
      orderNumber: "order-demo",
      dateTime: "",
      nickname: "Avery",
      lines: [],
      total: 100,
      vibe: "Good vibes",
    }));

    await expect(loadCustomerOrder("order-demo")).resolves.toBeNull();
  });

  it("does not use a local demo receipt when demo mode is disabled", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "false";
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    window.localStorage.setItem("taraorder:last-order", JSON.stringify({
      shopName: "TaraOrder",
      orderNumber: "order-demo",
      dateTime: "",
      nickname: "Avery",
      lines: [],
      total: 100,
      vibe: "Good vibes",
    }));

    await expect(loadCustomerOrder("order-demo")).resolves.toBeNull();
  });

  it("does not mask a valid not-found response with a local demo receipt", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    window.localStorage.setItem("taraorder:last-order", JSON.stringify({
      shopName: "TaraOrder",
      orderNumber: "order-demo",
      dateTime: "",
      nickname: "Avery",
      lines: [],
      total: 100,
      vibe: "Good vibes",
    }));
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      new Response("{}", { status: 404 }),
    ));

    await expect(loadCustomerOrder("order-demo")).resolves.toBeNull();
  });

  it("does not replace configured Supabase network failures with a local demo receipt", async () => {
    process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    window.localStorage.setItem("taraorder:last-order", JSON.stringify({
      shopName: "TaraOrder",
      orderNumber: "order-demo",
      dateTime: "",
      nickname: "Avery",
      lines: [],
      total: 100,
      vibe: "Good vibes",
    }));
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    await expect(loadCustomerOrder("order-demo")).resolves.toBeNull();
  });

  it.each([401, 403, 503])(
    "does not replace configured Supabase HTTP %i failures with a local demo receipt",
    async (status) => {
      process.env.NEXT_PUBLIC_TARAORDER_DEMO = "true";
      process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
      window.localStorage.setItem("taraorder:last-order", JSON.stringify({
        shopName: "TaraOrder",
        orderNumber: "order-demo",
        dateTime: "",
        nickname: "Avery",
        lines: [],
        total: 100,
        vibe: "Good vibes",
      }));
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
        new Response("{}", { status }),
      ));

      await expect(loadCustomerOrder("order-demo")).resolves.toBeNull();
    },
  );

  it("polls the customer-order function and forwards only status changes", async () => {
    vi.useFakeTimers();
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://project.example";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "publishable-key";
    const makeResponse = (status: string) => new Response(JSON.stringify({
      receipt: {
        shopName: "TaraOrder",
        orderNumber: "order-1",
        dateTime: "",
        nickname: "Avery",
        lines: [],
        total: 0,
        vibe: "Good vibes",
      },
      status,
    }), { status: 200 });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(makeResponse("preparing"))
      .mockResolvedValueOnce(makeResponse("preparing"))
      .mockResolvedValueOnce(makeResponse("ready"));
    vi.stubGlobal("fetch", fetchMock);
    const callback = vi.fn();

    const result = subscribeToOrder("order-1", callback);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4999);
    expect(fetchMock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await vi.advanceTimersByTimeAsync(5000);
    await vi.advanceTimersByTimeAsync(5000);

    expect(callback).toHaveBeenNthCalledWith(1, "preparing");
    expect(callback).toHaveBeenNthCalledWith(2, "ready");
    expect(callback).toHaveBeenCalledTimes(2);
    result();
    vi.useRealTimers();
  });
});

describe("customer order access migration", () => {
  it("only removes broad public order reads and leaves the realtime publication intact", () => {
    const migrationDirectory = join(projectRoot, "supabase", "migrations");
    const migrationFile = readdirSync(migrationDirectory)
      .filter((name) => name.includes("revoke_customer_order_reads"))
      .sort()
      .at(-1);
    expect(migrationFile).toBeTruthy();
    const sql = readFileSync(join(migrationDirectory, migrationFile!), "utf8").toLowerCase();

    expect(sql).toContain("revoke select on table public.orders from anon, authenticated");
    expect(sql).toContain("revoke select on table public.order_items from anon, authenticated");
    expect(sql).toContain('drop policy if exists "public can read orders"');
    expect(sql).toContain('drop policy if exists "public can read order items"');
    expect(sql).not.toMatch(/grant\s+select[\s\S]*?\borders\b/);
    expect(sql).not.toContain("using (true)");
    expect(sql).not.toContain("alter publication");
    const originalMigration = readFileSync(join(
      migrationDirectory,
      "20261220120000_customer_order_read_realtime.sql",
    ), "utf8").toLowerCase();
    expect(originalMigration).not.toMatch(/grant\s+select[\s\S]*?\borders\b/);
    expect(originalMigration).not.toMatch(/create\s+policy[\s\S]*?\borders\b/);
    expect(originalMigration).not.toContain("using (true)");
    expect(originalMigration).toContain("alter publication supabase_realtime add table public.orders");
  });
});
