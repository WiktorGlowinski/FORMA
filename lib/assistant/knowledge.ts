import "server-only";

import { readFileSync } from "node:fs";
import path from "node:path";
import type { AssistantRole } from "@/lib/assistant/app-map";

const KNOWLEDGE_DIR = path.join(process.cwd(), "docs", "asystent");

let commonCache: string | null = null;
const roleCache = new Map<AssistantRole, string>();

function readKnowledgeFile(fileName: string): string {
  return readFileSync(path.join(KNOWLEDGE_DIR, fileName), "utf8").trim();
}

/**
 * Zwraca treść wspolne.md oraz pliku wiedzy dla wskazanej roli.
 * Pliki są wczytywane z dysku raz na proces (cache w module).
 */
export function getAssistantKnowledge(role: AssistantRole): string {
  if (commonCache === null) {
    commonCache = readKnowledgeFile("wspolne.md");
  }
  let roleContent = roleCache.get(role);
  if (roleContent === undefined) {
    roleContent = readKnowledgeFile(`${role}.md`);
    roleCache.set(role, roleContent);
  }
  return `${commonCache}\n\n---\n\n${roleContent}`;
}
