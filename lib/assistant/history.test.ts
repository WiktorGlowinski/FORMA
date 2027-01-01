import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getAssistantHistory } from "@/lib/assistant/history";

describe("getAssistantHistory", () => {
  it("pomija odpowiedzi z wynikami bazy i ogranicza historię do 10 wiadomości", () => {
    const history = Array.from({ length: 14 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: `Wiadomość ${index}`,
      ...(index === 5 || index === 11 ? { hasDatabaseResults: true } : {}),
    }));

    const result = getAssistantHistory(history);

    assert.equal(result.length, 10);
    assert.equal(result.some((message) => message.content === "Wiadomość 5"), false);
    assert.equal(result.some((message) => message.content === "Wiadomość 11"), false);
    assert.equal(result[0]?.content, "Wiadomość 2");
    assert.equal(result[9]?.content, "Wiadomość 13");
  });
});
