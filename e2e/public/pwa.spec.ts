import { inflateSync } from "node:zlib";
import { test, expect } from "@playwright/test";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

test("PWA manifest jest dostępny bez logowania", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest");
  expect(response.ok()).toBeTruthy();

  const rawManifest = await response.text();
  expect(rawManifest).not.toContain('"orientation":"portrait"');
  expect(rawManifest).not.toMatch(/"orientation"\s*:\s*"portrait"/);

  const manifest: unknown = JSON.parse(rawManifest);
  expect(isRecord(manifest)).toBeTruthy();
  if (!isRecord(manifest)) return;

  expect(manifest.name).toContain("FORMA");
  expect(manifest.start_url).toBe("/login");
  expect(manifest.display).toBe("standalone");
  expect(manifest.orientation).toBe("any");

  const icons = manifest.icons;
  expect(Array.isArray(icons)).toBeTruthy();
  if (!Array.isArray(icons)) return;

  const icon512 = icons.find((icon: unknown) =>
    isRecord(icon)
    && icon.sizes === "512x512"
    && icon.src === "/icons/icon-512.png"
  );
  expect(icon512).toBeDefined();

  for (const icon of icons) {
    if (!isRecord(icon) || typeof icon.src !== "string") continue;
    const iconResponse = await request.get(icon.src);
    expect(iconResponse.ok(), `Ikona ${icon.src}`).toBeTruthy();
  }
});

test("service worker jest dostępny bez logowania", async ({ request }) => {
  const response = await request.get("/sw.js");
  expect(response.ok()).toBeTruthy();
});

function readPngChunks(buffer: Buffer): {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  idat: Buffer;
} {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  expect(buffer.subarray(0, 8).equals(signature)).toBeTruthy();

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = -1;
  const idatChunks: Buffer[] = [];

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("ascii", offset + 4, offset + 8);
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    expect(dataEnd + 4).toBeLessThanOrEqual(buffer.length);

    if (type === "IHDR") {
      expect(length).toBe(13);
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      bitDepth = buffer[dataStart + 8];
      colorType = buffer[dataStart + 9];
      interlace = buffer[dataStart + 12];
    } else if (type === "IDAT") {
      idatChunks.push(buffer.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      break;
    }

    offset = dataEnd + 4;
  }

  return {
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    idat: Buffer.concat(idatChunks),
  };
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodeRgbaScanlines(
  raw: Buffer,
  width: number,
  height: number,
): Uint8Array {
  const bpp = 4;
  const stride = width * bpp;
  const expectedLength = height * (1 + stride);
  expect(raw.length).toBe(expectedLength);

  const pixels = new Uint8Array(height * stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + stride);
    const filter = raw[rowStart];
    const dstStart = y * stride;
    const prevStart = (y - 1) * stride;

    for (let x = 0; x < stride; x += 1) {
      const value = raw[rowStart + 1 + x];
      const left = x >= bpp ? pixels[dstStart + x - bpp] : 0;
      const up = y > 0 ? pixels[prevStart + x] : 0;
      const upLeft = y > 0 && x >= bpp ? pixels[prevStart + x - bpp] : 0;

      if (filter === 0) {
        pixels[dstStart + x] = value;
      } else if (filter === 1) {
        pixels[dstStart + x] = (value + left) & 0xff;
      } else if (filter === 2) {
        pixels[dstStart + x] = (value + up) & 0xff;
      } else if (filter === 3) {
        pixels[dstStart + x] = (value + Math.floor((left + up) / 2)) & 0xff;
      } else if (filter === 4) {
        pixels[dstStart + x] = (value + paethPredictor(left, up, upLeft)) & 0xff;
      } else {
        throw new Error(`Nieobsługiwany filtr PNG: ${filter}`);
      }
    }
  }

  return pixels;
}

test("ikona badge-96.png ma kanał alfa i przezroczyste rogi", async ({ request }) => {
  const response = await request.get("/icons/badge-96.png");
  expect(response.ok()).toBeTruthy();

  const png = readPngChunks(await response.body());
  expect(png.width).toBe(96);
  expect(png.height).toBe(96);
  expect(png.bitDepth).toBe(8);
  expect(png.colorType).toBe(6); // RGBA
  expect(png.interlace).toBe(0);

  const pixels = decodeRgbaScanlines(inflateSync(png.idat), png.width, png.height);
  const alphaAt = (x: number, y: number) => pixels[(y * png.width + x) * 4 + 3];

  expect(alphaAt(0, 0)).toBe(0);
  expect(alphaAt(png.width - 1, 0)).toBe(0);
  expect(alphaAt(0, png.height - 1)).toBe(0);
  expect(alphaAt(png.width - 1, png.height - 1)).toBe(0);
});
