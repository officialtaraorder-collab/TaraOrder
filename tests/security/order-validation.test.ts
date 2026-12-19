import { describe, expect, it } from "vitest";

import {
  OUTSIDE_CAFE_COPY,
  PENDING_DEVICE_LIMIT_COPY,
  validateDistance,
  validateNickname,
  validatePendingDeviceLimit,
  validateTurnstileToken,
  validateOrderTotal,
  isIntegerCentAmount,
  createOrderRequest,
} from "@/lib/order-validation";

describe("order validation", () => {
  it("accepts coordinates inside the configured radius", () => {
    expect(validateDistance(14.5995, 120.9842, 14.5995, 120.9842, 100)).toBe(true);
  });

  it("shows the exact outside-radius copy", () => {
    expect(validateDistance(14.6095, 120.9942, 14.5995, 120.9842, 100)).toBe(false);
    expect(OUTSIDE_CAFE_COPY).toBe(
      "Looks like you're not at the café yet. Head over to place your order.",
    );
  });

  it("allows at most two pending device orders", () => {
    expect(validatePendingDeviceLimit(1)).toBe(true);
    expect(validatePendingDeviceLimit(2)).toBe(false);
    expect(validatePendingDeviceLimit(3)).toBe(false);
  });

  it("provides a non-hostile pending-device limit message", () => {
    expect(PENDING_DEVICE_LIMIT_COPY).toContain("2");
    expect(PENDING_DEVICE_LIMIT_COPY).toContain("15 minutes");
  });

  it("limits nicknames to 15 characters", () => {
    expect(validateNickname("Maria")).toBe(true);
    expect(validateNickname("123456789012345")).toBe(true);
    expect(validateNickname("1234567890123456")).toBe(false);
    expect(validateNickname("   ")).toBe(false);
  });

  it("requires a Turnstile token for checkout", () => {
    expect(validateTurnstileToken("turnstile-response")).toBe(true);
    expect(validateTurnstileToken("")).toBe(false);
  });

  it("requires integer client cents and rejects fractional cent totals", () => {
    expect(isIntegerCentAmount(1000)).toBe(true);
    expect(isIntegerCentAmount(10.001)).toBe(false);
    expect(validateOrderTotal(10.001, 1000)).toBe(false);
    expect(validateOrderTotal(1000, 1000)).toBe(true);
    expect(() =>
      createOrderRequest({
        table: "12",
        nickname: "Maria",
        paymentMethod: "cash",
        pin: "1234",
        deviceId: "device-1",
        lines: [],
        total: 10.001,
      }),
    ).toThrow("integer cents");
  });

  it("serializes checkout lines with only the server contract fields", () => {
    const request = createOrderRequest({
      table: "12",
      nickname: "Maria",
      paymentMethod: "cash",
      pin: "1234",
      deviceId: "device-1",
      lines: [
        {
          id: "line-1",
          menuItemId: "item-1",
          name: "Coffee",
          quantity: 2,
          unitPrice: 18000,
          selectedModifierIds: ["modifier-1"],
          station: "bar",
        },
      ],
      total: 36000,
      gpsLat: 14.5995,
      gpsLng: 120.9842,
      signedTableToken: "table.token",
      turnstileToken: "turnstile",
    });

    expect(request.lines).toEqual([
      {
        menuItemId: "item-1",
        quantity: 2,
        selectedModifierIds: ["modifier-1"],
      },
    ]);
    expect(request.total).toBe(36000);
  });

  it("rejects cart totals that do not exactly match derived cent totals", () => {
    expect(() =>
      createOrderRequest({
        table: "12",
        nickname: "Maria",
        paymentMethod: "cash",
        pin: "1234",
        deviceId: "device-1",
        lines: [
          {
            id: "line-1",
            menuItemId: "item-1",
            name: "Coffee",
            quantity: 2,
            unitPrice: 18000,
            selectedModifierIds: [],
            station: "bar",
          },
        ],
        total: 35999,
      }),
    ).toThrow("does not match cart line cents");
  });
});
