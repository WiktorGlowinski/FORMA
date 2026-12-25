import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DRILL_DIAGRAM_MAX_ELEMENTS,
  DRILL_DIAGRAM_VERSION,
  type DrillDiagram,
} from "@/lib/drill-diagram/types";
import {
  parseStoredDrillDiagram,
  validateDrillDiagram,
} from "@/lib/drill-diagram/validate";

function sampleDiagram(): DrillDiagram {
  return {
    version: DRILL_DIAGRAM_VERSION,
    pitch: "half",
    elements: [
      { id: "p1", type: "player", team: "a", label: "9", x: 250, y: 400, rotation: 0, scale: 1 },
      { id: "p2", type: "player", team: "b", label: "4", x: 600, y: 400, rotation: 0, scale: 1 },
      { id: "c1", type: "cone", x: 400, y: 500, rotation: 15, scale: 1 },
      {
        id: "a1",
        type: "arrow",
        kind: "pass",
        x: 250,
        y: 400,
        rotation: 0,
        scale: 1,
        points: [
          { x: 250, y: 400 },
          { x: 600, y: 400 },
        ],
      },
      { id: "z1", type: "zone", x: 500, y: 300, rotation: 0, scale: 1, width: 200, height: 150, color: "neutral" },
      { id: "t1", type: "text", x: 500, y: 120, rotation: 0, scale: 1, text: "Pressing wysoki" },
    ],
  };
}

describe("validateDrillDiagram", () => {
  it("akceptuje poprawną scenę", () => {
    const input = sampleDiagram();
    const result = validateDrillDiagram(input);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.value.version, 1);
      assert.equal(result.value.pitch, "half");
      assert.equal(result.value.elements.length, 6);
    }
  });

  it("odrzuca nieznany typ elementu", () => {
    const input = {
      version: 1,
      pitch: "half",
      elements: [
        { id: "x1", type: "helicopter", x: 100, y: 100, rotation: 0, scale: 1 },
      ],
    };
    const result = validateDrillDiagram(input);
    assert.equal(result.ok, false);
  });

  it("odrzuca współrzędne i skalę poza zakresem", () => {
    const outOfRangeX = {
      version: 1,
      pitch: "half",
      elements: [
        { id: "b1", type: "ball", x: 1001, y: 200, rotation: 0, scale: 1 },
      ],
    };
    assert.equal(validateDrillDiagram(outOfRangeX).ok, false);

    const outOfRangeScale = {
      version: 1,
      pitch: "half",
      elements: [
        { id: "b1", type: "ball", x: 200, y: 200, rotation: 0, scale: 5 },
      ],
    };
    assert.equal(validateDrillDiagram(outOfRangeScale).ok, false);
  });

  it("odrzuca dodatkowe nieznane pola", () => {
    const input = {
      version: 1,
      pitch: "full",
      elements: [
        { id: "b1", type: "ball", x: 200, y: 200, rotation: 0, scale: 1, extra: "evil" },
      ],
    };
    assert.equal(validateDrillDiagram(input).ok, false);
  });

  it("odrzuca zbyt wiele elementów i zbyt duży JSON", () => {
    const tooMany = {
      version: 1,
      pitch: "blank",
      elements: Array.from({ length: DRILL_DIAGRAM_MAX_ELEMENTS + 1 }, (_, idx) => ({
        id: `c${idx}`,
        type: "cone",
        x: 100,
        y: 100,
        rotation: 0,
        scale: 1,
      })),
    };
    assert.equal(validateDrillDiagram(tooMany).ok, false);

    const huge = {
      version: 1,
      pitch: "blank",
      elements: [],
      padding: "x".repeat(100_500),
    };
    assert.equal(validateDrillDiagram(huge).ok, false);
  });

  it("parseStoredDrillDiagram zwraca null dla uszkodzonych danych", () => {
    assert.equal(parseStoredDrillDiagram(null), null);
    assert.equal(parseStoredDrillDiagram({ broken: true }), null);
    assert.ok(parseStoredDrillDiagram(sampleDiagram()) !== null);
  });
});
