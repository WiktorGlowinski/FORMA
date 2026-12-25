import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AI_IMPORT_INVALID_JSON_ERROR,
  validateAiImportedSessionPlan,
} from "@/lib/session-plan-import/validate-ai";

describe("validateAiImportedSessionPlan", () => {
  it("waliduje poprawny JSON, odrzuca nieznane pola i ucina nadmiar", () => {
    const raw = JSON.stringify({
      topic: "T".repeat(200),
      goal: "G".repeat(600),
      gameObjective: "Cel gry",
      gamePrinciples: "Zasady",
      actions: "Działania",
      sessionNumber: 12,
      playerCount: 16,
      ageGroup: "U13",
      equipmentItems: Array.from({ length: 25 }, (_, i) => ({
        name: `Pachołki ${i}`,
        qty: i === 0 ? 9999 : 10,
        extra: "odrzucone",
      })),
      equipmentOther: "Kamizelki",
      notes: "Uwagi",
      unknownTopLevel: "nie powinno przejść",
      blocks: [
        {
          part: "wstepna",
          title: "B".repeat(150),
          durationMin: 15,
          description: "Opis",
          organization: "Pole 20x20",
          coachingPoints: "Tempo",
          image: { blob: "nie wolno" },
          secret: "odrzucone",
          confidence: { part: "sure", title: "guess", durationMin: "invalid" },
        },
        {
          part: "nieznana",
          title: "Berek",
          durationMin: 500,
          description: null,
          organization: null,
          coachingPoints: null,
        },
      ],
      unassignedText: "Luźny tekst",
      warnings: ["Uwaga 1", "", 123],
    });

    const result = validateAiImportedSessionPlan(raw);
    assert.equal(result.success, true);
    if (!result.success) return;

    assert.equal(result.data.topic?.length, 120);
    assert.equal(result.data.goal?.length, 500);
    assert.equal(result.data.gameObjective, "Cel gry");
    assert.equal(result.data.sessionNumber, 12);
    assert.equal(result.data.playerCount, 16);
    assert.equal(result.data.equipmentItems.length, 20);
    assert.equal(result.data.equipmentItems[0]?.qty, null);
    assert.equal("unknownTopLevel" in result.data, false);
    assert.equal(result.data.blocks.length, 2);
    assert.equal(result.data.blocks[0]?.title.length, 120);
    assert.equal("image" in result.data.blocks[0]!, false);
    assert.equal("secret" in result.data.blocks[0]!, false);
    assert.deepEqual(result.data.blocks[0]?.confidence, {
      part: "sure",
      title: "guess",
    });
    assert.equal(result.data.blocks[1]?.part, "glowna");
    assert.equal(result.data.blocks[1]?.durationMin, null);
    assert.deepEqual(result.data.warnings, ["Uwaga 1"]);
  });

  it("zwraca czytelny błąd dla niepoprawnego JSON-a", () => {
    const result = validateAiImportedSessionPlan("{to nie jest json");
    assert.deepEqual(result, {
      success: false,
      error: AI_IMPORT_INVALID_JSON_ERROR,
    });
  });

  it("zwraca czytelny błąd gdy JSON nie jest obiektem", () => {
    const result = validateAiImportedSessionPlan("[]");
    assert.deepEqual(result, {
      success: false,
      error: AI_IMPORT_INVALID_JSON_ERROR,
    });
  });
});
