import type { CartLine, CentAmount } from "@/lib/types";

export interface SerializedCheckoutLine {
  menuItemId: string;
  quantity: number;
  selectedModifierIds: string[];
}

export const OUTSIDE_CAFE_COPY =
  "Looks like you're not at the café yet. Head over to place your order.";

export const PENDING_DEVICE_LIMIT_COPY =
  "You already have 2 pending orders. Please wait 15 minutes before placing another.";

export const LOCATION_ACCESS_REQUIRED_COPY =
  "Location access is needed to place an order. Allow location access and try again.";

export type PaymentMethod = "cash" | "pay-first";

export interface CheckoutRequest {
  table: string;
  nickname: string;
  paymentMethod: PaymentMethod;
  pin: string;
  deviceId: string;
  lines?: readonly SerializedCheckoutLine[];
  total?: CentAmount;
  gpsLat?: number;
  gpsLng?: number;
  signedTableToken?: string;
  turnstileToken?: string;
}

export interface CreateOrderRequestInput {
  table: string | number;
  nickname: string;
  paymentMethod: PaymentMethod;
  pin: string;
  deviceId: string;
  lines?: readonly CartLine[];
  total?: CentAmount;
  gpsLat?: number;
  gpsLng?: number;
  signedTableToken?: string;
  turnstileToken?: string;
}

export function isIntegerCentAmount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

export function validateSignedQrToken(token?: string): boolean {
  return validateSignedTableToken(token);
}

export function validateOrderTotal(
  clientTotal: number,
  serverTotal: number,
): boolean {
  return (
    isIntegerCentAmount(clientTotal) &&
    isIntegerCentAmount(serverTotal) &&
    clientTotal === serverTotal
  );
}

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function validateDistance(
  lat: number,
  lng: number,
  shopLat: number,
  shopLng: number,
  radiusMeters: number,
): boolean {
  if (![lat, lng, shopLat, shopLng, radiusMeters].every(Number.isFinite)) {
    return false;
  }

  const earthRadiusMeters = 6_371_000;
  const latitudeDelta = toRadians(shopLat - lat);
  const longitudeDelta = toRadians(shopLng - lng);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(lat)) *
      Math.cos(toRadians(shopLat)) *
      Math.sin(longitudeDelta / 2) ** 2;
  const distance = 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return distance <= radiusMeters;
}

export function validatePendingDeviceLimit(
  pendingCount: number,
  pendingLimit = 2,
): boolean {
  return (
    Number.isFinite(pendingCount) &&
    Number.isFinite(pendingLimit) &&
    pendingLimit >= 1 &&
    pendingCount < pendingLimit
  );
}

export function validateSignedTableToken(token?: string): boolean {
  return typeof token === "string" && token.trim().length > 0;
}

export function validateDailyPin(pin?: string): boolean {
  return typeof pin === "string" && /^\d{4,8}$/.test(pin);
}

export function validateNickname(nickname?: string): boolean {
  return (
    typeof nickname === "string" &&
    nickname.trim().length > 0 &&
    nickname.length <= 15
  );
}

export function validateTurnstileToken(token?: string): boolean {
  return typeof token === "string" && token.trim().length > 0;
}

export function createOrderRequest(
  input: CreateOrderRequestInput,
): CheckoutRequest;
export function createOrderRequest(
  table: string | number,
  nickname: string,
  paymentMethod: PaymentMethod,
  pin: string,
  deviceId: string,
  lines?: readonly CartLine[],
  total?: number,
): CheckoutRequest;
export function createOrderRequest(
  inputOrTable: CreateOrderRequestInput | string | number,
  nickname?: string,
  paymentMethod?: PaymentMethod,
  pin?: string,
  deviceId?: string,
  lines?: readonly CartLine[],
  total?: number,
): CheckoutRequest {
  const input =
    typeof inputOrTable === "object"
      ? inputOrTable
      : {
          table: inputOrTable,
          nickname: nickname ?? "",
          paymentMethod: paymentMethod ?? "cash",
          pin: pin ?? "",
          deviceId: deviceId ?? "",
          lines,
          total,
        };

  const serializedLines = input.lines?.map((line) => ({
    menuItemId: line.menuItemId,
    quantity: line.quantity,
    selectedModifierIds: [...line.selectedModifierIds],
  }));

  let computedTotalCents: CentAmount | undefined;
  if (input.lines) {
    computedTotalCents = 0;
    for (const line of input.lines) {
      if (
        !Number.isInteger(line.quantity) ||
        line.quantity < 1 ||
        line.quantity > 99 ||
        !isIntegerCentAmount(line.unitPrice)
      ) {
        throw new RangeError("Cart line must contain integer-cent unit prices");
      }
      const lineTotalCents = line.unitPrice * line.quantity;
      if (!Number.isSafeInteger(lineTotalCents)) {
        throw new RangeError("Client line total must be integer cents");
      }
      if (!Number.isSafeInteger(computedTotalCents + lineTotalCents)) {
        throw new RangeError("Client total must be integer cents");
      }
      computedTotalCents += lineTotalCents;
    }
  }

  if (typeof input.total === "number") {
    if (!isIntegerCentAmount(input.total)) {
      throw new RangeError("Client total must be integer cents");
    }
    if (
      typeof computedTotalCents === "number" &&
      input.total !== computedTotalCents
    ) {
      throw new RangeError("Client total does not match cart line cents");
    }
  }
  const resolvedTotalCents =
    typeof computedTotalCents === "number"
      ? computedTotalCents
      : input.total;

  return {
    table: String(input.table),
    nickname: input.nickname.slice(0, 15),
    paymentMethod: input.paymentMethod,
    pin: input.pin,
    deviceId: input.deviceId,
    ...(serializedLines ? { lines: serializedLines } : {}),
    ...(typeof resolvedTotalCents === "number"
      ? (() => {
          if (!isIntegerCentAmount(resolvedTotalCents)) {
            throw new RangeError("Client total must be integer cents");
          }
          return { total: resolvedTotalCents };
        })()
      : {}),
    ...(typeof input.gpsLat === "number" ? { gpsLat: input.gpsLat } : {}),
    ...(typeof input.gpsLng === "number" ? { gpsLng: input.gpsLng } : {}),
    ...(input.signedTableToken
      ? { signedTableToken: input.signedTableToken }
      : {}),
    ...(input.turnstileToken
      ? { turnstileToken: input.turnstileToken }
      : {}),
  };
}
