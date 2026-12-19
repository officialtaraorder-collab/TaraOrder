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
  unitPrice: 90,
  selectedModifierIds: [],
  station: "bar",
};

describe("checkout flow", () => {
  it("collects nickname, PIN, payment choice, table, and device ID", () => {
    vi.useFakeTimers();
    const onPlaceOrder = vi.fn();
    render(
      <CheckoutSheet
        open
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
      vi.advanceTimersByTime(650);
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

  it("shows exact geofence copy outside the cafe radius", () => {
    render(
      <CheckoutSheet
        open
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
        total={90}
      />,
    );
    expect(screen.getByText("A-104")).toBeTruthy();
    expect(screen.getByText("Espresso")).toBeTruthy();
  });
});
