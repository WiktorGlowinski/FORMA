"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  ChevronDown,
  Image as ImageIcon,
  LoaderCircle,
  PenTool,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  importSessionPlanAction,
  importSessionPlanWithAiAction,
} from "@/app/actions/session-plans";
const DrillEditor = dynamic(
  () => import("@/components/drill-diagram/drill-editor").then((mod) => mod.DrillEditor),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 font-mono text-sm text-foreground"
      >
        Ładowanie edytora schematów…
      </div>
    ),
  }
);
import {
  ImageUpload,
  compressImageToWebp,
  uploadSessionPlanImage,
} from "@/components/session-plans/image-upload";
import type { DrillDiagram } from "@/lib/drill-diagram/types";
import { Button } from "@/components/ui/button";
import { SheetDialog } from "@/components/ui/sheet-dialog";
import { getErrorMessage } from "@/lib/error-message";
import { parseSessionPlanText } from "@/lib/session-plan-import/parse-text";
import {
  attachDocxImagesToPlan,
  readDocxSessionPlan,
} from "@/lib/session-plan-import/read-docx";
import {
  readPdfSessionPlan,
  renderPdfPagesToImages,
} from "@/lib/session-plan-import/read-pdf";
import type {
  ImportedBlock,
  ImportedImage,
  ImportedSessionPlan,
} from "@/lib/session-plan-import/types";
import {
  AI_IMPORT_ALLOWED_MIME_TYPES,
  AI_IMPORT_MAX_IMAGES,
  AI_IMPORT_MAX_TEXT_LENGTH,
  type AiImportImageInput,
  type AiImportImageMimeType,
  type AiImportedSessionPlan,
} from "@/lib/session-plan-import/validate-ai";
import {
  SESSION_PLAN_PARTS,
  type SessionPlanBlockInput,
  type SessionPlanPart,
  type TrainingProgramProfile,
} from "@/lib/session-plan-types";

const PART_LABELS: Record<SessionPlanPart, string> = {
  wstepna: "Część wstępna",
  glowna: "Część główna",
  koncowa: "Część końcowa",
};

interface EditableBlock extends ImportedBlock {
  clientId: string;
  imagePath: string | null;
  diagram?: DrillDiagram | null;
}

interface ImportDialogProps {
  trainingId: string;
  programProfile: TrainingProgramProfile;
  hasExistingContent: boolean;
  hasAiConsent?: boolean;
  onClose: () => void;
  onImported: (info: { exercisesAdded: number }) => Promise<void> | void;
}

const fieldClass =
  "min-h-11 w-full min-w-0 rounded-md border-2 border-foreground/20 bg-background px-3 py-1.5 text-base outline-none focus:border-foreground sm:min-h-10 sm:text-sm";
const guessClass = "border-bib bg-bib/15";

const MAX_IMPORT_FILE_BYTES = 15 * 1024 * 1024;

function normalizeTitleKey(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

function isAllowedAiMimeType(value: string): value is AiImportImageMimeType {
  return (AI_IMPORT_ALLOWED_MIME_TYPES as readonly string[]).includes(value);
}

function blobToAiImageInput(blob: Blob): Promise<AiImportImageInput> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("Nie udało się odczytać obrazu."));
        return;
      }
      const commaIdx = reader.result.indexOf(",");
      if (commaIdx === -1) {
        reject(new Error("Nie udało się zakodować obrazu."));
        return;
      }
      const dataBase64 = reader.result.slice(commaIdx + 1);
      const mimeType = isAllowedAiMimeType(blob.type) ? blob.type : "image/webp";
      resolve({ mimeType, dataBase64 });
    };
    reader.onerror = () => reject(new Error("Nie udało się odczytać obrazu."));
    reader.readAsDataURL(blob);
  });
}

function mergeAiPlanWithExistingImages(
  aiPlan: AiImportedSessionPlan,
  currentBlocks: EditableBlock[],
  currentUnassignedImages: ImportedImage[]
): { blocks: EditableBlock[]; unassignedImages: ImportedImage[] } {
  const availableByTitle = new Map<string, EditableBlock[]>();
  for (const block of currentBlocks) {
    if (!block.image && !block.imagePath) continue;
    const key = normalizeTitleKey(block.title);
    const list = availableByTitle.get(key) ?? [];
    list.push(block);
    availableByTitle.set(key, list);
  }

  const nextBlocks: EditableBlock[] = aiPlan.blocks.map((aiBlock) => {
    const key = normalizeTitleKey(aiBlock.title);
    const candidates = availableByTitle.get(key);
    const match = candidates && candidates.length > 0 ? candidates.shift() : undefined;
    return {
      ...aiBlock,
      image: match?.image ?? null,
      imagePath: match?.imagePath ?? null,
      clientId: crypto.randomUUID(),
    };
  });

  const nextUnassigned: ImportedImage[] = [...currentUnassignedImages];
  for (const remaining of availableByTitle.values()) {
    for (const block of remaining) {
      if (block.image) nextUnassigned.push(block.image);
    }
  }

  return { blocks: nextBlocks, unassignedImages: nextUnassigned };
}

function openAiConsentDialog() {
  window.dispatchEvent(new Event("forma:open-ai-consent"));
}

function AiConsentNotice() {
  return (
    <p className="text-xs text-muted-foreground">
      Wymaga zgody na Gemini.{" "}
      <button
        type="button"
        onClick={openAiConsentDialog}
        className="font-heading uppercase underline decoration-2 underline-offset-2 hover:text-foreground"
      >
        Zmień zgodę w menu asystenta
      </button>
    </p>
  );
}

function ImageBlobPreview({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objectUrl = URL.createObjectURL(blob);
    const id = requestAnimationFrame(() => setUrl(objectUrl));
    return () => {
      cancelAnimationFrame(id);
      URL.revokeObjectURL(objectUrl);
    };
  }, [blob]);
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt={alt} className="max-h-36 w-auto max-w-full rounded border object-contain" />
  );
}

export function ImportDialog({
  trainingId,
  programProfile,
  hasExistingContent,
  hasAiConsent = false,
  onClose,
  onImported,
}: ImportDialogProps) {
  const isPzpn = programProfile === "pzpn";
  const [step, setStep] = useState<"source" | "preview" | "confirm">("source");
  const [sourceMode, setSourceMode] = useState<"text" | "file" | "photo">("text");
  const [rawText, setRawText] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [readingFile, setReadingFile] = useState(false);
  const [selectedImages, setSelectedImages] = useState<ImportedImage[]>([]);
  const [scanDetected, setScanDetected] = useState(false);
  const [aiConsentOverride, setAiConsentOverride] = useState<boolean | null>(null);
  const aiConsentGranted = aiConsentOverride ?? hasAiConsent;
  const [aiLoading, setAiLoading] = useState(false);
  const [pendingAiDraft, setPendingAiDraft] = useState<AiImportedSessionPlan | null>(null);
  const [draft, setDraft] = useState<ImportedSessionPlan | null>(null);
  const [blocks, setBlocks] = useState<EditableBlock[]>([]);
  const [unassignedImages, setUnassignedImages] = useState<ImportedImage[]>([]);
  const [saveToLibrary, setSaveToLibrary] = useState(false);
  const [diagramBlockId, setDiagramBlockId] = useState<string | null>(null);
  const [showMoreDetails, setShowMoreDetails] = useState(isPzpn);
  const [expandedBlockIds, setExpandedBlockIds] = useState<Record<string, boolean>>({});
  const [warningsExpanded, setWarningsExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    function handleConsentChanged(event: Event) {
      if (event instanceof CustomEvent && typeof event.detail === "boolean") {
        setAiConsentOverride(event.detail);
      }
    }
    window.addEventListener("forma:ai-consent-changed", handleConsentChanged);
    return () => {
      window.removeEventListener("forma:ai-consent-changed", handleConsentChanged);
    };
  }, []);

  function handleAnalyze() {
    setError(null);
    setPendingAiDraft(null);
    setSourceText(rawText);
    const parsed = parseSessionPlanText(rawText);
    setDraft(parsed);
    setUnassignedImages([]);
    setBlocks(
      parsed.blocks.map((block) => ({
        ...block,
        clientId: crypto.randomUUID(),
        imagePath: null,
      }))
    );
    setStep("preview");
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || readingFile) return;

    const lowerName = file.name.toLowerCase();
    if (lowerName.endsWith(".doc")) {
      setError("Zapisz plik jako .docx albo PDF.");
      return;
    }
    if (!lowerName.endsWith(".docx") && !lowerName.endsWith(".pdf")) {
      setError("Obsługiwane formaty to .docx oraz .pdf.");
      return;
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setError("Plik przekracza maksymalny rozmiar 15 MB.");
      return;
    }

    setReadingFile(true);
    setError(null);
    setPendingAiDraft(null);
    setScanDetected(false);
    try {
      if (lowerName.endsWith(".docx")) {
        const docxResult = await readDocxSessionPlan(file);
        setSourceText(docxResult.text);
        const parsed = parseSessionPlanText(docxResult.text);
        const attached = attachDocxImagesToPlan(parsed.blocks, docxResult.images);
        setDraft({
          ...parsed,
          warnings: [...docxResult.warnings, ...parsed.warnings],
        });
        setUnassignedImages(attached.unassignedImages);
        setBlocks(
          attached.blocks.map((block) => ({
            ...block,
            clientId: crypto.randomUUID(),
            imagePath: null,
          }))
        );
        setStep("preview");
      } else {
        const pdfResult = await readPdfSessionPlan(file);
        if (pdfResult.isScan) {
          const renderedPages = await renderPdfPagesToImages(
            file,
            AI_IMPORT_MAX_IMAGES,
            1600
          );
          if (renderedPages.length === 0) {
            setError("To skan, ale nie udało się wyrenderować stron PDF.");
            return;
          }
          setSelectedImages(
            renderedPages.map((blob, idx) => ({
              blob,
              name: `strona-${idx + 1}.jpg`,
            }))
          );
          setSourceText("");
          setScanDetected(true);
          return;
        }
        setSourceText(pdfResult.text);
        const parsed = parseSessionPlanText(pdfResult.text);
        setDraft({
          ...parsed,
          warnings: [...pdfResult.warnings, ...parsed.warnings],
        });
        setUnassignedImages([]);
        setBlocks(
          parsed.blocks.map((block) => ({
            ...block,
            clientId: crypto.randomUUID(),
            imagePath: null,
          }))
        );
        setStep("preview");
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się odczytać pliku."));
    } finally {
      setReadingFile(false);
    }
  }

  async function handlePhotoSelect(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (selectedFiles.length === 0 || readingFile) return;

    const remainingSlots = AI_IMPORT_MAX_IMAGES - selectedImages.length;
    if (remainingSlots <= 0) {
      setError(`Możesz dodać maksymalnie ${AI_IMPORT_MAX_IMAGES} strony.`);
      return;
    }

    const files = selectedFiles.slice(0, remainingSlots);
    setReadingFile(true);
    setError(null);
    setScanDetected(false);
    try {
      const nextImages: ImportedImage[] = [];
      for (const file of files) {
        if (!file.type.startsWith("image/")) {
          setError("Wybierz pliki graficzne (JPG, PNG lub WebP).");
          continue;
        }
        const compressed = await compressImageToWebp(file);
        nextImages.push({ blob: compressed, name: file.name || "strona.webp" });
      }
      if (nextImages.length > 0) {
        setSelectedImages((current) =>
          [...current, ...nextImages].slice(0, AI_IMPORT_MAX_IMAGES)
        );
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się przetworzyć zdjęcia."));
    } finally {
      setReadingFile(false);
    }
  }

  async function handleOrganizeImagesWithAi() {
    if (!aiConsentGranted || selectedImages.length === 0 || aiLoading) return;
    setAiLoading(true);
    setError(null);
    try {
      const encodedImages: AiImportImageInput[] = [];
      for (const img of selectedImages.slice(0, AI_IMPORT_MAX_IMAGES)) {
        encodedImages.push(await blobToAiImageInput(img.blob));
      }
      const result = await importSessionPlanWithAiAction({
        mode: "images",
        images: encodedImages,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      const manualImageWarning =
        "Grafiki ze zdjęć nie są wycinane automatycznie — dodaj je ręcznie w podglądzie.";
      const warnings = result.data.warnings.includes(manualImageWarning)
        ? result.data.warnings
        : [manualImageWarning, ...result.data.warnings];
      setDraft({
        ...result.data,
        warnings,
        blocks: result.data.blocks.map((block) => ({ ...block, image: null })),
      });
      setBlocks(
        result.data.blocks.map((block) => ({
          ...block,
          image: null,
          imagePath: null,
          clientId: crypto.randomUUID(),
        }))
      );
      setUnassignedImages([]);
      setPendingAiDraft(null);
      setStep("preview");
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się uporządkować stron z AI."));
    } finally {
      setAiLoading(false);
    }
  }

  async function handleOrganizePreviewTextWithAi() {
    if (!aiConsentGranted || aiLoading) return;
    const textToSend = sourceText.trim();
    if (!textToSend) {
      setError("Brak tekstu źródłowego do uporządkowania z AI.");
      return;
    }
    if (textToSend.length > AI_IMPORT_MAX_TEXT_LENGTH) {
      setError(
        `Tekst źródłowy przekracza limit ${AI_IMPORT_MAX_TEXT_LENGTH} znaków.`
      );
      return;
    }
    setAiLoading(true);
    setError(null);
    try {
      const result = await importSessionPlanWithAiAction({
        mode: "text",
        text: textToSend,
      });
      if (!result.success) {
        setError(result.error);
        return;
      }
      setPendingAiDraft(result.data);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się uporządkować tekstu z AI."));
    } finally {
      setAiLoading(false);
    }
  }

  function applyPendingAiDraft() {
    if (!pendingAiDraft) return;
    const merged = mergeAiPlanWithExistingImages(
      pendingAiDraft,
      blocks,
      unassignedImages
    );
    setDraft({
      ...pendingAiDraft,
      blocks: merged.blocks.map(({ clientId: _id, imagePath: _path, ...rest }) => {
        void _id;
        void _path;
        return rest;
      }),
    });
    setBlocks(merged.blocks);
    setUnassignedImages(merged.unassignedImages);
    setPendingAiDraft(null);
  }

  function assignUnassignedImageToBlock(imageIdx: number, targetClientId: string) {
    if (!targetClientId) return;
    const img = unassignedImages[imageIdx];
    if (!img) return;
    const targetBlock = blocks.find((b) => b.clientId === targetClientId);
    if (!targetBlock) return;
    const previousImg = targetBlock.image;
    setBlocks((current) =>
      current.map((b) =>
        b.clientId === targetClientId ? { ...b, image: img, imagePath: null } : b
      )
    );
    setUnassignedImages((current) => {
      const next = current.filter((_, idx) => idx !== imageIdx);
      if (previousImg) next.push(previousImg);
      return next;
    });
  }

  function moveBlockImage(fromClientId: string, targetValue: string) {
    const sourceBlock = blocks.find((b) => b.clientId === fromClientId);
    if (!sourceBlock?.image) return;
    const img = sourceBlock.image;
    if (targetValue === "unassigned") {
      setBlocks((current) =>
        current.map((b) => (b.clientId === fromClientId ? { ...b, image: null } : b))
      );
      setUnassignedImages((current) => [...current, img]);
      return;
    }
    if (!targetValue || targetValue === fromClientId) return;
    const targetBlock = blocks.find((b) => b.clientId === targetValue);
    if (!targetBlock) return;
    const displaced = targetBlock.image;
    setBlocks((current) =>
      current.map((b) => {
        if (b.clientId === fromClientId) return { ...b, image: displaced };
        if (b.clientId === targetValue) return { ...b, image: img, imagePath: null };
        return b;
      })
    );
  }

  function updateBlock(clientId: string, changes: Partial<EditableBlock>) {
    setBlocks((current) =>
      current.map((block) => (block.clientId === clientId ? { ...block, ...changes } : block))
    );
  }

  function moveBlock(clientId: string, direction: -1 | 1) {
    setBlocks((current) => {
      const idx = current.findIndex((b) => b.clientId === clientId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= current.length) return current;
      const next = [...current];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  }

  function removeBlock(clientId: string) {
    setBlocks((current) => current.filter((b) => b.clientId !== clientId));
  }

  function addBlock(part: SessionPlanPart) {
    if (blocks.length >= 30) return;
    setBlocks((current) => [
      ...current,
      {
        clientId: crypto.randomUUID(),
        part,
        title: "Nowe ćwiczenie",
        durationMin: null,
        description: null,
        organization: null,
        coachingPoints: null,
        image: null,
        imagePath: null,
        confidence: {},
      },
    ]);
  }

  function appendUnassignedToNotes() {
    if (!draft || !draft.unassignedText.trim()) return;
    setDraft({
      ...draft,
      notes: draft.notes
        ? `${draft.notes}\n${draft.unassignedText}`
        : draft.unassignedText,
      unassignedText: "",
    });
  }

  function requestSave() {
    if (!draft) return;
    setError(null);
    if (hasExistingContent && step !== "confirm") {
      setStep("confirm");
      return;
    }
    void handleConfirmSave();
  }

  async function handleConfirmSave() {
    if (!draft || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const blockInputs: SessionPlanBlockInput[] = [];
      const partCounters: Record<SessionPlanPart, number> = {
        wstepna: 0,
        glowna: 0,
        koncowa: 0,
      };

      for (const block of blocks) {
        let finalImagePath = block.imagePath;
        if (!finalImagePath && block.image?.blob) {
          const compressed = await compressImageToWebp(block.image.blob);
          finalImagePath = await uploadSessionPlanImage(compressed);
        }
        const position = partCounters[block.part];
        partCounters[block.part] += 1;
        blockInputs.push({
          part: block.part,
          position,
          exerciseId: null,
          title: block.title.trim() || "Ćwiczenie",
          durationMin: block.durationMin,
          description: block.description,
          organization: block.organization,
          coachingPoints: block.coachingPoints,
          imagePath: finalImagePath,
          diagram: block.diagram ?? null,
        });
      }

      const result = await importSessionPlanAction(trainingId, {
        goal: draft.goal || draft.topic || null,
        equipment: draft.equipmentOther,
        notes: draft.notes,
        gameObjective: draft.gameObjective,
        gamePrinciples: draft.gamePrinciples,
        actions: draft.actions,
        sessionNumber: draft.sessionNumber,
        playerCount: draft.playerCount,
        equipmentItems: draft.equipmentItems,
        blocks: blockInputs,
        saveExercisesToLibrary: saveToLibrary,
      });
      if (!result.success) {
        setError(result.error);
        setStep("preview");
        return;
      }

      await onImported({ exercisesAdded: result.data.exercisesAdded });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "Nie udało się zapisać importowanego konspektu."));
      setStep("preview");
    } finally {
      setSubmitting(false);
    }
  }

  const steps = [
    { key: "source" as const, label: "Źródło" },
    { key: "preview" as const, label: "Podgląd" },
    { key: "confirm" as const, label: "Zapis" },
  ];
  const currentStepIndex = steps.findIndex((item) => item.key === step);

  const stepBar = (
    <ol className="grid grid-cols-3 gap-1.5" aria-label="Etapy importu">
      {steps.map((item, idx) => {
        const isActive = item.key === step;
        const isDone = idx < currentStepIndex;
        return (
          <li
            key={item.key}
            aria-current={isActive ? "step" : undefined}
            className={`flex min-w-0 items-center justify-center gap-1.5 rounded-md border-2 px-2 py-1.5 font-heading text-xs uppercase ${
              isActive
                ? "border-foreground bg-primary text-primary-foreground"
                : isDone
                  ? "border-foreground/30 bg-muted text-foreground"
                  : "border-foreground/15 bg-background text-muted-foreground"
            }`}
          >
            <span className="font-mono text-xs">{idx + 1}.</span>
            <span className="truncate">{item.label}</span>
          </li>
        );
      })}
    </ol>
  );

  const dialogFooter =
    step === "source" ? (
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          disabled={readingFile || aiLoading}
          onClick={onClose}
          className="min-h-11 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:min-h-10"
        >
          Anuluj
        </button>
        {sourceMode === "text" && (
          <Button
            type="button"
            disabled={!rawText.trim()}
            onClick={handleAnalyze}
            className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
          >
            Analizuj tekst
          </Button>
        )}
        {sourceMode === "photo" && (
          <Button
            type="button"
            disabled={
              !aiConsentGranted || selectedImages.length === 0 || aiLoading || readingFile
            }
            onClick={() => void handleOrganizeImagesWithAi()}
            className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
          >
            {aiLoading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="size-4" aria-hidden="true" />
            )}
            {aiLoading ? "Porządkowanie…" : "Uporządkuj z AI"}
          </Button>
        )}
      </div>
    ) : step === "confirm" ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => setStep("preview")}
          className="min-h-11 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:min-h-10"
        >
          Wstecz
        </button>
        <Button
          type="button"
          disabled={submitting}
          onClick={() => void handleConfirmSave()}
          className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
        >
          {submitting ? "Zapisywanie…" : "Potwierdź"}
        </Button>
      </div>
    ) : (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => setStep("source")}
          className="min-h-11 rounded-lg border-2 border-foreground/20 px-3 font-heading text-xs uppercase sm:min-h-10 sm:px-4"
        >
          Wstecz
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="hidden min-h-10 rounded-lg border-2 border-foreground/20 px-4 font-heading text-xs uppercase sm:inline-flex sm:items-center"
          >
            Anuluj
          </button>
          <Button
            type="button"
            disabled={submitting || blocks.length === 0}
            onClick={requestSave}
            className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
          >
            {submitting ? "Zapisywanie…" : "Zapisz jako szkic"}
          </Button>
        </div>
      </div>
    );

  return (
    <>
      <SheetDialog
        title="Importuj konspekt"
        titleId="import-dialog-title"
        maxWidthClassName="sm:max-w-3xl"
        closeDisabled={submitting}
        closeOnEscape={diagramBlockId === null}
        closeOnBackdrop={diagramBlockId === null && step === "source" && !rawText.trim() && selectedImages.length === 0}
        onClose={onClose}
        headerExtra={stepBar}
        footer={dialogFooter}
      >
        <div className="space-y-4">
        {error && (
          <p role="alert" className="rounded-md border-2 border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
            {error}
          </p>
        )}

        {step === "source" && (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                aria-pressed={sourceMode === "text"}
                onClick={() => {
                  setSourceMode("text");
                  setError(null);
                }}
                className={`inline-flex min-h-14 w-full items-center justify-start rounded-lg border-2 px-4 font-heading text-sm uppercase sm:min-h-10 sm:w-auto sm:justify-center sm:px-3 sm:text-xs ${
                  sourceMode === "text"
                    ? "border-foreground bg-primary text-primary-foreground"
                    : "border-foreground/20 bg-background text-foreground"
                }`}
              >
                Wklej tekst
              </button>
              <button
                type="button"
                aria-pressed={sourceMode === "file"}
                onClick={() => {
                  setSourceMode("file");
                  setError(null);
                }}
                className={`inline-flex min-h-14 w-full items-center justify-start rounded-lg border-2 px-4 font-heading text-sm uppercase sm:min-h-10 sm:w-auto sm:justify-center sm:px-3 sm:text-xs ${
                  sourceMode === "file"
                    ? "border-foreground bg-primary text-primary-foreground"
                    : "border-foreground/20 bg-background text-foreground"
                }`}
              >
                Plik Word lub PDF
              </button>
              <button
                type="button"
                aria-pressed={sourceMode === "photo"}
                disabled={!aiConsentGranted}
                onClick={() => {
                  setSourceMode("photo");
                  setError(null);
                  setScanDetected(false);
                }}
                className={`inline-flex min-h-14 w-full items-center justify-start rounded-lg border-2 px-4 font-heading text-sm uppercase disabled:cursor-not-allowed disabled:border-foreground/15 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-70 sm:min-h-10 sm:w-auto sm:justify-center sm:px-3 sm:text-xs ${
                  sourceMode === "photo"
                    ? "border-foreground bg-primary text-primary-foreground"
                    : "border-foreground/20 bg-background text-foreground"
                }`}
              >
                Zdjęcie lub skan
              </button>
            </div>

            {!aiConsentGranted && <AiConsentNotice />}

            {sourceMode === "text" ? (
              <label className="block space-y-1 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                Tekst konspektu
                <textarea
                  rows={10}
                  value={rawText}
                  onChange={(event) => setRawText(event.target.value)}
                  placeholder="Wklej tutaj tekst konspektu z Worda, maila lub notatek…"
                  className={`${fieldClass} mt-1 resize-y font-sans normal-case text-foreground`}
                />
              </label>
            ) : sourceMode === "file" ? (
              <div className="space-y-4">
                <div className="rounded-lg border-2 border-dashed border-foreground/30 bg-background p-6 text-center">
                  <Upload className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium">
                    Wybierz plik .docx lub .pdf (maks. 15 MB)
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    Plik jest odczytywany wyłącznie w przeglądarce — nie trafia na serwer.
                  </p>
                  <label
                    className={`mt-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-foreground bg-primary px-4 font-heading text-xs uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] ${
                      readingFile ? "pointer-events-none opacity-60" : ""
                    }`}
                  >
                    {readingFile && (
                      <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                    )}
                    {readingFile ? "Odczytywanie…" : "Wybierz plik"}
                    <input
                      type="file"
                      accept=".docx,.pdf,.doc"
                      disabled={readingFile}
                      onChange={(event) => void handleFileSelect(event)}
                      className="sr-only"
                      aria-label="Plik konspektu Word lub PDF"
                    />
                  </label>
                </div>

                {scanDetected && selectedImages.length > 0 && (
                  <div className="space-y-3 rounded-lg border-2 border-bib bg-bib/15 p-4">
                    <p className="text-sm font-medium">
                      Ten PDF nie ma warstwy tekstu (wygląda jak skan). Wyrenderowano{" "}
                      {selectedImages.length}{" "}
                      {selectedImages.length === 1 ? "stronę" : "strony"} do obrazów.
                      Grafiki ze skanu dodaj ręcznie w podglądzie.
                    </p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {selectedImages.map((img, idx) => (
                        <div
                          key={`${img.name}-${idx}`}
                          className="rounded-md border-2 border-foreground/15 bg-card p-1.5"
                        >
                          <ImageBlobPreview blob={img.blob} alt={img.name} />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {!aiConsentGranted ? <AiConsentNotice /> : <span />}
                      <Button
                        type="button"
                        disabled={!aiConsentGranted || aiLoading}
                        onClick={() => void handleOrganizeImagesWithAi()}
                        className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-10"
                      >
                        {aiLoading ? (
                          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="size-4" aria-hidden="true" />
                        )}
                        {aiLoading ? "Porządkowanie…" : "Uporządkuj z AI"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border-2 border-dashed border-foreground/30 bg-background p-6 text-center">
                  <Camera className="mx-auto size-8 text-muted-foreground" aria-hidden="true" />
                  <p className="mt-2 text-sm font-medium">
                    Dodaj zdjęcia stron lub skan (maks. {AI_IMPORT_MAX_IMAGES} strony)
                  </p>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    Obrazy są zmniejszane w przeglądarce (maks. 1600 px). Grafiki ze zdjęć nie są wycinane automatycznie — dodaj je ręcznie w podglądzie.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <label
                      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-foreground bg-primary px-4 font-heading text-xs uppercase text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] ${
                        readingFile || selectedImages.length >= AI_IMPORT_MAX_IMAGES
                          ? "pointer-events-none opacity-60"
                          : ""
                      }`}
                    >
                      {readingFile && (
                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                      )}
                      Wybierz zdjęcia
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={readingFile || selectedImages.length >= AI_IMPORT_MAX_IMAGES}
                        onChange={(event) => void handlePhotoSelect(event)}
                        className="sr-only"
                        aria-label="Zdjęcia konspektu"
                      />
                    </label>
                    <label
                      className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border-2 border-foreground/30 bg-card px-4 font-heading text-xs uppercase hover:border-foreground ${
                        readingFile || selectedImages.length >= AI_IMPORT_MAX_IMAGES
                          ? "pointer-events-none opacity-60"
                          : ""
                      }`}
                    >
                      <Camera className="size-4" aria-hidden="true" />
                      Zrób zdjęcie
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={readingFile || selectedImages.length >= AI_IMPORT_MAX_IMAGES}
                        onChange={(event) => void handlePhotoSelect(event)}
                        className="sr-only"
                        aria-label="Zrób zdjęcie konspektu"
                      />
                    </label>
                  </div>
                </div>

                {selectedImages.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {selectedImages.map((img, idx) => (
                      <div
                        key={`${img.name}-${idx}`}
                        className="space-y-2 rounded-md border-2 border-foreground/15 bg-background p-2"
                      >
                        <ImageBlobPreview blob={img.blob} alt={img.name} />
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedImages((current) =>
                              current.filter((_, i) => i !== idx)
                            )
                          }
                          className="min-h-11 w-full rounded border-2 border-destructive/30 px-2 font-heading text-xs uppercase text-destructive sm:min-h-8"
                        >
                          Usuń
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {step === "confirm" && (
          <div className="space-y-4">
            <p className="rounded-lg border-2 border-bib bg-bib/15 p-4 text-sm font-medium text-foreground">
              Import zastąpi obecną treść konspektu.
            </p>
          </div>
        )}

        {step === "preview" && draft && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border-2 border-foreground/15 bg-muted/40 p-3">
              <div className="space-y-1">
                <p className="font-heading text-xs uppercase">Porządkowanie z AI</p>
                {!aiConsentGranted ? (
                  <AiConsentNotice />
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Wynik AI zastąpi bieżący szkic dopiero po Twoim potwierdzeniu.
                  </p>
                )}
              </div>
              <Button
                type="button"
                variant="outline"
                disabled={!aiConsentGranted || !sourceText.trim() || aiLoading || submitting}
                onClick={() => void handleOrganizePreviewTextWithAi()}
                className="min-h-11 border-2 border-foreground/30 font-heading text-xs uppercase sm:min-h-10"
              >
                {aiLoading ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="size-4" aria-hidden="true" />
                )}
                {aiLoading ? "Porządkowanie…" : "Uporządkuj z AI"}
              </Button>
            </div>

            {pendingAiDraft && (
              <div className="space-y-2 rounded-md border-2 border-bib bg-bib/15 p-3">
                <p className="text-sm font-medium text-foreground">
                  AI przygotowało propozycję ({pendingAiDraft.blocks.length}{" "}
                  {pendingAiDraft.blocks.length === 1 ? "blok" : "bloków"}). Zastąpić obecny szkic?
                  Przypisane grafiki zostaną zachowane przy blokach o tym samym tytule lub trafią do
                  sekcji „Grafiki bez przypisania”.
                </p>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingAiDraft(null)}
                    className="min-h-11 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase sm:min-h-9"
                  >
                    Anuluj
                  </button>
                  <Button
                    type="button"
                    onClick={applyPendingAiDraft}
                    className="min-h-11 border-2 border-foreground font-heading text-xs uppercase shadow-[2px_2px_0_0_var(--foreground)] sm:min-h-9"
                  >
                    Zastąp szkic wynikiem AI
                  </Button>
                </div>
              </div>
            )}

            {draft.warnings.length > 0 && (
              <div className="rounded-md border-2 border-bib bg-bib/15 p-3 text-xs">
                {draft.warnings.length > 2 ? (
                  <>
                    <button
                      type="button"
                      aria-expanded={warningsExpanded}
                      onClick={() => setWarningsExpanded((v) => !v)}
                      className="flex min-h-11 w-full items-center justify-between gap-2 text-left font-heading uppercase sm:min-h-8"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                        Ostrzeżenia ({draft.warnings.length})
                      </span>
                      <ChevronDown
                        className={`size-4 shrink-0 transition-transform ${warningsExpanded ? "rotate-180" : ""}`}
                        aria-hidden="true"
                      />
                    </button>
                    {warningsExpanded && (
                      <ul className="mt-2 list-disc space-y-0.5 pl-4 font-mono">
                        {draft.warnings.map((warning, idx) => (
                          <li key={idx}>{warning}</li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <div className="space-y-1">
                    <p className="inline-flex items-center gap-1.5 font-heading uppercase">
                      <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                      Ostrzeżenia ({draft.warnings.length})
                    </p>
                    <ul className="list-disc space-y-0.5 pl-4 font-mono">
                      {draft.warnings.map((warning, idx) => (
                        <li key={idx}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            <section className="grid gap-3 rounded-md border-2 border-foreground/15 bg-background p-3 sm:grid-cols-2">
              <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                Cel treningu
                <textarea
                  rows={2}
                  maxLength={500}
                  value={draft.goal ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, goal: event.target.value || null })
                  }
                  className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                />
              </label>

              {isPzpn ? (
                <>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Cel gry
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.gameObjective ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, gameObjective: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Zasady gry
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.gamePrinciples ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, gamePrinciples: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                  <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                    Działania
                    <textarea
                      rows={2}
                      maxLength={500}
                      value={draft.actions ?? ""}
                      onChange={(event) =>
                        setDraft({ ...draft, actions: event.target.value || null })
                      }
                      className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                    />
                  </label>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <button
                    type="button"
                    aria-expanded={showMoreDetails}
                    onClick={() => setShowMoreDetails((v) => !v)}
                    className="font-heading text-xs uppercase tracking-wide text-primary"
                  >
                    Więcej szczegółów
                  </button>
                  {showMoreDetails && (
                    <div className="mt-2 grid gap-2">
                      <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
                        Cel gry
                        <input
                          value={draft.gameObjective ?? ""}
                          maxLength={500}
                          onChange={(event) =>
                            setDraft({ ...draft, gameObjective: event.target.value || null })
                          }
                          className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                        />
                      </label>
                      <label className="font-heading text-xs uppercase tracking-wide text-muted-foreground">
                        Działania
                        <input
                          value={draft.actions ?? ""}
                          maxLength={500}
                          onChange={(event) =>
                            setDraft({ ...draft, actions: event.target.value || null })
                          }
                          className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}

              <label className="sm:col-span-2 font-heading text-xs uppercase tracking-wide text-muted-foreground">
                Notatki
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={draft.notes ?? ""}
                  onChange={(event) =>
                    setDraft({ ...draft, notes: event.target.value || null })
                  }
                  className={`${fieldClass} mt-1 font-sans normal-case text-foreground`}
                />
              </label>
            </section>

            {draft.unassignedText.trim().length > 0 && (
              <section className="space-y-2 rounded-md border-2 border-foreground/20 bg-muted/40 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-heading text-sm uppercase">Nieprzypisany tekst</h3>
                  <button
                    type="button"
                    onClick={appendUnassignedToNotes}
                    className="min-h-11 rounded-md border-2 border-foreground/20 bg-card px-3 font-heading text-xs uppercase hover:border-foreground sm:min-h-9"
                  >
                    Dodaj do notatek
                  </button>
                </div>
                <p className="whitespace-pre-line font-mono text-xs text-muted-foreground">
                  {draft.unassignedText}
                </p>
              </section>
            )}

            {unassignedImages.length > 0 && (
              <section className="space-y-3 rounded-md border-2 border-foreground/20 bg-muted/40 p-3">
                <h3 className="font-heading text-sm uppercase">Grafiki bez przypisania</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {unassignedImages.map((img, idx) => (
                    <div
                      key={`${img.name}-${idx}`}
                      className="space-y-2 rounded-md border-2 border-foreground/15 bg-card p-2"
                    >
                      <ImageBlobPreview blob={img.blob} alt={img.name} />
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          defaultValue=""
                          aria-label={`Przypisz grafikę ${img.name}`}
                          onChange={(event) =>
                            assignUnassignedImageToBlock(idx, event.target.value)
                          }
                          className={`${fieldClass} flex-1 text-xs`}
                        >
                          <option value="">Przenieś do bloku…</option>
                          {blocks.map((target) => (
                            <option key={target.clientId} value={target.clientId}>
                              {target.title}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setUnassignedImages((current) =>
                              current.filter((_, i) => i !== idx)
                            )
                          }
                          className="min-h-11 rounded-md border-2 border-destructive/30 px-2.5 font-heading text-xs uppercase text-destructive sm:min-h-9"
                        >
                          Usuń
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <div className="space-y-4">
              {SESSION_PLAN_PARTS.map((part) => {
                const partBlocks = blocks.filter((b) => b.part === part);
                return (
                  <section key={part} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-foreground/15 pb-1">
                      <h3 className="font-heading text-lg uppercase">{PART_LABELS[part]}</h3>
                      <button
                        type="button"
                        disabled={blocks.length >= 30}
                        onClick={() => addBlock(part)}
                        className="inline-flex min-h-11 items-center gap-1 rounded-md border-2 border-foreground/20 bg-card px-2.5 font-heading text-xs uppercase disabled:opacity-50 sm:min-h-9"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        Dodaj blok
                      </button>
                    </div>
                    {partBlocks.map((block) => {
                      const needsReview =
                        block.confidence.part === "guess" ||
                        block.confidence.title === "guess" ||
                        block.confidence.durationMin === "guess" ||
                        block.confidence.description === "guess";
                      const isExpanded = Boolean(expandedBlockIds[block.clientId]);
                      const hasImage = Boolean(block.image || block.imagePath);
                      return (
                      <article
                        key={block.clientId}
                        className={`space-y-2 rounded-md border-2 bg-background p-3 ${
                          block.confidence.part === "guess" ? guessClass : "border-foreground/15"
                        }`}
                      >
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedBlockIds((current) => ({
                              ...current,
                              [block.clientId]: !current[block.clientId],
                            }))
                          }
                          className="flex min-h-11 w-full items-center gap-2 text-left sm:hidden"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-muted-foreground">
                              <span>{PART_LABELS[block.part]}</span>
                              <span>·</span>
                              <span>{block.durationMin !== null ? `${block.durationMin} min` : "brak czasu"}</span>
                              {hasImage && (
                                <ImageIcon className="size-3.5 text-foreground" aria-label="Ma grafikę" />
                              )}
                              {needsReview && (
                                <span className="rounded border border-bib bg-bib/20 px-1.5 py-0.5 font-heading text-xs uppercase text-foreground">
                                  do sprawdzenia
                                </span>
                              )}
                            </div>
                            <p className="truncate font-heading text-base uppercase text-foreground">
                              {block.title || "Bez tytułu"}
                            </p>
                          </div>
                          <ChevronDown
                            className={`size-4 shrink-0 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            aria-hidden="true"
                          />
                        </button>

                        <div className={`${isExpanded ? "space-y-2" : "hidden"} sm:block sm:space-y-2`}>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                          <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[1fr_7rem_9rem]">
                            <input
                              value={block.title}
                              maxLength={120}
                              aria-label="Nazwa ćwiczenia"
                              onChange={(event) =>
                                updateBlock(block.clientId, { title: event.target.value })
                              }
                              className={`${fieldClass} ${
                                block.confidence.title === "guess" ? guessClass : ""
                              }`}
                            />
                            <input
                              type="number"
                              min={1}
                              max={120}
                              value={block.durationMin ?? ""}
                              aria-label={`Czas: ${block.title}`}
                              placeholder="min"
                              onChange={(event) =>
                                updateBlock(block.clientId, {
                                  durationMin:
                                    event.target.value === "" ? null : Number(event.target.value),
                                })
                              }
                              className={`${fieldClass} font-mono ${
                                block.confidence.durationMin === "guess" ? guessClass : ""
                              }`}
                            />
                            <select
                              value={block.part}
                              aria-label={`Część: ${block.title}`}
                              onChange={(event) =>
                                updateBlock(block.clientId, {
                                  part: event.target.value as SessionPlanPart,
                                  confidence: { ...block.confidence, part: "sure" },
                                })
                              }
                              className={fieldClass}
                            >
                              {SESSION_PLAN_PARTS.map((p) => (
                                <option key={p} value={p}>
                                  {PART_LABELS[p]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex shrink-0 flex-row gap-1 sm:flex-col">
                            <button
                              type="button"
                              aria-label={`Przesuń wyżej: ${block.title}`}
                              onClick={() => moveBlock(block.clientId, -1)}
                              className="flex size-11 items-center justify-center rounded border-2 border-foreground/20 sm:size-9"
                            >
                              <ArrowUp className="size-4 sm:size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Przesuń niżej: ${block.title}`}
                              onClick={() => moveBlock(block.clientId, 1)}
                              className="flex size-11 items-center justify-center rounded border-2 border-foreground/20 sm:size-9"
                            >
                              <ArrowDown className="size-4 sm:size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Usuń: ${block.title}`}
                              onClick={() => removeBlock(block.clientId)}
                              className="flex size-11 items-center justify-center rounded border-2 border-destructive/30 text-destructive sm:size-9"
                            >
                              <Trash2 className="size-4 sm:size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          maxLength={2000}
                          value={block.description ?? ""}
                          placeholder="Opis / przebieg"
                          onChange={(event) =>
                            updateBlock(block.clientId, {
                              description: event.target.value || null,
                            })
                          }
                          className={`${fieldClass} ${
                            block.confidence.description === "guess" ? guessClass : ""
                          }`}
                        />
                        <div className="grid gap-2 sm:grid-cols-2">
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={block.organization ?? ""}
                            placeholder="Organizacja / pole gry"
                            onChange={(event) =>
                              updateBlock(block.clientId, {
                                organization: event.target.value || null,
                              })
                            }
                            className={fieldClass}
                          />
                          <textarea
                            rows={2}
                            maxLength={1000}
                            value={block.coachingPoints ?? ""}
                            placeholder="Wskazówki"
                            onChange={(event) =>
                              updateBlock(block.clientId, {
                                coachingPoints: event.target.value || null,
                              })
                            }
                            className={fieldClass}
                          />
                        </div>
                        {block.image && (
                          <div className="space-y-2 rounded-md border-2 border-foreground/15 bg-card p-2">
                            <ImageBlobPreview blob={block.image.blob} alt={`Grafika: ${block.title}`} />
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={block.clientId}
                                aria-label={`Przenieś grafikę z bloku ${block.title}`}
                                onChange={(event) =>
                                  moveBlockImage(block.clientId, event.target.value)
                                }
                                className={`${fieldClass} flex-1 text-xs`}
                              >
                                <option value={block.clientId}>W tym bloku</option>
                                <option value="unassigned">Grafiki bez przypisania</option>
                                {blocks
                                  .filter((target) => target.clientId !== block.clientId)
                                  .map((target) => (
                                    <option key={target.clientId} value={target.clientId}>
                                      {target.title}
                                    </option>
                                  ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => updateBlock(block.clientId, { image: null })}
                                className="min-h-11 rounded-md border-2 border-destructive/30 px-2.5 font-heading text-xs uppercase text-destructive sm:min-h-9"
                              >
                                Usuń
                              </button>
                            </div>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          {!block.imagePath && !block.image && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => setDiagramBlockId(block.clientId)}
                              className="inline-flex min-h-11 items-center gap-2 rounded-md border-2 border-foreground bg-background px-3 font-heading text-xs uppercase tracking-wide shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-50 sm:min-h-10"
                            >
                              <PenTool className="size-4" aria-hidden="true" />
                              Narysuj schemat
                            </button>
                          )}
                          <ImageUpload
                            value={block.imagePath}
                            onChange={(imagePath) =>
                              updateBlock(block.clientId, {
                                imagePath,
                                diagram: imagePath === null ? null : block.diagram ?? null,
                              })
                            }
                            disabled={submitting}
                          />
                        </div>
                        </div>
                      </article>
                      );
                    })}
                  </section>
                );
              })}
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border-2 border-foreground/15 bg-background p-3 text-sm sm:min-h-10">
              <input
                type="checkbox"
                checked={saveToLibrary}
                onChange={(event) => setSaveToLibrary(event.target.checked)}
                className="size-4 accent-primary"
              />
              Zapisz ćwiczenia także do biblioteki klubu
            </label>
          </div>
        )}
        </div>
      </SheetDialog>
      {diagramBlockId !== null && (
        <DrillEditor
          open
          initialDiagram={
            blocks.find((b) => b.clientId === diagramBlockId)?.diagram ?? null
          }
          hasExistingImage={false}
          onCancel={() => setDiagramBlockId(null)}
          onSave={({ imagePath, diagram }) => {
            updateBlock(diagramBlockId, { imagePath, diagram, image: null });
            setDiagramBlockId(null);
          }}
        />
      )}
    </>
  );
}
