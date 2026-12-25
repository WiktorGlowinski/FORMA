export interface PdfReadResult {
  text: string;
  warnings: string[];
  isScan: boolean;
}

interface PdfTextItem {
  str: string;
  transform: number[];
  width?: number;
}

function isPdfTextItem(item: unknown): item is PdfTextItem {
  if (item === null || typeof item !== "object") return false;
  return (
    "str" in item &&
    typeof item.str === "string" &&
    "transform" in item &&
    Array.isArray(item.transform)
  );
}

/**
 * Odczytuje tekst z PDF wyłącznie w przeglądarce za pomocą `pdfjs-dist`.
 * Składa linie po współrzędnej Y i kolumny po X.
 */
export async function readPdfSessionPlan(file: Blob): Promise<PdfReadResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const lines: string[] = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();
    const items: PdfTextItem[] = [];
    for (const rawItem of content.items) {
      if (isPdfTextItem(rawItem) && rawItem.str.trim().length > 0) {
        items.push(rawItem);
      }
    }

    // Grupuj elementy w wiersze na podstawie pozycji Y (transform[5]).
    const rows: Array<{ y: number; items: Array<{ x: number; text: string }> }> = [];
    for (const item of items) {
      const x = item.transform[4] ?? 0;
      const y = item.transform[5] ?? 0;
      let row = rows.find((candidate) => Math.abs(candidate.y - y) <= 4);
      if (!row) {
        row = { y, items: [] };
        rows.push(row);
      }
      row.items.push({ x, text: item.str.trim() });
    }

    // Sortuj wiersze od góry strony do dołu, a wewnątrz wiersza od lewej do prawej.
    rows.sort((a, b) => b.y - a.y);
    for (const row of rows) {
      row.items.sort((a, b) => a.x - b.x);
      let line = "";
      let prevX: number | null = null;
      for (const part of row.items) {
        if (prevX !== null && part.x - prevX > 40) {
          line += " | ";
        } else if (line.length > 0) {
          line += " ";
        }
        line += part.text;
        prevX = part.x;
      }
      if (line.trim()) lines.push(line.trim());
    }
  }

  const text = lines.join("\n");
  const isScan = text.replace(/\s+/g, "").length < 15;
  const warnings = ["Grafiki z PDF dodaj ręcznie w podglądzie."];
  if (isScan) {
    warnings.unshift("To skan. Użyj opcji Uporządkuj z AI.");
  }

  return { text, warnings, isScan };
}
