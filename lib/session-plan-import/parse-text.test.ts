import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSessionPlanText } from "./parse-text";

describe("parseSessionPlanText", () => {
  it("1. pusty tekst zwraca puste pola i ostrzeżenie", () => {
    const result = parseSessionPlanText("   \n\t  ");
    assert.equal(result.blocks.length, 0);
    assert.equal(result.goal, null);
    assert.ok(result.warnings.length > 0);
  });

  it("2. parsuje kompletny konspekt w stylu tabeli PZPN", () => {
    const text = [
      "Temat zajęć: Atak szybki w strefie średniej",
      "Cel główny: Doskonalenie podania penetrującego",
      "Cel gry: Zdobycie bramki po przechwycie",
      "Zasady gry: Szerokość i głębokość",
      "Działania: Podanie, wyjście na pozycję",
      "Kategoria: U12",
      "Nr zajęć: 14",
      "Liczba zawodników: 16",
      "Przybory: piłki: 12, stożki ✓, małe bramki 2, gwizdek",
      "",
      "CZĘŚĆ WSTĘPNA",
      "Zabawa ożywiająca 10 min",
      "Przebieg: Zawodnicy prowadzą piłkę w kwadracie.",
      "Pole gry: 20x20 m",
      "Wskazówki: Podnieś głowę przed podaniem.",
      "",
      "CZĘŚĆ GŁÓWNA",
      "Gra 4v4+2 25'",
      "Przebieg: Gra z dwoma neutralnymi.",
      "Ograniczenia: Maks. 3 kontakty.",
      "Organizacja: Dwa boiska po 30x20 m",
      "Korekta: Szukaj wolnej przestrzeni.",
      "",
      "CZĘŚĆ KOŃCOWA",
      "Rozciąganie dynamiczne 10 minut",
      "Opis: Luźny trucht i mobilizacja.",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.topic, "Atak szybki w strefie średniej");
    assert.equal(result.goal, "Doskonalenie podania penetrującego");
    assert.equal(result.gameObjective, "Zdobycie bramki po przechwycie");
    assert.equal(result.gamePrinciples, "Szerokość i głębokość");
    assert.equal(result.actions, "Podanie, wyjście na pozycję");
    assert.equal(result.ageGroup, "U12");
    assert.equal(result.sessionNumber, 14);
    assert.equal(result.playerCount, 16);
    assert.deepEqual(result.equipmentItems, [
      { name: "piłki", qty: 12 },
      { name: "stożki", qty: null },
      { name: "małe bramki", qty: 2 },
    ]);
    assert.equal(result.equipmentOther, "gwizdek");
    assert.equal(result.blocks.length, 3);
    assert.equal(result.blocks[0].part, "wstepna");
    assert.equal(result.blocks[0].durationMin, 10);
    assert.equal(result.blocks[0].organization, "20x20 m");
    assert.equal(result.blocks[0].coachingPoints, "Podnieś głowę przed podaniem.");
    assert.equal(result.blocks[1].part, "glowna");
    assert.equal(result.blocks[1].durationMin, 25);
    assert.ok(result.blocks[1].description?.includes("neutralnymi"));
    assert.ok(result.blocks[1].description?.includes("Maks. 3 kontakty"));
    assert.equal(result.blocks[2].part, "koncowa");
    assert.equal(result.blocks[2].durationMin, 10);
  });

  it("3. parsuje listy punktowane i numerowane", () => {
    const text = [
      "Rozgrzewka",
      "- Bieg z piłką 8'",
      "- Berek parowy 7 min",
      "Zasadnicza",
      "1. Gra 3v3 20 minut",
      "2. Strzały po podaniu 15'",
      "Wyciszenie",
      "• Rozciąganie 5 min",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.blocks.length, 5);
    assert.deepEqual(
      result.blocks.map((b) => b.part),
      ["wstepna", "wstepna", "glowna", "glowna", "koncowa"]
    );
    assert.deepEqual(
      result.blocks.map((b) => b.durationMin),
      [8, 7, 20, 15, 5]
    );
  });

  it("4. ciągły tekst bez etykiet części trafia do części głównej z ostrzeżeniem", () => {
    const text = "Gra zadaniowa 4 na 4 20 min\nPrzebieg: Bramka z pierwszej piłki liczy się podwójnie.";
    const result = parseSessionPlanText(text);
    assert.equal(result.blocks.length, 1);
    assert.equal(result.blocks[0].part, "glowna");
    assert.equal(result.blocks[0].confidence.part, "guess");
    assert.ok(result.warnings.some((w) => w.includes("części głównej")));
  });

  it("5. rozpoznaje synonimy części: wprowadzenie, główna I/II, schłodzenie", () => {
    const text = [
      "Wprowadzenie",
      "Aktivacja 10 min",
      "Część główna I",
      "Ćwiczenie podań 15 min",
      "Część główna II",
      "Mała gra 20 min",
      "Schłodzenie",
      "Oddech i stretch 5 min",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.deepEqual(
      result.blocks.map((b) => b.part),
      ["wstepna", "glowna", "glowna", "koncowa"]
    );
  });

  it("6. rozpoznaje różne zapisy czasu: 15', 15’, 15 min, 15 minut, Czas: 15", () => {
    const text = [
      "Część główna",
      "- A 15'",
      "- B 12’",
      "- C 10 min",
      "- D 20 minut",
      "- E",
      "Czas: 8",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.deepEqual(
      result.blocks.map((b) => b.durationMin),
      [15, 12, 10, 20, 8]
    );
  });

  it("7. czas spoza zakresu 1–120 daje null i ostrzeżenie", () => {
    const text = "Część główna\n- Zbyt długie 180 min\n- Zerowe 0 min";
    const result = parseSessionPlanText(text);
    assert.equal(result.blocks[0].durationMin, null);
    assert.equal(result.blocks[1].durationMin, null);
    assert.ok(result.warnings.length >= 2);
  });

  it("8. rozpoznaje synonimy pól ćwiczenia: Uwagi i Ustawienie", () => {
    const text = [
      "Część główna",
      "Rondo 4v1 12 min",
      "Opis: Gra na utrzymanie.",
      "Ustawienie: Okrąg 10 m.",
      "Uwagi: Szybkie doskoczenie po stracie.",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.blocks[0].description, "Gra na utrzymanie.");
    assert.equal(result.blocks[0].organization, "Okrąg 10 m.");
    assert.equal(result.blocks[0].coachingPoints, "Szybkie doskoczenie po stracie.");
  });

  it("9. łączy Przebieg i Ograniczenia do description bez utraty treści", () => {
    const text = [
      "Część główna",
      "Gra 5v5 18 min",
      "Przebieg: Bramki na boku.",
      "Ograniczenia: Max 2 kontakty.",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.blocks[0].description, "Bramki na boku.\nMax 2 kontakty.");
  });

  it("10. rozróżnia Temat vs Temat zajęć oraz Cel vs Cel gry", () => {
    const text = [
      "Temat: Pressing wysoki",
      "Cel: Odbiór piłki na połowie rywala",
      "Cel gry: Szybki strzał po odbiorze",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.topic, "Pressing wysoki");
    assert.equal(result.goal, "Odbiór piłki na połowie rywala");
    assert.equal(result.gameObjective, "Szybki strzał po odbiorze");
  });

  it("11. parsuje przybory z liczbami, ✓ i resztą w equipmentOther", () => {
    const text = "Sprzęt: piłki 10, pachołki 20, znaczniki (manszety) ✓, zegarek sportowy";
    const result = parseSessionPlanText(text);
    assert.deepEqual(result.equipmentItems, [
      { name: "piłki", qty: 10 },
      { name: "pachołki", qty: 20 },
      { name: "znaczniki (manszety)", qty: null },
    ]);
    assert.equal(result.equipmentOther, "zegarek sportowy");
  });

  it("12. działa dla tekstu bez polskich znaków diakrytycznych", () => {
    const text = [
      "Zasady gry: Kompaktowosc w obronie",
      "Liczba zawodnikow: 12",
      "Czesc wstepna",
      "Rozgrzewka z pilkami 10 min",
      "Przebieg: Prowadzenie.",
      "Wskazowki: Kontakt wzrokowy.",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.gamePrinciples, "Kompaktowosc w obronie");
    assert.equal(result.playerCount, 12);
    assert.equal(result.blocks.length, 1);
    assert.equal(result.blocks[0].part, "wstepna");
    assert.equal(result.blocks[0].description, "Prowadzenie.");
    assert.equal(result.blocks[0].coachingPoints, "Kontakt wzrokowy.");
  });

  it("13. nie zgaduje brakujących pól", () => {
    const result = parseSessionPlanText("Część końcowa\nTrucht 5 min");
    assert.equal(result.topic, null);
    assert.equal(result.goal, null);
    assert.equal(result.gameObjective, null);
    assert.equal(result.gamePrinciples, null);
    assert.equal(result.actions, null);
    assert.equal(result.sessionNumber, null);
    assert.equal(result.playerCount, null);
    assert.equal(result.ageGroup, null);
    assert.equal(result.equipmentItems.length, 0);
  });

  it("14. zachowuje tekst nieprzypisany przed sekcjami", () => {
    const text = [
      "Uwaga organizacyjna: zbiórka 15 minut wcześniej.",
      "Część wstępna",
      "Rozgrzewka 10 min",
    ].join("\n");

    const result = parseSessionPlanText(text);
    assert.equal(result.unassignedText, "Uwaga organizacyjna: zbiórka 15 minut wcześniej.");
    assert.equal(result.blocks.length, 1);
  });

  it("15. ucina nadmiar ponad 30 bloków z ostrzeżeniem", () => {
    const lines = ["Część główna"];
    for (let i = 1; i <= 35; i += 1) {
      lines.push(`- Ćwiczenie ${i} 5 min`);
    }
    const result = parseSessionPlanText(lines.join("\n"));
    assert.equal(result.blocks.length, 30);
    assert.ok(result.warnings.some((w) => w.includes("30")));
  });

  it("16. ucina tytuł > 120 znaków i cel > 500 znaków z ostrzeżeniem", () => {
    const longGoal = "A".repeat(600);
    const longTitle = "B".repeat(150);
    const text = `Cel: ${longGoal}\nCzęść główna\n- ${longTitle}`;
    const result = parseSessionPlanText(text);
    assert.equal(result.goal?.length, 500);
    assert.equal(result.blocks[0].title.length, 120);
    assert.ok(result.warnings.length >= 2);
  });
});
