import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createAiUnavailableReply } from "@/lib/assistant/unavailable-fallback";
import { AI_UNAVAILABLE_FALLBACK_REPLY } from "@/lib/ai/errors";

describe("createAiUnavailableReply", () => {
  it("zwraca sukces w trybie podstawowym zamiast błędu użytkownika", () => {
    const result = createAiUnavailableReply(
      "opowiedz mi żart o pingwinach na księżycu",
      "coach"
    );

    assert.equal(result.success, true);
    assert.equal("error" in result, false);
    assert.equal(result.data.reply.includes(AI_UNAVAILABLE_FALLBACK_REPLY), true);
  });

  it("zachowuje odpowiedź lokalnego FAQ i dopisuje informację o niedostępności", () => {
    const result = createAiUnavailableReply("gdzie dodam trenera", "club_admin");

    assert.equal(result.success, true);
    assert.equal(result.data.reply.includes("Dodaj szkoleniowca"), true);
    assert.equal(result.data.reply.includes(AI_UNAVAILABLE_FALLBACK_REPLY), true);
    assert.deepEqual(result.data.openPage, {
      href: "/admin/sztab",
      label: "Sztab",
    });
  });
});
