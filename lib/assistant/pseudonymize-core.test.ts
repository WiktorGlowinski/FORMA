import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createPlayerPseudonymizer,
  requestPlanWithPseudonymizedPlayers,
} from "@/lib/assistant/pseudonymize-core";

describe("createPlayerPseudonymizer", () => {
  const pseudonymizer = createPlayerPseudonymizer([
    { firstName: "Jan", lastName: "Kowalski" },
    { firstName: "Łukasz", lastName: "Żółć" },
  ]);

  it("zastępuje imię z nazwiskiem, samo nazwisko i jego polską odmianę", () => {
    assert.equal(
      pseudonymizer.pseudonymize("JAN KOWALSKI, Kowalski, Kowalskiego"),
      "[Zawodnik 1], [Zawodnik 1], [Zawodnik 1]"
    );
  });

  it("dopasowuje nazwy także bez polskich znaków i bez względu na wielkość liter", () => {
    assert.equal(
      pseudonymizer.pseudonymize("LUKASZ ZOLC oraz zolc"),
      "[Zawodnik 2] oraz [Zawodnik 2]"
    );
  });

  it("nie zastępuje fragmentów dłuższych, niepowiązanych słów", () => {
    assert.equal(
      pseudonymizer.pseudonymize("Kowalewski i Kowalskowski"),
      "Kowalewski i Kowalskowski"
    );
  });

  it("odtwarza znaczniki w odpowiedzi i zagnieżdżonych danych", () => {
    const marker = pseudonymizer.pseudonymize("Jan Kowalski");
    assert.equal(pseudonymizer.restoreText(`Wynik: ${marker}`), "Wynik: Jan Kowalski");
    assert.deepEqual(
      pseudonymizer.restoreData({ reply: marker, nested: ["[Zawodnik 2]"] }),
      {
        reply: "Jan Kowalski",
        nested: ["Łukasz Żółć"],
      }
    );
  });

  it("przed wywołaniem modelu pseudonimizuje wiadomość i historię, a potem odtwarza plan", async () => {
    let capturedMessage = "";
    let capturedHistory: Array<{ role: "user" | "assistant"; content: string }> = [];
    const result = await requestPlanWithPseudonymizedPlayers(
      "Co wiesz o Janie Kowalskim?",
      [{ role: "user", content: "Wcześniej pytałem o Kowalskiego." }],
      [{ firstName: "Jan", lastName: "Kowalski" }],
      async (message, history) => {
        capturedMessage = message;
        capturedHistory = history;
        return {
          reply: "Oto [Zawodnik 1].",
          action: "search_players",
          data: { playerName: "[Zawodnik 1]" },
        };
      }
    );

    assert.equal(capturedMessage.includes("Kowalski"), false);
    assert.equal(capturedHistory[0]?.content.includes("Kowalski"), false);
    assert.equal(result.reply, "Oto Jan Kowalski.");
    assert.deepEqual(result.data, { playerName: "Jan Kowalski" });
  });
});
