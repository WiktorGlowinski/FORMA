"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { ImagePlus, LoaderCircle, Trash2 } from "lucide-react";
import { getErrorMessage } from "@/lib/error-message";

export const SESSION_PLAN_IMAGES_BUCKET = "session-plan-images";
const MAX_DIMENSION = 1600;
const MAX_BYTES = 2 * 1024 * 1024;
const DECODE_ERROR_MESSAGE = "Zapisz zdjęcie jako JPG i spróbuj ponownie";

function getBrowserSupabaseClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

function loadImageElement(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(DECODE_ERROR_MESSAGE));
    };
    img.src = objectUrl;
  });
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (!result) {
          reject(new Error(DECODE_ERROR_MESSAGE));
          return;
        }
        resolve(result);
      },
      "image/webp",
      quality
    );
  });
}

export async function compressImageToWebp(file: Blob): Promise<Blob> {
  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawable: CanvasImageSource;
  let closeBitmap: (() => void) | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawable = bitmap;
      closeBitmap = () => bitmap.close();
    } else {
      const img = await loadImageElement(file);
      sourceWidth = img.naturalWidth;
      sourceHeight = img.naturalHeight;
      drawable = img;
    }
  } catch {
    throw new Error(DECODE_ERROR_MESSAGE);
  }

  try {
    if (sourceWidth <= 0 || sourceHeight <= 0) {
      throw new Error(DECODE_ERROR_MESSAGE);
    }

    const longestSide = Math.max(sourceWidth, sourceHeight);
    const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error(DECODE_ERROR_MESSAGE);
    }
    ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);

    for (const quality of [0.85, 0.7, 0.55]) {
      const compressed = await canvasToWebp(canvas, quality);
      if (compressed.size <= MAX_BYTES) {
        return compressed;
      }
    }
    throw new Error("Grafika jest za duża po kompresji (maks. 2 MB).");
  } finally {
    closeBitmap?.();
  }
}

/**
 * Wgrywa gotowy Blob (np. z importu lub komponentu ImageUpload) do prywatnego
 * bucketu `session-plan-images/<clubId>/<uuid>.webp` sesją zalogowanego użytkownika.
 */
export async function uploadSessionPlanImage(blob: Blob): Promise<string> {
  if (blob.size <= 0) {
    throw new Error("Wybrany plik jest pusty.");
  }
  if (blob.size > MAX_BYTES) {
    throw new Error("Grafika przekracza maksymalny rozmiar 2 MB.");
  }

  const supabase = getBrowserSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();
  if (authError || !user) {
    throw new Error("Zaloguj się, aby wgrać grafikę.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("club_id")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile?.club_id) {
    throw new Error("Brak aktywnego profilu klubu.");
  }

  const path = `${profile.club_id}/${crypto.randomUUID()}.webp`;
  const { error: uploadError } = await supabase.storage
    .from(SESSION_PLAN_IMAGES_BUCKET)
    .upload(path, blob, {
      contentType: "image/webp",
      upsert: false,
    });
  if (uploadError) {
    throw new Error(uploadError.message || "Nie udało się wgrać grafiki.");
  }

  return path;
}

export interface ImageUploadProps {
  value: string | null;
  signedUrl?: string | null;
  onChange: (imagePath: string | null) => void;
  disabled?: boolean;
}

export function ImageUpload({
  value,
  signedUrl = null,
  onChange,
  disabled = false,
}: ImageUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
    };
  }, [localPreviewUrl]);

  const previewUrl = value ? (localPreviewUrl ?? signedUrl) : null;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || disabled || uploading) return;

    setUploading(true);
    setError(null);
    try {
      const compressed = await compressImageToWebp(file);
      const imagePath = await uploadSessionPlanImage(compressed);
      if (localPreviewUrl) {
        URL.revokeObjectURL(localPreviewUrl);
      }
      setLocalPreviewUrl(URL.createObjectURL(compressed));
      onChange(imagePath);
    } catch (err: unknown) {
      setError(getErrorMessage(err, DECODE_ERROR_MESSAGE));
    } finally {
      setUploading(false);
    }
  }

  function handleRemove() {
    if (disabled || uploading) return;
    if (localPreviewUrl) {
      URL.revokeObjectURL(localPreviewUrl);
      setLocalPreviewUrl(null);
    }
    setError(null);
    onChange(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 border-foreground/20 bg-background px-3 font-heading text-xs uppercase tracking-wide hover:border-foreground sm:min-h-10 ${
            disabled || uploading ? "pointer-events-none opacity-50" : ""
          }`}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <ImagePlus className="size-4" aria-hidden="true" />
          )}
          {uploading ? "Wgrywanie…" : value ? "Zmień grafikę" : "Wybierz grafikę"}
        </label>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/*"
          disabled={disabled || uploading}
          onChange={(event) => void handleFileChange(event)}
          className="sr-only"
          aria-label="Grafika ćwiczenia"
        />
        {value && (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={handleRemove}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md border-2 border-destructive/30 bg-background px-3 font-heading text-xs uppercase tracking-wide text-destructive disabled:opacity-50 sm:min-h-10"
          >
            <Trash2 className="size-4" aria-hidden="true" />
            Usuń grafikę
          </button>
        )}
      </div>

      {previewUrl && (
        <div className="overflow-hidden rounded-md border-2 border-foreground/20 bg-background p-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt="Podgląd grafiki ćwiczenia"
            className="max-h-56 w-auto max-w-full rounded object-contain"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="font-mono text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
