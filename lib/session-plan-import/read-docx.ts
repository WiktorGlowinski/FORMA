import type { ImportedImage } from "./types";

export const IMAGE_MARKER_REGEX = /\[\[FORMA_IMG_(\d+)\]\]/g;

export interface ExtractedDocxImage {
  index: number;
  image: ImportedImage;
  width: number | null;
  height: number | null;
}

export interface DocxReadResult {
  text: string;
  images: ExtractedDocxImage[];
  warnings: string[];
}

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n\s+/g, "\n")
    .replace(/\s+\n/g, "\n")
    .trim();
}

function stripDiacriticsLower(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

const KNOWN_ROW_LABELS = new Set([
  "temat",
  "temat zajec",
  "cel",
  "cel glowny",
  "cel treningu",
  "cel gry",
  "zasady gry",
  "dzialania",
  "nr zajec",
  "liczba zawodnikow",
  "kategoria",
  "kategoria wiekowa",
  "przybory",
  "sprzet",
  "przebieg",
  "ograniczenia",
  "opis",
  "wskazowki",
  "korekta",
  "uwagi",
  "pole gry",
  "organizacja",
  "ustawienie",
  "czas",
  "czas zajec",
  "data",
  "trener",
  "asystent",
]);

const PART_LABEL_PATTERN =
  /^(?:czesc\s+)?(?:wstepna|glowna|zasadnicza|koncowa|rozgrzewka|wprowadzenie|wyciszenie|schlodzenie)(?:\s+(?:i|ii|iii|1|2|3))?$/i;

function isPartLabel(cellText: string): boolean {
  const norm = stripDiacriticsLower(cellText.replace(/[:\-–\s]+$/, ""));
  return PART_LABEL_PATTERN.test(norm);
}

function isKnownRowLabel(cellText: string): boolean {
  const norm = stripDiacriticsLower(cellText.replace(/[:\-–\s]+$/, ""));
  return KNOWN_ROW_LABELS.has(norm);
}

/**
 * Czysta konwersja HTML (z mammoth) na tekst przyjazny dla `parseSessionPlanText`.
 * Zachowuje tabele jako wiersze rozdzielone ` | `, łączy pary `etykieta | wartość`
 * w `etykieta: wartość` i wynosi pionowe etykiety części do osobnych nagłówków.
 */
export function convertDocxHtmlToStructuredText(html: string): string {
  const lines: string[] = [];

  // Zamień każdą tabelę na blok wierszy.
  const segments = html.split(/(<table[\s\S]*?<\/table>)/gi);
  for (const segment of segments) {
    if (!segment.trim()) continue;
    if (/^<table/i.test(segment)) {
      const rows = segment.match(/<tr[\s\S]*?<\/tr>/gi) ?? [];
      for (const row of rows) {
        const rawCells = row.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) ?? [];
        const cells = rawCells
          .map((cell) => stripTags(cell))
          .filter((text) => text.length > 0);
        if (cells.length === 0) continue;

        const firstCellClean = cells[0].replace(/\s*\[\[FORMA_IMG_\d+\]\]\s*/g, "").trim();
        if (isPartLabel(firstCellClean)) {
          lines.push(firstCellClean);
          if (cells.length > 1) {
            lines.push(cells.slice(1).join(" | "));
          }
          continue;
        }

        // Łączenie par „etykieta | wartość” (np. Temat zajęć | Prowadzenie).
        if (cells.length === 2 && isKnownRowLabel(firstCellClean)) {
          const cleanLabel = firstCellClean.replace(/[:\s]+$/, "");
          lines.push(`${cleanLabel}: ${cells[1]}`);
          continue;
        }

        if (cells.length === 4 && isKnownRowLabel(firstCellClean)) {
          const thirdCellClean = cells[2].replace(/\s*\[\[FORMA_IMG_\d+\]\]\s*/g, "").trim();
          if (isKnownRowLabel(thirdCellClean)) {
            lines.push(`${firstCellClean.replace(/[:\s]+$/, "")}: ${cells[1]}`);
            lines.push(`${thirdCellClean.replace(/[:\s]+$/, "")}: ${cells[3]}`);
            continue;
          }
        }

        lines.push(cells.join(" | "));
      }
    } else {
      const blocks = segment.split(/<\/(?:p|div|h[1-6]|li|tr)>/gi);
      for (const block of blocks) {
        const text = stripTags(block);
        if (text) lines.push(text);
      }
    }
  }

  return lines.join("\n");
}

export function shouldSkipDocxImage(width: number, height: number): string | null {
  if (width < 120 || height < 120) {
    return `Pominięto małą grafikę (${width}×${height} px — np. logo lub ikona).`;
  }
  const maxDim = Math.max(width, height);
  const isSquare = Math.abs(width - height) / maxDim <= 0.08;
  if (isSquare && maxDim < 300) {
    return `Pominięto małą kwadratową grafikę (${width}×${height} px — prawdopodobnie kod QR).`;
  }
  return null;
}

async function measureImageBlob(blob: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dims;
    } catch {
      return null;
    }
  }
  if (typeof Image === "undefined" || typeof URL === "undefined") {
    return null;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Odczytuje plik .docx wyłącznie w przeglądarce (mammoth -> HTML -> tekst ze znacznikami obrazków).
 */
export async function readDocxSessionPlan(file: Blob): Promise<DocxReadResult> {
  const mammoth = await import("mammoth");
  const arrayBuffer = await file.arrayBuffer();
  const warnings: string[] = [];
  const images: ExtractedDocxImage[] = [];
  let imageCounter = 0;

  const htmlResult = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const index = imageCounter;
        imageCounter += 1;
        const base64 = await image.read("base64");
        const bytes = base64ToUint8Array(base64);
        const contentType = image.contentType || "image/png";
        const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "png";
        const blob = new Blob([bytes.buffer as ArrayBuffer], { type: contentType });
        const dims = await measureImageBlob(blob);

        if (dims) {
          const skipReason = shouldSkipDocxImage(dims.width, dims.height);
          if (skipReason) {
            warnings.push(skipReason);
            return { src: "", alt: "" };
          }
        }

        images.push({
          index,
          image: { blob, name: `grafika-${index + 1}.${ext}` },
          width: dims?.width ?? null,
          height: dims?.height ?? null,
        });
        return { src: `data:text/plain,FORMA_IMG_${index}`, alt: `[[FORMA_IMG_${index}]]` };
      }),
    }
  );

  // Zamień tagi <img ... alt="[[FORMA_IMG_N]]"> na sam znacznik tekstowy.
  const htmlWithMarkers = htmlResult.value
    .replace(/<img[^>]*alt="(\[\[FORMA_IMG_\d+\]\])"[^>]*>/gi, " $1 ")
    .replace(/<img[^>]*>/gi, "");

  return {
    text: convertDocxHtmlToStructuredText(htmlWithMarkers),
    images,
    warnings,
  };
}

/**
 * Przypina wyodrębnione obrazki z .docx do bloków, w których wystąpił ich znacznik.
 * Obrazki sprzed pierwszego bloku (lub dodatkowe w tym samym bloku) trafiają do
 * `unassignedImages`.
 */
export function attachDocxImagesToPlan<
  T extends {
    title: string;
    description: string | null;
    organization: string | null;
    coachingPoints: string | null;
    image: ImportedImage | null;
  },
>(
  blocks: T[],
  images: ExtractedDocxImage[]
): { blocks: T[]; unassignedImages: ImportedImage[] } {
  const byIndex = new Map<number, ImportedImage>();
  for (const entry of images) {
    byIndex.set(entry.index, entry.image);
  }
  const used = new Set<number>();
  const unassignedImages: ImportedImage[] = [];

  const extractMarkers = (value: string | null): { cleaned: string | null; found: number[] } => {
    if (!value) return { cleaned: value, found: [] };
    const found: number[] = [];
    const cleaned = value
      .replace(IMAGE_MARKER_REGEX, (_, rawIdx: string) => {
        const idx = Number.parseInt(rawIdx, 10);
        if (Number.isInteger(idx)) found.push(idx);
        return "";
      })
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n\s+\n/g, "\n")
      .trim();
    return { cleaned: cleaned || null, found };
  };

  const nextBlocks = blocks.map((block) => {
    const titleRes = extractMarkers(block.title);
    const descRes = extractMarkers(block.description);
    const orgRes = extractMarkers(block.organization);
    const coachRes = extractMarkers(block.coachingPoints);
    const allFound = [
      ...titleRes.found,
      ...descRes.found,
      ...orgRes.found,
      ...coachRes.found,
    ];

    let assignedImage = block.image;
    for (const idx of allFound) {
      const img = byIndex.get(idx);
      if (!img || used.has(idx)) continue;
      used.add(idx);
      if (!assignedImage) {
        assignedImage = img;
      } else {
        unassignedImages.push(img);
      }
    }

    return {
      ...block,
      title: titleRes.cleaned ?? block.title.replace(IMAGE_MARKER_REGEX, "").trim(),
      description: descRes.cleaned,
      organization: orgRes.cleaned,
      coachingPoints: coachRes.cleaned,
      image: assignedImage,
    };
  });

  // Pozostałe obrazki (np. sprzed pierwszego bloku) trafiają do nieprzypisanych.
  for (const entry of images) {
    if (!used.has(entry.index)) {
      unassignedImages.push(entry.image);
    }
  }

  return { blocks: nextBlocks, unassignedImages };
}
