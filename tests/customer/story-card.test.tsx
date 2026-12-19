import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LiveStatus } from "@/components/customer/live-status";
import { StoryCard } from "@/components/customer/story-card";
import {
  readLastReceipt,
  saveLastReceipt,
} from "@/lib/receipt-storage";
import { renderStoryCard, shareStoryImage } from "@/lib/story-share";

vi.mock("html-to-image", () => ({
  toPng: vi.fn(async () => "data:image/png;base64,c3Rvcnk="),
}));

const lines = [
  {
    id: "line-1",
    menuItemId: "item-espresso",
    name: "Espresso",
    quantity: 2,
    unitPrice: 9000,
    selectedModifierIds: [],
    station: "bar" as const,
  },
];

describe("story cards", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it.each(["minimal", "bold", "photo"] as const)(
    "renders the %s template at 1080 x 1920 with order details",
    (template) => {
      const { container } = render(
        <StoryCard
          shopName="Tara Corner"
          orderNumber="A-104"
          dateTime="2026-12-19T14:41:51+08:00"
          nickname="Avery"
          lines={lines}
          vibe="Cozy"
          template={template}
        />,
      );

      const card = container.firstElementChild as HTMLElement;
      expect(card.style.width).toBe("1080px");
      expect(card.style.height).toBe("1920px");
      expect(screen.getByText("Tara Corner")).toBeInTheDocument();
      expect(screen.getByText(/A-104/)).toBeInTheDocument();
      expect(screen.getByText(/Avery/)).toBeInTheDocument();
      expect(screen.getByText(/2\s*×/)).toBeInTheDocument();
      expect(screen.getByText("Espresso")).toBeInTheDocument();
      expect(screen.getByText(/Cozy/)).toBeInTheDocument();
    },
  );

  it("renders a PNG blob for a story card element", async () => {
    const element = document.createElement("div");
    const blob = await renderStoryCard(element);

    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("image/png");
  });

  it("shares PNG files with the native share sheet when supported", async () => {
    const share = vi.fn(async (data: ShareData) => {
      void data;
      return undefined;
    });
    const canShare = vi.fn(() => true);
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: share,
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: canShare,
    });

    const blob = new Blob(["story"], { type: "image/png" });
    await shareStoryImage(blob);

    expect(share).toHaveBeenCalledTimes(1);
    const payload = share.mock.calls[0]?.[0];
    expect(payload?.files).toBeDefined();
    expect(payload?.files?.[0]).toBeInstanceOf(File);
    expect(payload?.files?.[0].type).toBe("image/png");
  });

  it("downloads when native sharing is unavailable or fails", async () => {
    const createObjectURL = vi.fn(() => "blob:story");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: revokeObjectURL,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error("cancelled");
      }),
    });
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });

    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    await shareStoryImage(new Blob(["story"], { type: "image/png" }));

    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalled();
  });

  it("offers exact save and share actions in live status", () => {
    render(
      <LiveStatus
        status="ready"
        shopName="Tara Corner"
        orderNumber="A-104"
        nickname="Avery"
        lines={lines}
      />,
    );

    expect(screen.getByRole("button", { name: "Save story card" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Share story card" })).toBeInTheDocument();
  });

  it("wires matching local receipt data into the live story card", () => {
    window.localStorage.clear();
    saveLastReceipt({
      shopName: "Tara Corner",
      orderNumber: "A-104",
      dateTime: "2026-12-19T14:41:51+08:00",
      nickname: "Avery",
      lines,
      total: 18000,
      vibe: "Cozy",
    });

    const receipt = readLastReceipt("A-104");
    expect(receipt).not.toBeNull();

    render(
      <LiveStatus
        status="received"
        shopName={receipt?.shopName}
        orderNumber={receipt?.orderNumber}
        dateTime={receipt?.dateTime}
        nickname={receipt?.nickname}
        lines={receipt?.lines}
        vibe={receipt?.vibe}
      />,
    );

    expect(screen.getByText("Tara Corner")).toBeInTheDocument();
    expect(screen.getByText(/A-104/)).toBeInTheDocument();
    expect(screen.getByText(/Avery/)).toBeInTheDocument();
    expect(screen.getByText("Espresso")).toBeInTheDocument();
    expect(screen.getByText(/Dec 19, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/Cozy/)).toBeInTheDocument();
  });

  it("runs save and share actions when buttons are pressed", () => {
    const onSave = vi.fn();
    const onShare = vi.fn();
    render(
      <LiveStatus
        status="ready"
        shopName="Tara Corner"
        orderNumber="A-104"
        nickname="Avery"
        lines={lines}
        onSaveStory={onSave}
        onShareStory={onShare}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save story card" }));
    fireEvent.click(screen.getByRole("button", { name: "Share story card" }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onShare).toHaveBeenCalledTimes(1);
  });
});
