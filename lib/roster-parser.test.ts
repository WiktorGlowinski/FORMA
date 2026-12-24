import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { validatePlayerRecord } from "./player-validation";
import { looksLikePlayerList, parseRosterText } from "./roster-parser";

const CURRENT_YEAR = 2026;

describe("parseRosterText", () => {
  it("1. parsuje wklejkę z Excela (tabulator) z nagłówkami PL", () => {
    const input = [
      "Imię\tNazwisko\tRocznik\tNumer\tTelefon\tEmail",
      "Jan\tKowalski\t2011\t10\t500 100 200\tjan@klub.pl",
      "Anna\tNowak\t2012\t7\t600-200-300\tanna@klub.pl",
    ].join("\n");

    const result = parseRosterText(input, { currentYear: CURRENT_YEAR, nameOrder: "auto" });
    assert.equal(result.delimiter, "\t");
    assert.equal(result.hasHeader, true);
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[0].firstName.value, "Jan");
    assert.equal(result.rows[0].firstName.confidence, "sure");
    assert.equal(result.rows[0].lastName.value, "Kowalski");
    assert.equal(result.rows[0].birthYear.value, "2011");
    assert.equal(result.rows[0].jerseyNumber.value, "10");
    assert.equal(result.rows[0].phone.value, "500100200");
    assert.equal(result.rows[0].email.value, "jan@klub.pl");
  });

  it("2. parsuje wklejkę z Excela (tabulator) bez nagłówków", () => {
    const input = [
      "Jan\tKowalski\t2011\t10",
      "Piotr\tZieliński\t2010\t22",
    ].join("\n");

    const result = parseRosterText(input, { currentYear: CURRENT_YEAR, nameOrder: "auto" });
    assert.equal(result.delimiter, "\t");
    assert.equal(result.hasHeader, false);
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[0].firstName.value, "Jan");
    assert.equal(result.rows[0].lastName.value, "Kowalski");
    assert.equal(result.rows[0].birthYear.value, "2011");
    assert.equal(result.rows[0].birthYear.confidence, "guess");
    assert.equal(result.rows[0].jerseyNumber.value, "10");
  });

  it("3. parsuje wklejkę z separatorem średnik (;) i nagłówkami FORMY", () => {
    const input = [
      "imie;nazwisko;rocznik;numer;telefon_gracza;email_gracza;imie_rodzica;telefon_rodzica;email_rodzica",
      "Kacper;Nowak;2013;9;;;Marek Nowak;501 202 303;marek@rodzic.pl",
    ].join("\n");

    const result = parseRosterText(input, { currentYear: CURRENT_YEAR, nameOrder: "auto" });
    assert.equal(result.delimiter, ";");
    assert.equal(result.hasHeader, true);
    assert.equal(result.rows[0].firstName.value, "Kacper");
    assert.equal(result.rows[0].parentName.value, "Marek Nowak");
    assert.equal(result.rows[0].parentPhone.value, "501202303");
    assert.equal(result.rows[0].parentEmail.value, "marek@rodzic.pl");
  });

  it("4. parsuje wklejkę z separatorem przecinek (,) bez nagłówków", () => {
    const input = [
      "Tomasz,Lewandowski,2011,9",
      "Michał,Wiśniewski,2012,14",
    ].join("\n");

    const result = parseRosterText(input, { currentYear: CURRENT_YEAR, nameOrder: "auto" });
    assert.equal(result.delimiter, ",");
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[1].firstName.value, "Michał");
    assert.equal(result.rows[1].lastName.value, "Wiśniewski");
    assert.equal(result.rows[1].birthYear.value, "2012");
    assert.equal(result.rows[1].jerseyNumber.value, "14");
  });

  it("5. rozpoznaje kolejność Nazwisko Imię w trybie auto", () => {
    const result = parseRosterText("Kowalski Jan 2011", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].firstName.value, "Jan");
    assert.equal(result.rows[0].lastName.value, "Kowalski");
    assert.equal(result.rows[0].firstName.confidence, "sure");
    assert.equal(result.rows[0].lastName.confidence, "sure");
  });

  it("6. respektuje wymuszone nameOrder last-first i first-last", () => {
    const lastFirst = parseRosterText("Adam Marek 2011", {
      currentYear: CURRENT_YEAR,
      nameOrder: "last-first",
    });
    assert.equal(lastFirst.rows[0].firstName.value, "Marek");
    assert.equal(lastFirst.rows[0].lastName.value, "Adam");

    const firstLast = parseRosterText("Adam Marek 2011", {
      currentYear: CURRENT_YEAR,
      nameOrder: "first-last",
    });
    assert.equal(firstLast.rows[0].firstName.value, "Adam");
    assert.equal(firstLast.rows[0].lastName.value, "Marek");
  });

  it("7. przelicza wiek '10 lat' i '12 lata' na rocznik z confidence: guess", () => {
    const result = parseRosterText("Jan Kowalski 10 lat\nAnna Nowak 12 lata", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].birthYear.value, String(CURRENT_YEAR - 10));
    assert.equal(result.rows[0].birthYear.confidence, "guess");
    assert.equal(result.rows[1].birthYear.value, String(CURRENT_YEAR - 12));
    assert.equal(result.rows[1].birthYear.confidence, "guess");
  });

  it("8. rozpoznaje numer na koszulce z prefiksem # jako sure", () => {
    const result = parseRosterText("Jan Kowalski 2011 #10", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].jerseyNumber.value, "10");
    assert.equal(result.rows[0].jerseyNumber.confidence, "sure");
  });

  it("9. rozpoznaje nr 7 jako sure i gołą liczbę jako guess", () => {
    const prefixed = parseRosterText("Jan Kowalski 2011 nr 7", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(prefixed.rows[0].jerseyNumber.value, "7");
    assert.equal(prefixed.rows[0].jerseyNumber.confidence, "sure");

    const loose = parseRosterText("Jan Kowalski 2011 22", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(loose.rows[0].jerseyNumber.value, "22");
    assert.equal(loose.rows[0].jerseyNumber.confidence, "guess");
  });

  it("10. normalizuje telefon PL ze spacjami, myślnikami i +48", () => {
    const result = parseRosterText(
      [
        "Jan Kowalski 2005 500 100 200",
        "Piotr Nowak 2004 501-202-303",
        "Adam Lis 2003 +48 600 700 800",
      ].join("\n"),
      { currentYear: CURRENT_YEAR, nameOrder: "auto" }
    );
    assert.equal(result.rows[0].phone.value, "500100200");
    assert.equal(result.rows[1].phone.value, "501202303");
    assert.equal(result.rows[2].phone.value, "600700800");
  });

  it("11. rozdziela e-mail zawodnika od e-maila opiekuna po słowach rodzic/opiekun/mama/tata", () => {
    const result = parseRosterText("Jan Kowalski 2013 jan@dom.pl rodzic anna@rodzic.pl", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].email.value, "jan@dom.pl");
    assert.equal(result.rows[0].parentEmail.value, "anna@rodzic.pl");
  });

  it("12. parsuje opiekuna z imieniem, telefonem i e-mailem", () => {
    const result = parseRosterText(
      "Jan Kowalski 2013 #9 mama Anna Kowalska 601 202 303 anna@poczta.pl",
      { currentYear: CURRENT_YEAR, nameOrder: "auto" }
    );
    const row = result.rows[0];
    assert.equal(row.firstName.value, "Jan");
    assert.equal(row.lastName.value, "Kowalski");
    assert.equal(row.birthYear.value, "2013");
    assert.equal(row.jerseyNumber.value, "9");
    assert.equal(row.parentName.value, "Anna Kowalska");
    assert.equal(row.parentPhone.value, "601202303");
    assert.equal(row.parentEmail.value, "anna@poczta.pl");
  });

  it("13. pomija puste linie i białe znaki", () => {
    const result = parseRosterText("\n   \nJan Kowalski 2011\n\n  \nAnna Nowak 2012\n", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows.length, 2);
  });

  it("14. linia z samym nazwiskiem generuje błędy w validatePlayerRecord", () => {
    const result = parseRosterText("Kowalski", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows.length, 1);
    const row = result.rows[0];
    assert.equal(row.firstName.value, "");
    assert.equal(row.lastName.value, "Kowalski");
    const errors = validatePlayerRecord({
      firstName: row.firstName.value,
      lastName: row.lastName.value,
      birthYear: row.birthYear.value,
      jerseyNumber: row.jerseyNumber.value || null,
    });
    assert.ok(errors.length >= 2);
  });

  it("15. obsługuje dwuczłonowe nazwisko z myślnikiem", () => {
    const result = parseRosterText("Jan Nowak-Kowalski 2012", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].firstName.value, "Jan");
    assert.equal(result.rows[0].lastName.value, "Nowak-Kowalski");
  });

  it("16. obsługuje polskie znaki diakrytyczne", () => {
    const result = parseRosterText("Łukasz Żółć 2010\nZofia Ćwik 2014", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    assert.equal(result.rows[0].firstName.value, "Łukasz");
    assert.equal(result.rows[0].lastName.value, "Żółć");
    assert.equal(result.rows[1].firstName.value, "Zofia");
    assert.equal(result.rows[1].lastName.value, "Ćwik");
  });

  it("17. nieprawidłowy rocznik lub numer poza 1–99 nie przechodzą validatePlayerRecord", () => {
    const result = parseRosterText("Jan Kowalski 1900 #0", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    const row = result.rows[0];
    const errors = validatePlayerRecord({
      firstName: row.firstName.value,
      lastName: row.lastName.value,
      birthYear: row.birthYear.value,
      jerseyNumber: row.jerseyNumber.value || null,
    });
    assert.ok(errors.some((e) => e.includes("Rocznik")));
    assert.ok(errors.some((e) => e.includes("Numer")));
  });

  it("18. nie wymyśla brakujących danych", () => {
    const result = parseRosterText("Jan Kowalski 2011", {
      currentYear: CURRENT_YEAR,
      nameOrder: "auto",
    });
    const row = result.rows[0];
    assert.equal(row.jerseyNumber.value, "");
    assert.equal(row.phone.value, "");
    assert.equal(row.email.value, "");
    assert.equal(row.parentName.value, "");
    assert.equal(row.parentPhone.value, "");
    assert.equal(row.parentEmail.value, "");
  });
});

describe("looksLikePlayerList", () => {
  it("wykrywa listy po rocznikach i tabulatorach", () => {
    assert.equal(looksLikePlayerList("Jan Kowalski 2011\nAnna Nowak 2012"), true);
    assert.equal(looksLikePlayerList("Jan\tKowalski\nAnna\tNowak"), true);
    assert.equal(looksLikePlayerList("Jan Kowalski 2011"), false);
    assert.equal(looksLikePlayerList("Gdzie dodam trenera?"), false);
  });
});
