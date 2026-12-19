import { describe, expect, it } from "vitest";

import {
  OUTSIDE_CAFE_COPY,
  PENDING_DEVICE_LIMIT_COPY,
  validateDistance,
  validateNickname,
  validatePendingDeviceLimit,
  validateTurnstileToken,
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
    expect(validatePendingDeviceLimit(2)).toBe(true);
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
});
