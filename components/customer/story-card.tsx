"use client";

import { forwardRef } from "react";
import type { CartLine } from "@/lib/types";
import { formatPrice } from "@/lib/types";

export type StoryTemplate =
  | "minimal"
  | "bold"
  | "photo"
  | "minimal-receipt"
  | "bold-mono"
  | "photo-watermark";

export interface StoryCardProps {
  shopName?: string;
  orderNumber?: string;
  orderId?: string;
  dateTime?: string | Date;
  date?: string | Date;
  createdAt?: string | Date;
  timestamp?: string | Date;
  nickname?: string;
  lines?: readonly CartLine[];
  items?: readonly CartLine[];
  cart?: readonly CartLine[];
  vibe?: string;
  vibeBadge?: string;
  template?: StoryTemplate;
  variant?: StoryTemplate;
  photoUrl?: string;
  imageUrl?: string;
  total?: number;
  grandTotal?: number;
  className?: string;
}

function normalizeTemplate(template?: StoryTemplate): "minimal" | "bold" | "photo" {
  if (template === "bold" || template === "bold-mono") return "bold";
  if (template === "photo" || template === "photo-watermark") return "photo";
  return "minimal";
}

function formatDateTime(value?: string | Date) {
  if (!value) return "Order date unavailable";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-PH", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export const StoryCard = forwardRef<HTMLElement, StoryCardProps>(
  function StoryCard(
    {
      shopName = "TaraOrder",
      orderNumber,
      orderId,
      dateTime,
      date,
      createdAt,
      timestamp,
      nickname,
      lines,
      items,
      cart,
      vibe,
      vibeBadge,
      template,
      variant,
      photoUrl,
      imageUrl,
      total,
      grandTotal,
      className,
    },
    ref,
  ) {
    const resolvedTemplate = normalizeTemplate(template ?? variant);
    const resolvedLines = lines ?? items ?? cart ?? [];
    const resolvedOrderNumber = orderNumber ?? orderId ?? "A-100";
    const resolvedDate = formatDateTime(dateTime ?? date ?? createdAt ?? timestamp);
    const resolvedVibe = vibe ?? vibeBadge ?? "Good vibes";
    const resolvedPhoto = photoUrl ?? imageUrl;
    const resolvedTotal = total ?? grandTotal ?? resolvedLines.reduce(
      (sum, line) => sum + line.unitPrice * line.quantity,
      0,
    );

    const baseStyle: React.CSSProperties = {
      width: "1080px",
      height: "1920px",
      boxSizing: "border-box",
      overflow: "hidden",
      position: "relative",
    };

    if (resolvedTemplate === "bold") {
      return (
        <article
          ref={ref}
          aria-label="Bold mono story card"
          className={className}
          style={{
            ...baseStyle,
            background: "#191715",
            color: "#fffaf2",
            padding: "138px 112px",
            display: "flex",
            flexDirection: "column",
            fontFamily: '"SFMono-Regular", "Roboto Mono", Consolas, monospace',
          }}
        >
          <header style={{ borderBottom: "8px solid #ff8a65", paddingBottom: 44 }}>
            <div style={{ fontSize: 58, fontWeight: 900, letterSpacing: "0.04em" }}>
              {shopName}
            </div>
            <div style={{ marginTop: 38, fontSize: 34, color: "#d8d1c7" }}>
              ORDER #{resolvedOrderNumber}
            </div>
          </header>

          <div style={{ marginTop: 58, fontSize: 30, color: "#d8d1c7" }}>
            <div>{resolvedDate}</div>
            {nickname ? <div style={{ marginTop: 16 }}>FOR {nickname}</div> : null}
          </div>

          <div
            style={{
              marginTop: 74,
              display: "grid",
              gap: 28,
              fontSize: 38,
              flex: 1,
            }}
          >
            {resolvedLines.map((line) => (
              <div
                key={line.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "112px 1fr auto",
                  alignItems: "start",
                  borderBottom: "2px solid rgba(255,250,242,0.16)",
                  paddingBottom: 28,
                }}
              >
                <strong>{line.quantity} ×</strong>
                <span>{line.name}</span>
                <span>{formatPrice(line.unitPrice * line.quantity)}</span>
              </div>
            ))}
          </div>

          <footer
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "8px solid #fffaf2",
              paddingTop: 42,
              fontSize: 44,
              fontWeight: 900,
            }}
          >
            <span>{resolvedVibe}</span>
            <span>{formatPrice(resolvedTotal)}</span>
          </footer>
        </article>
      );
    }

    if (resolvedTemplate === "photo") {
      return (
        <article
          ref={ref}
          aria-label="Photo watermark story card"
          className={className}
          style={{
            ...baseStyle,
            background: resolvedPhoto
              ? `linear-gradient(rgba(27,22,18,0.18), rgba(27,22,18,0.88)), url("${resolvedPhoto}") center / cover no-repeat, #59483b`
              : "linear-gradient(145deg, #d9bda7 0%, #8b654e 58%, #3b3028 100%)",
            color: "#fffdf7",
            padding: "112px",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            fontFamily: 'Georgia, "Times New Roman", serif',
          }}
        >
          <header
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              fontFamily: '"Trebuchet MS", Arial, sans-serif',
            }}
          >
            <div style={{ fontSize: 48, fontWeight: 900 }}>{shopName}</div>
            <div
              style={{
                border: "3px solid rgba(255,255,255,0.92)",
                borderRadius: 999,
                padding: "18px 26px",
                fontSize: 30,
              }}
            >
              {resolvedVibe}
            </div>
          </header>

          <section
            style={{
              background: "rgba(28,24,20,0.76)",
              backdropFilter: "blur(10px)",
              borderRadius: 48,
              padding: "64px",
              boxShadow: "0 30px 80px rgba(0,0,0,0.24)",
            }}
          >
            <div style={{ fontSize: 30, opacity: 0.82 }}>{resolvedDate}</div>
            <div style={{ marginTop: 24, fontSize: 70, fontWeight: 800 }}>
              #{resolvedOrderNumber}
            </div>
            {nickname ? (
              <div style={{ marginTop: 18, fontSize: 38 }}>for {nickname}</div>
            ) : null}
            <div
              style={{
                marginTop: 52,
                borderTop: "2px solid rgba(255,255,255,0.38)",
                paddingTop: 42,
                display: "grid",
                gap: 22,
                fontSize: 34,
              }}
            >
              {resolvedLines.map((line) => (
                <div
                  key={line.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "80px 1fr auto",
                    gap: 16,
                  }}
                >
                  <span>{line.quantity} ×</span>
                  <span>{line.name}</span>
                  <span>{formatPrice(line.unitPrice * line.quantity)}</span>
                </div>
              ))}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: 46,
                fontSize: 40,
                fontWeight: 800,
              }}
            >
              <span>Total</span>
              <span>{formatPrice(resolvedTotal)}</span>
            </div>
          </section>
        </article>
      );
    }

    return (
      <article
        ref={ref}
        aria-label="Minimal receipt story card"
        className={className}
        style={{
          ...baseStyle,
          background: "#f6f0e4",
          color: "#1d1b17",
          padding: "120px 108px",
          display: "flex",
          flexDirection: "column",
          fontFamily: '"JetBrains Mono", "SFMono-Regular", Consolas, monospace',
        }}
      >
        <header
          style={{
            textAlign: "center",
            borderBottom: "4px dashed #77715f",
            paddingBottom: 52,
          }}
        >
          <div style={{ fontSize: 44, fontWeight: 900 }}>{shopName}</div>
          <div style={{ marginTop: 34, fontSize: 28, color: "#77715f" }}>ORDER</div>
          <div style={{ marginTop: 10, fontSize: 76, fontWeight: 900 }}>
            #{resolvedOrderNumber}
          </div>
          <div style={{ marginTop: 24, fontSize: 30 }}>{resolvedDate}</div>
          {nickname ? (
            <div style={{ marginTop: 18, fontSize: 34 }}>for {nickname}</div>
          ) : null}
        </header>

        <div
          style={{
            marginTop: 62,
            flex: 1,
            display: "grid",
            alignContent: "start",
            gap: 30,
            fontSize: 34,
          }}
        >
          {resolvedLines.map((line) => (
            <div
              key={line.id}
              style={{
                display: "grid",
                gridTemplateColumns: "88px 1fr auto",
                borderBottom: "2px solid rgba(29,27,23,0.12)",
                paddingBottom: 26,
              }}
            >
              <span>{line.quantity} ×</span>
              <span>{line.name}</span>
              <span>{formatPrice(line.unitPrice * line.quantity)}</span>
            </div>
          ))}
        </div>

        <footer>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              borderTop: "4px dashed #77715f",
              paddingTop: 38,
              fontSize: 42,
              fontWeight: 900,
            }}
          >
            <span>Total</span>
            <span>{formatPrice(resolvedTotal)}</span>
          </div>
          <div
            style={{
              width: "fit-content",
              margin: "54px auto 0",
              background: "#d97757",
              color: "#fff",
              borderRadius: 999,
              padding: "22px 38px",
              fontSize: 32,
              fontWeight: 900,
            }}
          >
            {resolvedVibe}
          </div>
        </footer>
      </article>
    );
  },
);

export default StoryCard;
