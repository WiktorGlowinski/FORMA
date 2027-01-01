import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join, relative, sep } from "node:path";
import { describe, it } from "node:test";

const root = process.cwd();
const loadingWords = /Ładowanie|Wczytywanie/;

function findTsxFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return findTsxFiles(path);
    return entry.isFile() && /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function removeAllowedLoadingText(source: string): string {
  return source
    .replace(/label=(?:"[^"]*"|\{`[^`]*`\})/g, "")
    .replace(/<span\b(?=[^>]*className="[^"]*\bsr-only\b)[^>]*>[\s\S]*?<\/span>/g, "")
    .replace(/<(?:button|Button)\b[^>]*>[\s\S]*?<\/(?:button|Button)>/g, "");
}

describe("stany ładowania oparte na szkieletach", () => {
  it("nie pokazuje tekstu ładowania poza etykietami statusu i stanami przycisków", () => {
    const files = ["app", "components"].flatMap((directory) =>
      findTsxFiles(join(root, directory)),
    );
    const failures: string[] = [];

    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const relativePath = relative(root, file);

      if (loadingWords.test(removeAllowedLoadingText(source))) {
        failures.push(`${relativePath}: widoczny tekst poza etykietą lub przyciskiem`);
      }

      if (
        relativePath.startsWith(`app${sep}`)
        && basename(file) === "loading.tsx"
        && loadingWords.test(source)
      ) {
        failures.push(`${relativePath}: tekst widoczny w pliku loading.tsx`);
      }

      for (const match of source.matchAll(/fallback\s*=\s*\{([^}]*)\}/g)) {
        if (loadingWords.test(removeAllowedLoadingText(match[1]))) {
          failures.push(`${relativePath}: tekst widoczny w fallback Suspense`);
        }
      }
    }

    const loadingRegion = readFileSync(
      join(root, "components", "ui", "skeleton.tsx"),
      "utf8",
    );
    assert.match(loadingRegion, /<span className="sr-only">\{label\}<\/span>/);
    assert.deepEqual(failures, []);
  });
});
