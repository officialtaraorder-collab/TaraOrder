"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Check, LoaderCircle, ShieldCheck } from "lucide-react";
import type { CartLine } from "@/lib/types";
import { formatPrice } from "@/lib/types";
import {
  createOrderRequest,
  LOCATION_ACCESS_REQUIRED_COPY,
  OUTSIDE_CAFE_COPY,
  validateDistance,
  validatePendingDeviceLimit,
  validateSignedTableToken,
  validateDailyPin,
  type CheckoutRequest,
  type PaymentMethod,
} from "@/lib/order-validation";

interface TurnstileOptions {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
}

interface TurnstileApi {
  render: (container: HTMLElement, options: TurnstileOptions) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

interface CheckoutSheetProps {
  open?: boolean;
  isOpen?: boolean;
  lines?: readonly CartLine[];
  cart?: readonly CartLine[];
  table?: string | number;
  tableNumber?: string | number;
  signedTableToken?: string;
  signedQrToken?: string;
  qrToken?: string;
  deviceId?: string;
  pendingCount?: number;
  pendingLimit?: number;
  pendingMinutes?: number;
  turnstileSiteKey?: string;
  demoMode?: boolean;
  outsideRadius?: boolean;
  geofenceEnabled?: boolean;
  shopLat?: number;
  shopLng?: number;
  radiusMeters?: number;
  onClose?: () => void;
  onDismiss?: () => void;
  onPlaceOrder?: (request: CheckoutRequest) => void;
  onCheckout?: (request: CheckoutRequest) => void;
  onSubmit?: (request: CheckoutRequest) => void;
  onComplete?: (request: CheckoutRequest) => void;
  onPlaceOrderAsync?: (request: CheckoutRequest) => void | Promise<void>;
  onCompleteAsync?: (request: CheckoutRequest) => void | Promise<void>;
}

function getDeviceId(existing?: string): string {
  if (existing) return existing;
  if (typeof window === "undefined") return "device-local";
  const key = "taraorder-device-id";
  const saved = window.localStorage.getItem(key);
  if (saved) return saved;
  const generated =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `device-${Date.now()}`;
  window.localStorage.setItem(key, generated);
  return generated;
}

export function CheckoutSheet({
  open,
  isOpen,
  lines,
  cart,
  table,
  tableNumber,
  signedTableToken,
  signedQrToken,
  qrToken,
  deviceId,
  pendingCount = 0,
  pendingLimit = 2,
  pendingMinutes = 15,
  turnstileSiteKey,
  demoMode: demoModeProp,
  outsideRadius,
  geofenceEnabled = false,
  shopLat,
  shopLng,
  radiusMeters,
  onClose,
  onDismiss,
  onPlaceOrder,
  onCheckout,
  onSubmit,
  onComplete,
  onPlaceOrderAsync,
  onCompleteAsync,
}: CheckoutSheetProps) {
  const visible = open ?? isOpen ?? false;
  const resolvedLines = lines ?? cart ?? [];
  const resolvedTable =
    table ?? tableNumber ?? "Table from signed QR";
  const resolvedToken =
    signedTableToken ?? signedQrToken ?? qrToken;
  const demoMode =
    demoModeProp ?? process.env.NEXT_PUBLIC_TARAORDER_DEMO === "true";
  const siteKey = turnstileSiteKey?.trim();
  const [nickname, setNickname] = useState("");
  const [pin, setPin] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("cash");
  const [turnstileToken, setTurnstileToken] = useState<string>();
  const [locationMessage, setLocationMessage] = useState(() =>
    outsideRadius
      ? OUTSIDE_CAFE_COPY
      : !validatePendingDeviceLimit(pendingCount, pendingLimit)
        ? `You already have ${pendingLimit} pending orders. Please wait ${pendingMinutes} minutes before placing another.`
        : "",
  );
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState(false);
  const turnstileContainer = useRef<HTMLDivElement>(null);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkmarkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeSheet = onClose ?? onDismiss ?? (() => undefined);

  useEffect(() => {
    return () => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (checkmarkTimer.current) clearTimeout(checkmarkTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!visible || demoMode || !siteKey || !turnstileContainer.current) return;

    let active = true;
    let widgetId: string | undefined;
    let script: HTMLScriptElement | null = null;
    const renderWidget = () => {
      const turnstile = window.turnstile;
      if (!active || !turnstile || !turnstileContainer.current) return;
      widgetId = turnstile.render(turnstileContainer.current, {
        sitekey: siteKey,
        callback: (token) => {
          if (!active) return;
          setTurnstileToken(token);
          setLocationMessage("");
        },
        "expired-callback": () => {
          if (!active) return;
          setTurnstileToken(undefined);
          setLocationMessage("Human verification expired. Please complete it again.");
        },
        "error-callback": () => {
          if (!active) return;
          setTurnstileToken(undefined);
          setLocationMessage("Human verification could not be completed. Please try again.");
        },
      });
    };
    const handleScriptError = () => {
      if (active) {
        setLocationMessage("Human verification could not be loaded. Please try again.");
      }
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      script = document.getElementById(
        "cloudflare-turnstile-script",
      ) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.id = "cloudflare-turnstile-script";
        script.src =
          "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        script.async = true;
        script.defer = true;
      }
      script.addEventListener("load", renderWidget);
      script.addEventListener("error", handleScriptError);
      if (!script.isConnected) document.head.appendChild(script);
    }

    return () => {
      active = false;
      script?.removeEventListener("load", renderWidget);
      script?.removeEventListener("error", handleScriptError);
      if (widgetId) window.turnstile?.remove(widgetId);
    };
  }, [demoMode, siteKey, visible]);

  if (!visible) return null;

  const total = resolvedLines.reduce(
    (sum, line) => sum + line.unitPrice * line.quantity,
    0,
  );

  function placeOrder() {
    if (placing || placed) return;
    if (outsideRadius) {
      setLocationMessage(OUTSIDE_CAFE_COPY);
      return;
    }
    if (!validatePendingDeviceLimit(pendingCount, pendingLimit)) {
      setLocationMessage(
        `You already have ${pendingLimit} pending orders. Please wait ${pendingMinutes} minutes before placing another.`,
      );
      return;
    }
    if (!validateSignedTableToken(resolvedToken)) {
      setLocationMessage("A signed table QR is required to place this order.");
      return;
    }
    if (!validateDailyPin(pin)) {
      setLocationMessage("Enter the daily PIN to place this order.");
      return;
    }
    if (!demoMode && !siteKey) {
      setLocationMessage(
        "Human verification is not configured. Please contact the café.",
      );
      return;
    }
    if (!demoMode && !turnstileToken) {
      setLocationMessage(
        "Complete the human verification before placing your order.",
      );
      return;
    }

    const finish = (gpsLat?: number, gpsLng?: number) => {
      if (
        geofenceEnabled &&
        typeof gpsLat === "number" &&
        typeof gpsLng === "number" &&
        typeof shopLat === "number" &&
        typeof shopLng === "number" &&
        typeof radiusMeters === "number" &&
        !validateDistance(
          gpsLat,
          gpsLng,
          shopLat,
          shopLng,
          radiusMeters,
        )
      ) {
        setLocationMessage(OUTSIDE_CAFE_COPY);
        return;
      }
      if (outsideRadius) {
        setLocationMessage(OUTSIDE_CAFE_COPY);
        return;
      }

      const request = createOrderRequest({
        table: resolvedTable,
        nickname,
        paymentMethod,
        pin,
        deviceId: getDeviceId(deviceId),
        lines: resolvedLines,
        total,
        gpsLat,
        gpsLng,
        signedTableToken: resolvedToken,
        turnstileToken: demoMode ? "demo-mode-token" : turnstileToken,
      });

      setPlacing(true);
      settleTimer.current = setTimeout(() => {
        setPlacing(false);
        setPlaced(true);
        checkmarkTimer.current = setTimeout(async () => {
          try {
            const submission = onPlaceOrderAsync?.(request) ??
              onPlaceOrder?.(request);
            if (submission instanceof Promise) {
              await submission;
            }
            await (onCompleteAsync?.(request) ?? onComplete?.(request));
            onCheckout?.(request);
            onSubmit?.(request);
          } catch (error) {
            setPlaced(false);
            setPlacing(false);
            setLocationMessage(
              error instanceof Error
                ? error.message
                : typeof error === "object" &&
                    error !== null &&
                    "message" in error &&
                    typeof (error as { message?: unknown }).message === "string"
                  ? (error as { message: string }).message
                  : "The order could not be submitted. Please try again.",
            );
          }
        }, 450);
      }, 650);
    };

    if (!geofenceEnabled) {
      finish();
    } else if (typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        navigator.geolocation.getCurrentPosition(
          (position) =>
            finish(position.coords.latitude, position.coords.longitude),
          () => setLocationMessage(LOCATION_ACCESS_REQUIRED_COPY),
          { enableHighAccuracy: true, timeout: 8000 },
        );
      } catch {
        setLocationMessage(LOCATION_ACCESS_REQUIRED_COPY);
      }
    } else {
      setLocationMessage(LOCATION_ACCESS_REQUIRED_COPY);
    }
  }

  return (
    <motion.div
      role="presentation"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 70,
        background: "rgba(20,20,19,0.34)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSheet();
      }}
    >
      <motion.section
        role="dialog"
        aria-modal="true"
        aria-label="Checkout"
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.12}
        onDragEnd={(_, info) => {
          if (info.offset.y > 120 || info.velocity.y > 600) closeSheet();
        }}
        initial={{ y: "100%" }}
        animate={{ y: 0 }}
        transition={{ type: "spring", damping: 28, stiffness: 320 }}
        style={{
          width: "min(720px, 100%)",
          maxHeight: "88vh",
          overflowY: "auto",
          borderRadius: "24px 24px 0 0",
          background: "var(--background)",
          border: "1px solid var(--border)",
          borderBottom: 0,
          padding: "12px 24px calc(24px + env(safe-area-inset-bottom))",
        }}
      >
        <div
          aria-hidden="true"
          style={{
            width: 44,
            height: 5,
            borderRadius: 3,
            background: "var(--border)",
            margin: "0 auto 12px",
          }}
        />

        {placed ? (
          <motion.div
            aria-label="Order placed"
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{
              minHeight: 220,
              display: "grid",
              placeItems: "center",
              textAlign: "center",
            }}
          >
            <motion.div
              initial={{ scale: 0.5, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              style={{
                width: 82,
                height: 82,
                borderRadius: "50%",
                display: "grid",
                placeItems: "center",
                background: "#d97757",
                color: "white",
                boxShadow: "0 12px 28px rgba(217,119,87,0.28)",
              }}
            >
              <Check size={42} strokeWidth={2.4} />
            </motion.div>
          </motion.div>
        ) : (
          <>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <h2 style={{ margin: "4px 0 16px", fontSize: 22 }}>Checkout</h2>
              <span
                style={{
                  border: "1px solid var(--border)",
                  borderRadius: 999,
                  padding: "7px 10px",
                  fontWeight: 800,
                  fontSize: 13,
                }}
              >
                {resolvedTable}
              </span>
            </div>

            <label
              htmlFor="checkout-nickname"
              style={{ display: "grid", gap: 6 }}
            >
              <span style={{ fontWeight: 700 }}>Nickname</span>
              <input
                id="checkout-nickname"
                aria-label="Nickname"
                maxLength={15}
                value={nickname}
                onChange={(event) =>
                  setNickname(event.target.value.slice(0, 15))
                }
                placeholder="What should we call you?"
                style={{
                  height: 48,
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  padding: "0 12px",
                }}
              />
            </label>

            <label
              htmlFor="checkout-pin"
              style={{ display: "grid", gap: 6, marginTop: 14 }}
            >
              <span style={{ fontWeight: 700 }}>Daily PIN</span>
              <input
                id="checkout-pin"
                aria-label="Daily PIN"
                inputMode="numeric"
                type="password"
                maxLength={8}
                value={pin}
                onChange={(event) =>
                  setPin(event.target.value.replace(/\D/g, "").slice(0, 8))
                }
                placeholder="Enter today’s PIN"
                style={{
                  height: 48,
                  borderRadius: 12,
                  border: "1px solid var(--border)",
                  background: "var(--surface)",
                  color: "var(--text)",
                  padding: "0 12px",
                }}
              />
            </label>

            <fieldset
              style={{
                border: 0,
                margin: "14px 0 0",
                padding: 0,
              }}
            >
              <legend style={{ fontWeight: 700, marginBottom: 8 }}>
                Payment
              </legend>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                {(["cash", "pay-first"] as const).map((method) => (
                  <button
                    key={method}
                    type="button"
                    aria-pressed={paymentMethod === method}
                    onClick={() => setPaymentMethod(method)}
                    style={{
                      height: 48,
                      borderRadius: 12,
                      border:
                        paymentMethod === method
                          ? "2px solid var(--accent)"
                          : "1px solid var(--border)",
                      background:
                        paymentMethod === method
                          ? "rgba(62,39,35,0.08)"
                          : "var(--surface)",
                      color: "var(--text)",
                      fontWeight: 800,
                    }}
                  >
                    {method === "cash" ? "Cash" : "Pay first"}
                  </button>
                ))}
              </div>
            </fieldset>

            <div
              aria-label="Human verification"
              style={{
                width: "100%",
                minHeight: 58,
                marginTop: 14,
                borderRadius: 12,
                border: "1px solid var(--border)",
                background: "var(--surface)",
                color: "var(--text)",
                display: "flex",
                alignItems: "center",
                gap: 10,
                padding: "10px 12px",
                textAlign: "left",
              }}
            >
              <ShieldCheck size={22} color="var(--muted)" />
              <span>
                <strong style={{ display: "block" }}>Human verification</strong>
                <small style={{ color: "var(--muted)" }}>
                  {demoMode
                    ? "Skipped in explicit demo mode"
                    : siteKey
                      ? "Complete the Cloudflare Turnstile check"
                      : "Human verification is not configured. Please contact the café."}
                </small>
              </span>
              {demoMode || !siteKey ? null : (
                <div
                  ref={turnstileContainer}
                  aria-label="Cloudflare Turnstile widget"
                  style={{ marginLeft: "auto", minWidth: 240 }}
                />
              )}
            </div>

            {locationMessage ? (
              <p
                role="alert"
                style={{
                  margin: "12px 0 0",
                  borderRadius: 10,
                  background: "rgba(217,119,87,0.10)",
                  color: "var(--text)",
                  padding: "10px 12px",
                  lineHeight: 1.4,
                }}
              >
                {locationMessage}
              </p>
            ) : null}

            <button
              type="button"
              aria-label={placed ? "Placed" : placing ? "Placing order" : "Place order"}
              disabled={placing || resolvedLines.length === 0}
              onClick={placeOrder}
              style={{
                width: "100%",
                height: 54,
                marginTop: 16,
                border: 0,
                borderRadius: 27,
                background:
                  placing
                    ? "var(--surface)"
                    : resolvedLines.length === 0
                      ? "var(--muted)"
                      : "var(--accent)",
                color: placing ? "var(--text)" : "white",
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              {placing ? (
                <>
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Number.POSITIVE_INFINITY, duration: 0.8, ease: "linear" }}
                    style={{ display: "inline-flex" }}
                  >
                    <LoaderCircle size={20} />
                  </motion.span>
                  Placing order
                </>
              ) : (
                `Place order · ${formatPrice(total)}`
              )}
            </button>
          </>
        )}
      </motion.section>
    </motion.div>
  );
}

export default CheckoutSheet;
