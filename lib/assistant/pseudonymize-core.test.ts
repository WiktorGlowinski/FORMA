import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createPlayerPseudonymizer,
  requestPlanWithPseudonymizedPlayers,
  shouldSkipMessagePseudonymization,
} from "@/lib/assistant/pseudonymize-core";
import { SURROGATE_NAMES } from "@/lib/assistant/surrogate-names";

describe("createPlayerPseudonymizer", () => {
  const pseudonymizer = createPlayerPseudonymizer([
    { firstName: "Jan", lastName: "Kowalski" },
    { firstName: "Łukasz", lastName: "Żółć" },
  ]);
  const firstSurrogate = SURROGATE_NAMES[0];
  const secondSurrogate = SURROGATE_NAMES[1];

  it("zastępuje imię z nazwiskiem, samo nazwisko i jego polską odmianę", () => {
    assert.equal(
      pseudonymizer.pseudonymize("JAN KOWALSKI, Kowalski, Kowalskiego"),
      `${firstSurrogate.firstName} ${firstSurrogate.lastName}, ${firstSurrogate.firstName} ${firstSurrogate.lastName}, ${firstSurrogate.firstName} ${firstSurrogate.lastName}`
    );
  });

  it("dopasowuje nazwy także bez polskich znaków i bez względu na wielkość liter", () => {
    assert.equal(
      pseudonymizer.pseudonymize("LUKASZ ZOLC oraz zolc"),
      `${secondSurrogate.firstName} ${secondSurrogate.lastName} oraz ${secondSurrogate.firstName} ${secondSurrogate.lastName}`
    );
  });

  it("nie zastępuje fragmentów dłuższych, niepowiązanych słów", () => {
    assert.equal(
      pseudonymizer.pseudonymize("Kowalewski i Kowalskowski"),
      "Kowalewski i Kowalskowski"
    );
  });

  it("przydziela unikalne pary i pomija parę obecną w wiadomości", () => {
    const pseudonymizer = createPlayerPseudonymizer(
      [
        {
          firstName: SURROGATE_NAMES[0].firstName,
          lastName: SURROGATE_NAMES[0].lastName,
        },
        { firstName: "Jan", lastName: "Kowalski" },
        { firstName: "Adam", lastName: "Testowy" },
      ],
      `${SURROGATE_NAMES[1].firstName} ${SURROGATE_NAMES[1].lastName}`
    );
    const first = pseudonymizer.pseudonymize("Jan Kowalski");
    const second = pseudonymizer.pseudonymize("Adam Testowy");

    assert.equal(first.includes(SURROGATE_NAMES[0].lastName), false);
    assert.equal(first.includes(SURROGATE_NAMES[1].lastName), false);
    assert.equal(
      first,
      `${SURROGATE_NAMES[2].firstName} ${SURROGATE_NAMES[2].lastName}`
    );
    assert.notEqual(first, second);
  });

  it("zastępuje nazwisko z imieniem w obu kolejnościach, ale nie obce imię przy podobnym nazwisku", () => {
    const pseudonymizer = createPlayerPseudonymizer([
      { firstName: "Jan", lastName: "Kowalski" },
      { firstName: "Adam", lastName: "Testowy" },
    ]);

    assert.equal(
      pseudonymizer.pseudonymize("Kowalskiego Jan"),
      `${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName}`
    );
    assert.equal(pseudonymizer.pseudonymize("Jan Testowy"), "Jan Testowy");
    const femaleSurname = createPlayerPseudonymizer([
      { firstName: "Anna", lastName: "Kowalska" },
    ]);
    assert.equal(femaleSurname.pseudonymize("Jan Kowalski"), "Jan Kowalski");
    assert.equal(
      femaleSurname.pseudonymize("Anna Kowalskiej"),
      `${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName}`
    );
  });

  it("odtwarza imiona zastępcze w odpowiedzi i zagnieżdżonych danych", () => {
    const surrogate = pseudonymizer.pseudonymize("Jan Kowalski");
    assert.equal(
      pseudonymizer.restoreText(`Wynik: ${surrogate}`),
      "Wynik: Jan Kowalski"
    );
    assert.deepEqual(
      pseudonymizer.restoreData({
        reply: surrogate,
        nested: [`${secondSurrogate.firstName} ${secondSurrogate.lastName}`],
      }),
      {
        reply: "Jan Kowalski",
        nested: ["Łukasz Żółć"],
      }
    );
  });

  it("przywraca surrogate jako pełne pole playerName i rozdzielone pola zawodnika", () => {
    const pseudonymizer = createPlayerPseudonymizer([
      { firstName: "Adam", lastName: "Testowy" },
    ]);
    const surrogate = pseudonymizer.pseudonymize("Adam Testowy");
    assert.deepEqual(
      pseudonymizer.restoreData({
        playerName: surrogate,
        players: [
          {
            firstName: SURROGATE_NAMES[0].firstName,
            lastName: `${SURROGATE_NAMES[0].lastName.slice(0, -1)}ego`,
          },
        ],
      }),
      {
        playerName: "Adam Testowy",
        players: [{ firstName: "Adam", lastName: "Testowy" }],
      }
    );
  });

  it("pomija pseudonimizację bieżącej wiadomości z listą nowych osób, ale zachowuje ją w historii", async () => {
    const message =
      "Zrób mi plik CSV: Jan Kowalski 2014 nr 7, Piotr Nowak 2015, Kacper Wiśniewski ma 10 lat, numer 11";
    let capturedMessage = "";
    let capturedHistory = "";

    await requestPlanWithPseudonymizedPlayers(
      message,
      [{ role: "user", content: "Anna Kowalska ma już profil" }],
      [{ firstName: "Anna", lastName: "Kowalska" }],
      async (receivedMessage, history) => {
        capturedMessage = receivedMessage;
        capturedHistory = history[0]?.content ?? "";
        return { reply: "Gotowe", data: {} };
      }
    );

    assert.equal(capturedMessage, message);
    assert.equal(capturedHistory.includes(`${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName}`), true);
    assert.equal(capturedHistory.includes("Kowalska"), false);
  });

  it("rozpoznaje listę z rocznikiem przez lokalny parser oraz słowa tworzenia zawodników", () => {
    assert.equal(shouldSkipMessagePseudonymization("Jan Kowalski 2014"), true);
    assert.equal(shouldSkipMessagePseudonymization("Zapisz zawodników do bazy"), true);
    assert.equal(shouldSkipMessagePseudonymization("Pokaż oceny Testowego"), false);
  });

  it("pseudonimizuje samo nazwisko i odtwarza je z odmianą odpowiedzi modelu", async () => {
    let capturedMessage = "";
    const message = "Jak radzi sobie Testowego w ostatnich treningach?";
    const result = await requestPlanWithPseudonymizedPlayers(
      message,
      [],
      [{ firstName: "Adam", lastName: "Testowy" }],
      async (message) => {
        capturedMessage = message;
        return {
          reply: `Oceny dla ${SURROGATE_NAMES[0].firstName}a ${SURROGATE_NAMES[0].lastName.slice(0, -2)}ego.`,
          data: {
            playerName: `${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName}`,
          },
        };
      }
    );

    assert.equal(
      capturedMessage,
      `Jak radzi sobie ${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName} w ostatnich treningach?`
    );
    assert.equal(result.reply, "Oceny dla Adam Testowy.");
    assert.equal(result.data.playerName, "Adam Testowy");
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
        const surrogate = `${SURROGATE_NAMES[0].firstName} ${SURROGATE_NAMES[0].lastName}`;
        return {
          reply: `Oto ${surrogate}.`,
          action: "search_players",
          data: { playerName: surrogate },
        };
      }
    );

    assert.equal(capturedMessage.includes("Kowalski"), false);
    assert.equal(capturedHistory[0]?.content.includes("Kowalski"), false);
    assert.equal(result.reply, "Oto Jan Kowalski.");
    assert.deepEqual(result.data, { playerName: "Jan Kowalski" });
  });
});
