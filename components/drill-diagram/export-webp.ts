"use client";

import { renderDrillDiagramToSvg } from "@/lib/drill-diagram/render";
import type { DrillDiagram } from "@/lib/drill-diagram/types";
import { uploadSessionPlanImage } from "@/components/session-plans/image-upload";

const EXPORT_WIDTH = 1600;
const EXPORT_HEIGHT = 1000;
const MAX_BYTES = 2 * 1024 * 1024;

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Nie udało się wygenerować podglądu schematu."));
    };
    img.src = url;
  });
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error("Nie udało się zapisać schematu jako WebP."));
          return;
        }
        resolve(result);
      },
      "image/webp",
      quality
    );
  });
}

export async function renderDiagramToWebpBlob(diagram: DrillDiagram): Promise<Blob> {
  const svgMarkup = renderDrillDiagramToSvg(diagram);
  const img = await loadSvgImage(svgMarkup);

  const canvas = document.createElement("canvas");
  canvas.width = EXPORT_WIDTH;
  canvas.height = EXPORT_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Brak dostępu do canvas w przeglądarce.");
  }
  ctx.drawImage(img, 0, 0, EXPORT_WIDTH, EXPORT_HEIGHT);

  for (const quality of [0.9, 0.8, 0.68]) {
    const blob = await canvasToWebp(canvas, quality);
    if (blob.size <= MAX_BYTES) {
      return blob;
    }
  }
  throw new Error("Wygenerowany schemat jest zbyt duży (maks. 2 MB).");
}

export async function exportAndUploadDrillDiagram(
  diagram: DrillDiagram
): Promise<{ imagePath: string; imageUrl: string }> {
  const blob = await renderDiagramToWebpBlob(diagram);
  const imagePath = await uploadSessionPlanImage(blob);
  const imageUrl = URL.createObjectURL(blob);
  return { imagePath, imageUrl };
}
