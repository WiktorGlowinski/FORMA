import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runQuickPlayerSearch } from "@/lib/assistant/quick-player-search";

describe("runQuickPlayerSearch", () => {
  it("uses the search action without calling the model for one exact player", async () => {
    let searchName = "";
    let modelCalls = 0;
    const result = await runQuickPlayerSearch(
      "Pokaż zawodnika Adam Testowy",
      [{ firstName: "Adam", lastName: "Testowy" }],
      async (playerName) => {
        searchName = playerName;
        return { reply: "Karta zawodnika", players: [{ firstName: "Adam" }] };
      },
      async () => {
        modelCalls += 1;
        return { reply: "Odpowiedź modelu" };
      }
    );

    assert.equal(result.kind, "quick");
    assert.equal(searchName, "Adam Testowy");
    assert.equal(modelCalls, 0);
  });

  it("searches explicit names outside the accessible roster and returns no matches directly", async () => {
    let modelCalls = 0;
    let searchName = "";
    const result = await runQuickPlayerSearch(
      "Pokaż zawodnika Obcy Zawodnik",
      [],
      async (playerName) => {
        searchName = playerName;
        return { reply: "Nie znaleziono zawodnika" };
      },
      async () => {
        modelCalls += 1;
        return { reply: "Odpowiedź modelu" };
      }
    );

    assert.equal(result.kind, "quick");
    assert.equal(searchName, "Obcy Zawodnik");
    assert.equal(modelCalls, 0);
  });

  it("falls back to the model when the search returns multiple matches", async () => {
    let modelCalls = 0;
    const result = await runQuickPlayerSearch(
      "Pokaż zawodnika Adam Testowy",
      [{ firstName: "Adam", lastName: "Testowy" }],
      async () => ({
        reply: "Znalazłem kilka osób",
        players: [{ id: "1" }, { id: "2" }],
      }),
      async () => {
        modelCalls += 1;
        return { reply: "Odpowiedź modelu" };
      }
    );

    assert.equal(result.kind, "model");
    assert.equal(modelCalls, 1);
  });

  it("does not quick-search a surname-only query", async () => {
    let modelCalls = 0;
    const result = await runQuickPlayerSearch(
      "Jak radzi sobie Testowy w ostatnich treningach?",
      [{ firstName: "Adam", lastName: "Testowy" }],
      async () => ({ reply: "Karta zawodnika" }),
      async () => {
        modelCalls += 1;
        return { reply: "Odpowiedź modelu" };
      }
    );

    assert.equal(result.kind, "model");
    assert.equal(modelCalls, 1);
  });
});
