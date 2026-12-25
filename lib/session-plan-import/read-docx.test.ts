import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSessionPlanText } from "./parse-text";
import {
  attachDocxImagesToPlan,
  convertDocxHtmlToStructuredText,
  shouldSkipDocxImage,
} from "./read-docx";

describe("read-docx helpers", () => {
  it("konwertuje tabelę HTML z etykietami i pionową częścią na tekst dla parsera", () => {
    const html = `
      <table>
        <tr><td>Temat zajęć</td><td>Prowadzenie / Drybling</td></tr>
        <tr><td>Cel gry</td><td>Pokonanie linii obrony</td></tr>
        <tr><td>CZĘŚĆ WSTĘPNA</td><td>Zabawa z piłką 10 min [[FORMA_IMG_0]]<br/>Przebieg: Prowadzenie w kwadracie.</td></tr>
      </table>
    `;

    const text = convertDocxHtmlToStructuredText(html);
    assert.ok(text.includes("Temat zajęć: Prowadzenie / Drybling"));
    assert.ok(text.includes("Cel gry: Pokonanie linii obrony"));
    assert.ok(text.includes("CZĘŚĆ WSTĘPNA"));

    const parsed = parseSessionPlanText(text);
    assert.equal(parsed.topic, "Prowadzenie / Drybling");
    assert.equal(parsed.gameObjective, "Pokonanie linii obrony");
    assert.equal(parsed.blocks.length, 1);
    assert.equal(parsed.blocks[0].part, "wstepna");
    assert.equal(parsed.blocks[0].durationMin, 10);

    const attached = attachDocxImagesToPlan(parsed.blocks, [
      {
        index: 0,
        image: { blob: new Blob(["img"], { type: "image/png" }), name: "grafika-1.png" },
        width: 400,
        height: 300,
      },
      {
        index: 1,
        image: { blob: new Blob(["img2"], { type: "image/png" }), name: "grafika-2.png" },
        width: 400,
        height: 300,
      },
    ]);
    assert.equal(attached.blocks[0].image?.name, "grafika-1.png");
    assert.ok(!attached.blocks[0].title.includes("FORMA_IMG_"));
    assert.equal(attached.unassignedImages.length, 1);
    assert.equal(attached.unassignedImages[0].name, "grafika-2.png");
  });

  it("pomija małe logotypy (< 120px) i małe kwadraty (< 300px, np. kody QR)", () => {
    assert.ok(shouldSkipDocxImage(80, 80) !== null);
    assert.ok(shouldSkipDocxImage(100, 300) !== null);
    assert.ok(shouldSkipDocxImage(220, 220) !== null);
    assert.equal(shouldSkipDocxImage(400, 250), null);
    assert.equal(shouldSkipDocxImage(320, 320), null);
  });
});
