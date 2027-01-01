import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasValidAiConsent } from "@/lib/assistant/consent";

describe("hasValidAiConsent", () => {
  it("omija zapis zgody wyłącznie wtedy, gdy zgoda nie jest wymagana", () => {
    assert.equal(hasValidAiConsent(null, false), true);
    assert.equal(hasValidAiConsent(null, true), false);
  });
});
