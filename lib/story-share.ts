"use client";

import { toPng } from "html-to-image";

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, base64 = ""] = dataUrl.split(",");
  const mime = header.match(/data:([^;]+)/)?.[1] ?? "image/png";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mime });
}

export async function renderStoryCard(element: HTMLElement): Promise<Blob> {
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 1,
  });
  return dataUrlToBlob(dataUrl);
}

export function downloadStoryImage(blob: Blob): void {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = "taraorder-story.png";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
}

export async function shareStoryImage(blob: Blob): Promise<void> {
  const pngBlob =
    blob.type === "image/png" ? blob : new Blob([blob], { type: "image/png" });
  let file: File;
  try {
    file = new File([pngBlob], "taraorder-story.png", { type: "image/png" });
  } catch {
    downloadStoryImage(pngBlob);
    return;
  }

  let canShareFiles = typeof navigator.share === "function";
  if (
    canShareFiles &&
    typeof navigator.canShare === "function"
  ) {
    try {
      canShareFiles = navigator.canShare({ files: [file] });
    } catch {
      canShareFiles = false;
    }
  }

  if (canShareFiles) {
    try {
      await navigator.share({
        files: [file],
        title: "TaraOrder",
        text: "My TaraOrder",
      });
      return;
    } catch {
      downloadStoryImage(pngBlob);
      return;
    }
  }

  downloadStoryImage(pngBlob);
}
