import { describe, expect, it } from "vitest";

import {
  OUTSIDE_CAFE_COPY,
  PENDING_DEVICE_LIMIT_COPY,
  validateDistance,
  validatePendingDeviceLimit,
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
});
