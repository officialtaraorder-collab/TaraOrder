import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CheckoutSheet } from "@/components/customer/checkout-sheet";
import { LiveStatus } from "@/components/customer/live-status";
import { ThermalReceipt } from "@/components/customer/thermal-receipt";
import type { CartLine } from "@/lib/types";

const line: CartLine = {
  id: "line-1",
  menuItemId: "item-espresso",
  name: "Espresso",
  quantity: 1,
  unitPrice: 9000,
  selectedModifierIds: [],
  station: "bar",
};

describe("checkout flow", () => {
  it("shows a clear retry message and does not complete when live submission fails", async () => {
    vi.useFakeTimers();
    const onPlaceOrder = vi.fn().mockRejectedValue({
      message: "We could not reach the café. Check your connection and try again.",
    });
    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        deviceId="device-123"
        onPlaceOrder={onPlaceOrder}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));
    await act(async () => {
      vi.advanceTimersByTime(1100);
      await Promise.resolve();
    });

    expect(screen.getByText(
      "We could not reach the café. Check your connection and try again.",
    )).toBeTruthy();
    expect(screen.queryByLabelText("Order placed")).toBeNull();
    vi.useRealTimers();
  });
  it("collects nickname, PIN, payment choice, table, and device ID", () => {
    vi.useFakeTimers();
    const onPlaceOrder = vi.fn();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success) =>
          success({
            coords: {
              latitude: 14.5995,
              longitude: 120.9842,
            },
          }),
        ),
      },
    });
    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        deviceId="device-123"
        onClose={() => undefined}
        onPlaceOrder={onPlaceOrder}
      />,
    );

    const nickname = screen.getByLabelText("Nickname");
    fireEvent.change(nickname, { target: { value: "AveryWithLongName" } });
    expect(nickname).toHaveAttribute("maxlength", "15");

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Pay first" }));
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(onPlaceOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        table: "Table 4",
        nickname: "AveryWithLongNa",
        paymentMethod: "pay-first",
        pin: "1234",
        deviceId: "device-123",
      }),
    );
    vi.useRealTimers();
  });

  it("blocks checkout after three pending orders in the real pending-count flow", () => {
    const onPlaceOrder = vi.fn();
    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        pendingCount={3}
        onPlaceOrder={onPlaceOrder}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(
      screen.getByText(
        "You already have 2 pending orders. Please wait 15 minutes before placing another.",
      ),
    ).toBeTruthy();
    expect(onPlaceOrder).not.toHaveBeenCalled();
  });

  it("holds the checkmark for at least 450 ms before completion callbacks", () => {
    vi.useFakeTimers();
    const onPlaceOrder = vi.fn();
    const onComplete = vi.fn();
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((success) =>
          success({
            coords: {
              latitude: 14.5995,
              longitude: 120.9842,
            },
          }),
        ),
      },
    });

    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        geofenceEnabled
        shopLat={14.5995}
        shopLng={120.9842}
        radiusMeters={100}
        onPlaceOrder={onPlaceOrder}
        onComplete={onComplete}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    act(() => {
      vi.advanceTimersByTime(649);
    });
    expect(screen.queryByLabelText("Order placed")).toBeNull();
    expect(onPlaceOrder).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.getByLabelText("Order placed")).toBeTruthy();
    expect(onPlaceOrder).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(449);
    });
    expect(onComplete).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(onPlaceOrder).toHaveBeenCalledTimes(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("blocks checkout when geolocation is denied and shows a clear message", () => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: {
        getCurrentPosition: vi.fn((_success, error) =>
          error({
            code: 1,
            message: "Permission denied",
          }),
        ),
      },
    });
    const onPlaceOrder = vi.fn();

    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        geofenceEnabled
        shopLat={14.5995}
        shopLng={120.9842}
        radiusMeters={100}
        onPlaceOrder={onPlaceOrder}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(
      screen.getByText(
        "Location access is needed to place an order. Allow location access and try again.",
      ),
    ).toBeTruthy();
    expect(onPlaceOrder).not.toHaveBeenCalled();
  });

  it("blocks checkout when geolocation is unavailable", () => {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: undefined,
    });
    const onPlaceOrder = vi.fn();

    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        geofenceEnabled
        shopLat={14.5995}
        shopLng={120.9842}
        radiusMeters={100}
        onPlaceOrder={onPlaceOrder}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(
      screen.getByText(
        "Location access is needed to place an order. Allow location access and try again.",
      ),
    ).toBeTruthy();
    expect(onPlaceOrder).not.toHaveBeenCalled();
  });

  it("shows exact geofence copy outside the cafe radius", () => {
    render(
      <CheckoutSheet
        open
        demoMode
        lines={[line]}
        table="Table 4"
        outsideRadius
        onClose={() => undefined}
        onPlaceOrder={() => undefined}
      />,
    );

    expect(
      screen.getByText(
        "Looks like you're not at the café yet. Head over to place your order.",
      ),
    ).toBeTruthy();
  });

  it("blocks non-demo checkout when Turnstile is not configured", () => {
    const onPlaceOrder = vi.fn();
    render(
      <CheckoutSheet
        open
        demoMode={false}
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        onPlaceOrder={onPlaceOrder}
      />,
    );

    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Human verification is not configured. Please contact the café.",
    );
    expect(onPlaceOrder).not.toHaveBeenCalled();
  });

  it("requires a real Turnstile token and submits the token returned by the widget", () => {
    vi.useFakeTimers();
    const turnstileOptions: {
      sitekey?: string;
      callback?: (token: string) => void;
    } = {};
    Object.defineProperty(window, "turnstile", {
      configurable: true,
      value: {
        render: (_container: HTMLElement, options: typeof turnstileOptions) => {
          Object.assign(turnstileOptions, options);
          return "widget-id";
        },
        remove: vi.fn(),
      },
    });
    const onPlaceOrder = vi.fn();
    const { unmount } = render(
      <CheckoutSheet
        open
        demoMode={false}
        turnstileSiteKey="public-site-key"
        lines={[line]}
        table="Table 4"
        signedTableToken="signed-token"
        onPlaceOrder={onPlaceOrder}
      />,
    );

    expect(screen.getByLabelText("Cloudflare Turnstile widget")).toBeTruthy();
    expect(turnstileOptions.sitekey).toBe("public-site-key");
    fireEvent.change(screen.getByLabelText("Daily PIN"), {
      target: { value: "1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Complete the human verification before placing your order.",
    );
    expect(onPlaceOrder).not.toHaveBeenCalled();

    act(() => {
      turnstileOptions.callback?.("real-cloudflare-token");
    });
    fireEvent.click(screen.getByRole("button", { name: /place order/i }));
    act(() => {
      vi.advanceTimersByTime(1100);
    });

    expect(onPlaceOrder).toHaveBeenCalledWith(
      expect.objectContaining({ turnstileToken: "real-cloudflare-token" }),
    );
    unmount();
    vi.useRealTimers();
    delete (window as Window & { turnstile?: unknown }).turnstile;
  });

  it("renders and advances live status stages", () => {
    const { rerender } = render(<LiveStatus status="received" />);
    expect(screen.getByText("Received")).toBeTruthy();
    rerender(<LiveStatus status="preparing" />);
    expect(screen.getByText("Preparing")).toBeTruthy();
    rerender(<LiveStatus status="ready" />);
    expect(screen.getByText("Ready for Pickup")).toBeTruthy();
  });

  it("renders a thermal receipt", () => {
    render(
      <ThermalReceipt
        orderNumber="A-104"
        table="Table 4"
        nickname="Avery"
        lines={[line]}
        total={9000}
      />,
    );
    expect(screen.getByText("A-104")).toBeTruthy();
    expect(screen.getByText("Espresso")).toBeTruthy();
  });
});
