import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildLocalCsvGeneration } from "./local-csv";

describe("buildLocalCsvGeneration", () => {
  it("generuje CSV lokalnie z wieku, roczników i numeru koszulki", () => {
    const result = buildLocalCsvGeneration(
      "Zrób mi plik CSV: Jan Kowalski 2014 nr 7, Piotr Nowak 2015, Kacper Wiśniewski ma 10 lat, numer 11",
      2027
    );

    assert.ok(result);
    assert.deepEqual(result.csvRecords, [
      { firstName: "Jan", lastName: "Kowalski", birthYear: 2014, jerseyNumber: 7 },
      { firstName: "Piotr", lastName: "Nowak", birthYear: 2015, jerseyNumber: null },
      { firstName: "Kacper", lastName: "Wiśniewski", birthYear: 2017, jerseyNumber: 11 },
    ]);
    assert.match(
      result.reply,
      /Rocznik Kacper Wiśniewski policzyłem z wieku \(2017\) — sprawdź przed importem\./
    );
  });

  it("pomija rozpoznane osoby bez rocznika i nie przekazuje ich do modelu", () => {
    const result = buildLocalCsvGeneration(
      "Przygotuj CSV: Jan Kowalski 2014, Piotr Nowak",
      2027
    );

    assert.ok(result);
    assert.deepEqual(result.csvRecords, [
      { firstName: "Jan", lastName: "Kowalski", birthYear: 2014, jerseyNumber: null },
    ]);
    assert.match(result.reply, /Pominąłem: Piotr Nowak\. Podaj ich roczniki/);
  });

  it("oddaje prośby bez rozpoznanego zawodnika do dalszej obsługi", () => {
    assert.equal(buildLocalCsvGeneration("Przygotuj plik CSV", 2027), null);
  });
});
