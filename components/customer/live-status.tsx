"use client";

import { useRef, useState } from "react";
import { motion } from "framer-motion";
import type { CartLine, OrderStatus } from "@/lib/types";
import { StoryCard, type StoryTemplate } from "@/components/customer/story-card";
import { downloadStoryImage, renderStoryCard, shareStoryImage } from "@/lib/story-share";

interface LiveStatusProps {
  status?: OrderStatus;
  orderStatus?: OrderStatus;
  stage?: OrderStatus;
  shopName?: string;
  orderNumber?: string;
  orderId?: string;
  dateTime?: string | Date;
  nickname?: string;
  lines?: readonly CartLine[];
  items?: readonly CartLine[];
  vibe?: string;
  vibeBadge?: string;
  photoUrl?: string;
  onShareStory?: () => void;
  onSaveStory?: () => void;
  onShare?: () => void;
  onDownload?: () => void;
  onSave?: () => void;
  storyCard?: {
    shopName?: string;
    orderNumber?: string;
    dateTime?: string | Date;
    nickname?: string;
    lines?: readonly CartLine[];
    vibe?: string;
    photoUrl?: string;
  };
  storyCardProps?: {
    shopName?: string;
    orderNumber?: string;
    dateTime?: string | Date;
    nickname?: string;
    lines?: readonly CartLine[];
    vibe?: string;
    photoUrl?: string;
  };
}

const stages: { value: OrderStatus; label: string }[] = [
  { value: "received", label: "Received" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready for Pickup" },
];

export function LiveStatus({
  status,
  orderStatus,
  stage,
  shopName,
  orderNumber,
  orderId,
  dateTime,
  nickname,
  lines,
  items,
  vibe,
  vibeBadge,
  photoUrl,
  onShareStory,
  onSaveStory,
  onShare,
  onDownload,
  onSave,
  storyCard,
  storyCardProps,
}: LiveStatusProps) {
  const cardRef = useRef<HTMLElement>(null);
  const [template, setTemplate] = useState<StoryTemplate>("minimal");
  const resolvedCardProps = storyCardProps ?? storyCard ?? {};
  const resolvedLines = resolvedCardProps.lines ?? lines ?? items ?? [];
  const resolvedShopName =
    resolvedCardProps.shopName ?? shopName ?? "TaraOrder";
  const resolvedOrderNumber =
    resolvedCardProps.orderNumber ?? orderNumber ?? orderId ?? "A-100";
  const resolvedNickname =
    resolvedCardProps.nickname ?? nickname ?? "";
  const resolvedDateTime =
    resolvedCardProps.dateTime ?? dateTime;
  const resolvedVibe =
    resolvedCardProps.vibe ?? vibe ?? vibeBadge ?? "Good vibes";
  const resolvedPhotoUrl =
    resolvedCardProps.photoUrl ?? photoUrl;
  const current = status ?? orderStatus ?? stage ?? "received";
  const currentIndex =
    current === "ready"
      ? 2
      : current === "preparing"
        ? 1
        : current === "completed"
          ? 2
          : 0;

  async function saveStory() {
    if (onSaveStory ?? onSave ?? onDownload) {
      (onSaveStory ?? onSave ?? onDownload)?.();
      return;
    }
    if (!cardRef.current) return;
    const blob = await renderStoryCard(cardRef.current);
    downloadStoryImage(blob);
  }

  async function shareStory() {
    if (onShareStory ?? onShare) {
      (onShareStory ?? onShare)?.();
      return;
    }
    if (!cardRef.current) return;
    const blob = await renderStoryCard(cardRef.current);
    await shareStoryImage(blob);
  }

  return (
    <section aria-label="Live order status" style={{ width: "100%" }}>
      <ol
        style={{
          listStyle: "none",
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 8,
          margin: 0,
          padding: 0,
        }}
      >
        {stages.map((stage, index) => {
          const active = index === currentIndex;
          const complete = index < currentIndex;
          return (
            <li
              key={stage.value}
              aria-current={active ? "step" : undefined}
              style={{ minWidth: 0, textAlign: "center" }}
            >
              <motion.span
                animate={
                  active
                    ? { scale: [1, 1.25, 1], opacity: [1, 0.55, 1] }
                    : { scale: 1, opacity: 1 }
                }
                transition={
                  active
                    ? { duration: 1.4, repeat: Number.POSITIVE_INFINITY }
                    : { duration: 0.2 }
                }
                style={{
                  display: "block",
                  width: 10,
                  height: 10,
                  borderRadius: "50%",
                  margin: "0 auto 9px",
                  background:
                    active || complete ? "#d97757" : "var(--border)",
                  boxShadow: active ? "0 0 0 5px rgba(217,119,87,0.12)" : "none",
                }}
              />
              <span
                style={{
                  display: "block",
                  color: active || complete ? "var(--text)" : "var(--muted)",
                  fontSize: 12,
                  fontWeight: active ? 800 : 600,
                  lineHeight: 1.25,
                }}
              >
                {stage.label}
              </span>
            </li>
          );
        })}
      </ol>

      <div
        style={{
          marginTop: 18,
          borderTop: "1px solid var(--border)",
          paddingTop: 14,
        }}
      >
        <div
          role="group"
          aria-label="Story card template"
          style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}
        >
          {([
            ["minimal", "Minimal Receipt"],
            ["bold", "Bold Mono"],
            ["photo", "Photo Watermark"],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={template === value}
              onClick={() => setTemplate(value)}
              style={{
                minHeight: 36,
                borderRadius: 10,
                border: "1px solid",
                borderColor: template === value ? "#d97757" : "var(--border)",
                background:
                  template === value ? "rgba(217,119,87,0.12)" : "transparent",
                color: "var(--text)",
                fontSize: 11,
                fontWeight: 800,
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <div
          aria-hidden="true"
          style={{
            width: 216,
            height: 384,
            margin: "14px auto",
            overflow: "hidden",
            borderRadius: 14,
            border: "1px solid var(--border)",
            background: "#fff",
          }}
        >
          <div
            style={{
              width: "1080px",
              height: "1920px",
              transform: "scale(0.2)",
              transformOrigin: "top left",
            }}
          >
            <StoryCard
              ref={cardRef}
              shopName={resolvedShopName}
              orderNumber={resolvedOrderNumber}
              dateTime={resolvedDateTime}
              nickname={resolvedNickname}
              lines={resolvedLines}
              vibe={resolvedVibe}
              photoUrl={resolvedPhotoUrl}
              template={template}
            />
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <button
            type="button"
            aria-label="Save story card"
            onClick={saveStory}
            style={{
              minHeight: 44,
              borderRadius: 12,
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text)",
              fontWeight: 800,
            }}
          >
            Save
          </button>
          <button
            type="button"
            aria-label="Share story card"
            onClick={shareStory}
            style={{
              minHeight: 44,
              borderRadius: 12,
              border: "none",
              background: "#d97757",
              color: "#fff",
              fontWeight: 900,
            }}
          >
            Share
          </button>
        </div>
      </div>
    </section>
  );
}

export default LiveStatus;
