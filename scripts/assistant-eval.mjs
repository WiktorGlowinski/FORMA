import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

// Uruchamianie ręczne (Node 22+ z obsługą --experimental-strip-types lub przez tsx):
// node --env-file=.env.local --experimental-strip-types scripts/assistant-eval.mjs

const ROOT = process.cwd();
const QUESTIONS_PATH = path.join(ROOT, "docs", "asystent", "pytania-testowe.md");
const KNOWLEDGE_DIR = path.join(ROOT, "docs", "asystent");

function parseQuestions(markdown) {
  const rows = [];
  for (const rawLine of markdown.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 5) continue;
    if (cells[0] === "nr" || /^-+$/.test(cells[0])) continue;
    const expected = cells[3]
      .split(";")
      .map((item) => item.trim())
      .filter(Boolean);
    rows.push({
      nr: cells[0],
      role: cells[1],
      question: cells[2],
      expected,
      category: cells[4],
    });
  }
  return rows;
}

function loadKnowledge(role, cache) {
  if (!cache.common) {
    cache.common = readFileSync(path.join(KNOWLEDGE_DIR, "wspolne.md"), "utf8").trim();
  }
  if (!cache.roles.has(role)) {
    cache.roles.set(role, readFileSync(path.join(KNOWLEDGE_DIR, `${role}.md`), "utf8").trim());
  }
  return `${cache.common}\n\n---\n\n${cache.roles.get(role)}`;
}

async function main() {
  if (!process.env.GEMINI_API_KEY) {
    console.error("Brak GEMINI_API_KEY. Uruchom z --env-file=.env.local.");
    process.exit(1);
  }

  const planModule = await import(pathToFileURL(path.join(ROOT, "lib", "assistant", "plan.ts")).href);
  const { requestAssistantPlan } = planModule;
  const markdown = readFileSync(QUESTIONS_PATH, "utf8");
  const questions = parseQuestions(markdown);
  const cache = { common: "", roles: new Map() };

  let passed = 0;
  const failures = [];

  for (const item of questions) {
    try {
      const knowledge = loadKnowledge(item.role, cache);
      const plan = await requestAssistantPlan(item.question, [], item.role, knowledge);
      const replyLower = plan.reply.toLocaleLowerCase("pl-PL");
      const missing = item.expected.filter(
        (phrase) => !replyLower.includes(phrase.toLocaleLowerCase("pl-PL"))
      );
      const hasGuess = /\bprawdopodobnie\b|\bchyba\b|\bzapewne\b/i.test(plan.reply);

      if (missing.length === 0 && !(item.category === "FORMA" && hasGuess)) {
        passed++;
        console.log(`[OK] #${item.nr} (${item.role}) [${plan.action}]`);
      } else {
        failures.push({ ...item, action: plan.action, reply: plan.reply, missing, hasGuess });
        console.log(
          `[FAIL] #${item.nr} (${item.role}) [${plan.action}] brak: ${missing.join(", ") || "—"}${hasGuess ? " | użyto zgadywania" : ""}`
        );
      }
    } catch (error) {
      failures.push({
        ...item,
        action: "error",
        reply: error instanceof Error ? error.message : String(error),
        missing: item.expected,
        hasGuess: false,
      });
      console.log(`[ERR] #${item.nr} (${item.role}): ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log(`\nPodsumowanie: ${passed}/${questions.length} przeszło, ${failures.length} do poprawy.`);
  if (failures.length > 0) {
    console.log("\nSzczegóły braków:");
    for (const fail of failures) {
      console.log(`- #${fail.nr} [${fail.role}] ${fail.question}`);
      console.log(`  Brakuje: ${fail.missing.join(", ") || "—"}${fail.hasGuess ? " | zgadywanie w odpowiedzi" : ""}`);
      console.log(`  Odpowiedź: ${fail.reply}`);
    }
    process.exitCode = 1;
  }
}

void main();
