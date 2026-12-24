"use client";

import { useMemo, useState } from "react";
import {
  AlertCircle,
  Download,
  ListChecks,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { bulkImportPlayersAction, type CsvPlayerRecord } from "@/app/actions/admin";
import { refineRosterRowsWithAiAction } from "@/app/actions/assistant";
import { downloadPlayersCsv } from "@/lib/players-csv";
import { validatePlayerRecord } from "@/lib/player-validation";
import {
  applyColumnMappingToCells,
  parseRosterText,
  type DraftField,
  type NameOrder,
  type RosterColumnKey,
  type RosterDelimiter,
  type RosterDraft,
} from "@/lib/roster-parser";
import { cn } from "@/lib/utils";

type EditableFieldKey =
  | "firstName"
  | "lastName"
  | "birthYear"
  | "jerseyNumber"
  | "phone"
  | "email"
  | "parentName"
  | "parentPhone"
  | "parentEmail";

const EDITABLE_FIELDS: ReadonlyArray<{
  key: EditableFieldKey;
  label: string;
  placeholder: string;
  widthClass: string;
}> = [
  { key: "firstName", label: "Imię", placeholder: "Imię", widthClass: "min-w-28" },
  { key: "lastName", label: "Nazwisko", placeholder: "Nazwisko", widthClass: "min-w-32" },
  { key: "birthYear", label: "Rocznik", placeholder: "2012", widthClass: "min-w-20" },
  { key: "jerseyNumber", label: "Nr", placeholder: "10", widthClass: "min-w-16" },
  { key: "phone", label: "Tel. gracza", placeholder: "500100200", widthClass: "min-w-28" },
  { key: "email", label: "E-mail gracza", placeholder: "mail@klub.pl", widthClass: "min-w-40" },
  { key: "parentName", label: "Opiekun", placeholder: "Imię Nazwisko", widthClass: "min-w-36" },
  { key: "parentPhone", label: "Tel. opiekuna", placeholder: "600200300", widthClass: "min-w-28" },
  { key: "parentEmail", label: "E-mail opiekuna", placeholder: "rodzic@poczta.pl", widthClass: "min-w-40" },
];

const COLUMN_OPTIONS: ReadonlyArray<{ value: RosterColumnKey; label: string }> = [
  { value: "ignore", label: "— Pomiń —" },
  { value: "firstName", label: "Imię" },
  { value: "lastName", label: "Nazwisko" },
  { value: "fullName", label: "Imię i nazwisko" },
  { value: "birthYear", label: "Rocznik / wiek" },
  { value: "jerseyNumber", label: "Numer" },
  { value: "phone", label: "Telefon gracza" },
  { value: "email", label: "E-mail gracza" },
  { value: "parentName", label: "Imię opiekuna" },
  { value: "parentPhone", label: "Telefon opiekuna" },
  { value: "parentEmail", label: "E-mail opiekuna" },
];

function createEmptyDraft(index: number): RosterDraft {
  const emptyField = (): DraftField<string> => ({ value: "", confidence: "sure" });
  return {
    id: `manual-${Date.now()}-${index}`,
    firstName: emptyField(),
    lastName: emptyField(),
    birthYear: emptyField(),
    jerseyNumber: emptyField(),
    phone: emptyField(),
    email: emptyField(),
    parentName: emptyField(),
    parentPhone: emptyField(),
    parentEmail: emptyField(),
    rawLine: "",
  };
}

function getRowErrors(row: RosterDraft): string[] {
  return validatePlayerRecord({
    firstName: row.firstName.value,
    lastName: row.lastName.value,
    birthYear: row.birthYear.value.trim(),
    jerseyNumber: row.jerseyNumber.value.trim() || null,
  });
}

function hasGuessField(row: RosterDraft): boolean {
  return EDITABLE_FIELDS.some(
    ({ key }) => row[key].value.trim() !== "" && row[key].confidence === "guess"
  );
}

function toCsvRecord(row: RosterDraft): CsvPlayerRecord {
  const jersey = row.jerseyNumber.value.trim();
  return {
    firstName: row.firstName.value.trim(),
    lastName: row.lastName.value.trim(),
    birthYear: Number(row.birthYear.value.trim()),
    jerseyNumber: jersey ? Number(jersey) : null,
    phone: row.phone.value.trim() || undefined,
    email: row.email.value.trim() || undefined,
    parentName: row.parentName.value.trim() || undefined,
    parentPhone: row.parentPhone.value.trim() || undefined,
    parentEmail: row.parentEmail.value.trim() || undefined,
  };
}

export interface RosterWizardModalProps {
  teams: { id: string; name: string }[];
  initialText?: string;
  canUseAi?: boolean;
  onClose: () => void;
  onSuccess: (count: number) => void;
}

export function RosterWizardModal({
  teams,
  initialText = "",
  canUseAi = false,
  onClose,
  onSuccess,
}: RosterWizardModalProps) {
  const currentYear = new Date().getFullYear();
  const [rawText, setRawText] = useState(initialText);
  const [nameOrder, setNameOrder] = useState<NameOrder>("auto");
  const [selectedTeamId, setSelectedTeamId] = useState<string>(teams[0]?.id || "");
  const [delimiter, setDelimiter] = useState<RosterDelimiter>(null);
  const [hasHeader, setHasHeader] = useState(false);
  const [columns, setColumns] = useState<RosterColumnKey[]>([]);
  const [rows, setRows] = useState<RosterDraft[]>(() => {
    if (!initialText.trim()) return [];
    return parseRosterText(initialText, { currentYear, nameOrder: "auto" }).rows;
  });
  const [isConfirmingSave, setIsConfirmingSave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRefiningAi, setIsRefiningAi] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Sync metadata when initialText is supplied
  useState(() => {
    if (!initialText.trim()) return;
    const parsed = parseRosterText(initialText, { currentYear, nameOrder: "auto" });
    setDelimiter(parsed.delimiter);
    setHasHeader(parsed.hasHeader);
    setColumns(parsed.columnsDetected);
  });

  function runParse(nextText: string, nextOrder: NameOrder) {
    const parsed = parseRosterText(nextText, {
      currentYear,
      nameOrder: nextOrder,
    });
    setRows(parsed.rows);
    setDelimiter(parsed.delimiter);
    setHasHeader(parsed.hasHeader);
    setColumns(parsed.columnsDetected);
    setIsConfirmingSave(false);
    setErrorMsg(null);
    setStatusMsg(null);
  }

  function handleColumnChange(colIndex: number, nextKey: RosterColumnKey) {
    const nextColumns = columns.map((col, idx) => (idx === colIndex ? nextKey : col));
    setColumns(nextColumns);
    setRows((prev) =>
      prev.map((row) =>
        row.rawCells
          ? applyColumnMappingToCells(row.id, row.rawCells, row.rawLine, nextColumns, {
              hasHeader,
              nameOrder,
            })
          : row
      )
    );
  }

  function updateCell(rowId: string, key: EditableFieldKey, value: string) {
    setRows((prev) =>
      prev.map((row) =>
        row.id === rowId
          ? {
              ...row,
              [key]: { value, confidence: "sure" },
            }
          : row
      )
    );
    setIsConfirmingSave(false);
  }

  function removeRow(rowId: string) {
    setRows((prev) => prev.filter((row) => row.id !== rowId));
    setIsConfirmingSave(false);
  }

  function addRow() {
    setRows((prev) => [...prev, createEmptyDraft(prev.length + 1)]);
  }

  const rowEvaluations = useMemo(
    () =>
      rows.map((row) => ({
        row,
        errors: getRowErrors(row),
        isUncertain: hasGuessField(row),
      })),
    [rows]
  );

  const validRows = rowEvaluations.filter((item) => item.errors.length === 0);
  const errorRowsCount = rowEvaluations.length - validRows.length;
  const uncertainRows = rowEvaluations.filter(
    (item) => item.isUncertain || item.errors.length > 0
  );

  function handleDownloadCsv() {
    if (rows.length === 0) return;
    downloadPlayersCsv(
      rows.map((row) => ({
        firstName: row.firstName.value,
        lastName: row.lastName.value,
        birthYear: row.birthYear.value,
        jerseyNumber: row.jerseyNumber.value,
        phone: row.phone.value,
        email: row.email.value,
        parentName: row.parentName.value,
        parentPhone: row.parentPhone.value,
        parentEmail: row.parentEmail.value,
      })),
      "lista_zawodnikow_forma.csv"
    );
  }

  async function handleConfirmImport() {
    if (validRows.length === 0 || isSubmitting) return;
    if (!selectedTeamId) {
      setErrorMsg("Wybierz drużynę docelową.");
      setIsConfirmingSave(false);
      return;
    }
    setIsSubmitting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const records = validRows.map((item) => toCsvRecord(item.row));
      const res = await bulkImportPlayersAction(selectedTeamId || null, records);
      if (res.success && res.count) {
        onSuccess(res.count);
      } else {
        setErrorMsg(res.error || "Nie udało się dodać zawodników.");
      }
    } catch {
      setErrorMsg("Nie udało się dodać zawodników. Spróbuj ponownie.");
    } finally {
      setIsSubmitting(false);
      setIsConfirmingSave(false);
    }
  }

  async function handleRefineWithAi() {
    if (!canUseAi || uncertainRows.length === 0 || isRefiningAi) return;
    setIsRefiningAi(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const payload = uncertainRows.map(({ row }) => ({
        id: row.id,
        rawLine: row.rawLine,
        firstName: row.firstName.value,
        lastName: row.lastName.value,
        birthYear: row.birthYear.value,
        jerseyNumber: row.jerseyNumber.value,
        phone: row.phone.value,
        email: row.email.value,
        parentName: row.parentName.value,
        parentPhone: row.parentPhone.value,
        parentEmail: row.parentEmail.value,
      }));
      const result = await refineRosterRowsWithAiAction(payload);
      if (!result.success || !result.rows) {
        setErrorMsg(result.error || "Nie udało się poprawić wierszy z AI.");
        return;
      }
      const byId = new Map(result.rows.map((r) => [r.id, r]));
      setRows((prev) =>
        prev.map((row) => {
          const updated = byId.get(row.id);
          if (!updated) return row;
          return {
            ...row,
            firstName: { value: updated.firstName, confidence: "sure" },
            lastName: { value: updated.lastName, confidence: "sure" },
            birthYear: { value: updated.birthYear, confidence: "sure" },
            jerseyNumber: { value: updated.jerseyNumber, confidence: "sure" },
            phone: { value: updated.phone, confidence: "sure" },
            email: { value: updated.email, confidence: "sure" },
            parentName: { value: updated.parentName, confidence: "sure" },
            parentPhone: { value: updated.parentPhone, confidence: "sure" },
            parentEmail: { value: updated.parentEmail, confidence: "sure" },
          };
        })
      );
      setStatusMsg(`Poprawiono ${result.rows.length} niepewnych wierszy. Sprawdź wyniki przed zapisem.`);
    } catch {
      setErrorMsg("Nie udało się połączyć z asystentem AI.");
    } finally {
      setIsRefiningAi(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-2 sm:p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="roster-wizard-title"
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-foreground bg-card shadow-[5px_5px_0_0_var(--foreground)]"
      >
        {/* Nagłówek */}
        <div className="flex items-center justify-between border-b-2 border-foreground/15 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="rounded-lg border border-primary/30 bg-primary/10 p-2 text-primary">
              <ListChecks className="size-5" />
            </span>
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-widest text-primary">
                Bez AI · Działa w przeglądarce
              </p>
              <h2 id="roster-wizard-title" className="font-heading text-2xl uppercase tracking-tight">
                Kreator listy zawodników
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zamknij kreator listy"
            className="rounded-full border-2 border-foreground/20 p-1.5 hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Treść */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {/* Pole wklejania i opcje */}
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
            <div className="space-y-1.5">
              <label htmlFor="roster-wizard-input" className="font-mono text-xs font-bold uppercase text-muted-foreground">
                Wklej listę z Excela, CSV lub luźne linie
              </label>
              <textarea
                id="roster-wizard-input"
                rows={4}
                value={rawText}
                onChange={(event) => {
                  const next = event.target.value;
                  setRawText(next);
                  runParse(next, nameOrder);
                }}
                placeholder={"np.\nJan Kowalski 2012 #10 mama Anna Kowalska 600 100 200 anna@poczta.pl\nNowak Piotr 11 lat nr 7"}
                className="w-full rounded-xl border-2 border-foreground/20 bg-background p-3 font-mono text-xs outline-none focus:border-foreground"
              />
            </div>

            <div className="space-y-3 rounded-xl border-2 border-foreground/15 bg-muted/30 p-3">
              <div>
                <span className="mb-1 block font-mono text-[10px] font-bold uppercase text-muted-foreground">
                  Kolejność imię / nazwisko
                </span>
                <select
                  aria-label="Kolejność imię i nazwisko"
                  value={nameOrder}
                  onChange={(event) => {
                    const nextOrder = event.target.value as NameOrder;
                    setNameOrder(nextOrder);
                    runParse(rawText, nextOrder);
                  }}
                  className="h-10 w-full rounded-lg border-2 border-foreground/20 bg-background px-2.5 font-mono text-xs outline-none focus:border-foreground"
                >
                  <option value="auto">Automatycznie</option>
                  <option value="first-last">Imię Nazwisko</option>
                  <option value="last-first">Nazwisko Imię</option>
                </select>
              </div>

              <div>
                <span className="mb-1 block font-mono text-[10px] font-bold uppercase text-muted-foreground">
                  Drużyna docelowa
                </span>
                <select
                  required
                  aria-label="Drużyna docelowa"
                  value={selectedTeamId}
                  onChange={(event) => setSelectedTeamId(event.target.value)}
                  className="h-10 w-full rounded-lg border-2 border-foreground/20 bg-background px-2.5 font-mono text-xs outline-none focus:border-foreground"
                >
                  {teams.length === 0 && (
                    <option value="">Brak aktywnych drużyn</option>
                  )}
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Przypisanie kolumn dla wklejki tabelarycznej */}
          {delimiter && columns.length > 0 && (
            <div className="space-y-2 rounded-xl border-2 border-foreground/15 bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] font-bold uppercase text-foreground">
                  Wykryto tabelę ({delimiter === "\t" ? "tabulator" : `separator „${delimiter}”`}) — przypisanie kolumn
                </p>
                {hasHeader && (
                  <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-primary">
                    Pierwszy wiersz użyty jako nagłówek
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {columns.map((col, idx) => (
                  <label key={`col-${idx}`} className="flex flex-col gap-1 font-mono text-[10px] text-muted-foreground">
                    <span>Kolumna {idx + 1}</span>
                    <select
                      value={col}
                      onChange={(event) => handleColumnChange(idx, event.target.value as RosterColumnKey)}
                      className="h-9 rounded-lg border-2 border-foreground/20 bg-background px-2 font-mono text-xs text-foreground outline-none focus:border-foreground"
                    >
                      {COLUMN_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Legenda i podsumowanie */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-foreground/15 bg-background px-3 py-2 font-mono text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span>Wierszy: <strong>{rows.length}</strong></span>
              <span className="text-primary">Poprawnych: <strong>{validRows.length}</strong></span>
              {errorRowsCount > 0 && (
                <span className="text-destructive">Z błędami: <strong>{errorRowsCount}</strong></span>
              )}
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
                <span className="inline-block size-2.5 rounded-sm border border-amber-500 bg-amber-500/20" />
                niepewne (do sprawdzenia)
              </span>
              <span className="inline-flex items-center gap-1 text-destructive">
                <span className="inline-block size-2.5 rounded-sm border border-destructive bg-destructive/15" />
                błąd walidacji
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canUseAi && uncertainRows.length > 0 && (
                <button
                  type="button"
                  disabled={isRefiningAi}
                  onClick={() => void handleRefineWithAi()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border-2 border-foreground/20 bg-card px-3 py-1 font-heading text-xs font-bold uppercase hover:border-primary hover:text-primary disabled:opacity-50"
                >
                  {isRefiningAi ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5 text-primary" />}
                  Popraw niepewne wiersze z AI ({uncertainRows.length})
                </button>
              )}
              <button
                type="button"
                onClick={addRow}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg border-2 border-foreground/20 bg-card px-3 py-1 font-heading text-xs font-bold uppercase hover:bg-muted"
              >
                <Plus className="size-3.5" />
                Dodaj wiersz
              </button>
            </div>
          </div>

          {errorMsg && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border-2 border-destructive bg-destructive/10 p-3 font-mono text-xs text-destructive">
              <AlertCircle className="size-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {statusMsg && (
            <div role="status" className="rounded-xl border-2 border-primary/40 bg-primary/10 p-3 font-mono text-xs text-primary">
              {statusMsg}
            </div>
          )}

          {/* Podgląd: karty na telefonie */}
          {rows.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-foreground/20 p-8 text-center font-mono text-xs text-muted-foreground">
              Wklej listę zawodników powyżej albo kliknij „Dodaj wiersz”, aby zacząć.
            </div>
          ) : (
            <>
              <div className="space-y-3 md:hidden">
                {rowEvaluations.map(({ row, errors }) => (
                  <div
                    key={row.id}
                    className={cn(
                      "space-y-2.5 rounded-xl border-2 p-3",
                      errors.length > 0 ? "border-destructive bg-destructive/5" : "border-foreground/15 bg-background"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase text-muted-foreground">
                        {row.firstName.value || row.lastName.value
                          ? `${row.firstName.value} ${row.lastName.value}`.trim()
                          : "Nowy wiersz"}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRow(row.id)}
                        aria-label="Usuń wiersz"
                        className="inline-flex size-9 items-center justify-center rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {EDITABLE_FIELDS.map(({ key, label, placeholder }) => {
                        const cell = row[key];
                        const isGuess = cell.value.trim() !== "" && cell.confidence === "guess";
                        return (
                          <label key={key} className="space-y-0.5 font-mono text-[10px] text-muted-foreground">
                            <span>{label}</span>
                            <input
                              type="text"
                              value={cell.value}
                              placeholder={placeholder}
                              onChange={(event) => updateCell(row.id, key, event.target.value)}
                              className={cn(
                                "h-10 w-full rounded-lg border-2 px-2 font-mono text-xs text-foreground outline-none focus:border-foreground",
                                isGuess
                                  ? "border-amber-500 bg-amber-500/10"
                                  : "border-foreground/15 bg-card"
                              )}
                            />
                          </label>
                        );
                      })}
                    </div>
                    {errors.length > 0 && (
                      <ul className="list-disc pl-4 font-mono text-[11px] text-destructive">
                        {errors.map((err) => (
                          <li key={err}>{err}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>

              {/* Podgląd: tabela na desktopie */}
              <div className="hidden overflow-x-auto rounded-xl border-2 border-foreground/20 bg-background md:block">
                <table className="w-full text-left font-mono text-xs">
                  <thead className="border-b-2 border-foreground/15 bg-muted/60 text-[10px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      {EDITABLE_FIELDS.map(({ key, label, widthClass }) => (
                        <th key={key} className={cn("p-2", widthClass)}>
                          {label}
                        </th>
                      ))}
                      <th className="w-12 p-2 text-right">Usuń</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/70">
                    {rowEvaluations.map(({ row, errors }) => (
                      <tr
                        key={row.id}
                        className={cn(errors.length > 0 && "bg-destructive/5")}
                      >
                        {EDITABLE_FIELDS.map(({ key, placeholder }) => {
                          const cell = row[key];
                          const isGuess = cell.value.trim() !== "" && cell.confidence === "guess";
                          return (
                            <td key={key} className="p-1.5 align-top">
                              <input
                                type="text"
                                value={cell.value}
                                placeholder={placeholder}
                                onChange={(event) => updateCell(row.id, key, event.target.value)}
                                className={cn(
                                  "h-9 w-full rounded-lg border-2 px-2 font-mono text-xs outline-none focus:border-foreground",
                                  isGuess
                                    ? "border-amber-500 bg-amber-500/10"
                                    : "border-foreground/15 bg-card"
                                )}
                              />
                              {key === "firstName" && errors.length > 0 && (
                                <p className="mt-1 text-[10px] leading-tight text-destructive">
                                  {errors.join(" ")}
                                </p>
                              )}
                            </td>
                          );
                        })}
                        <td className="p-1.5 text-right align-top">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            aria-label="Usuń wiersz"
                            className="inline-flex size-9 items-center justify-center rounded-lg border border-destructive/30 text-destructive hover:bg-destructive/10"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Stopka z akcjami */}
        <div className="flex flex-col gap-2 border-t-2 border-foreground/15 bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={handleDownloadCsv}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-foreground/20 bg-background px-4 font-heading text-xs font-bold uppercase tracking-wider transition hover:bg-muted disabled:opacity-40"
          >
            <Download className="size-4 text-primary" />
            Pobierz CSV
          </button>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {isConfirmingSave ? (
              <>
                <span className="font-mono text-xs text-muted-foreground">
                  Dodać {validRows.length} poprawnych zawodników?
                </span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setIsConfirmingSave(false)}
                  className="h-11 rounded-xl border-2 border-foreground/20 px-4 font-heading text-xs font-bold uppercase hover:bg-muted"
                >
                  Anuluj
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || validRows.length === 0 || !selectedTeamId}
                  onClick={() => void handleConfirmImport()}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary px-4 font-heading text-xs font-black uppercase tracking-wider text-primary-foreground shadow-[2px_2px_0_0_var(--foreground)] disabled:opacity-50"
                >
                  {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
                  Potwierdź zapis ({validRows.length})
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={validRows.length === 0 || !selectedTeamId || isSubmitting}
                onClick={() => setIsConfirmingSave(true)}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-foreground bg-primary px-4 font-heading text-xs font-black uppercase tracking-wider text-primary-foreground shadow-[3px_3px_0_0_var(--foreground)] disabled:opacity-40"
              >
                <UserPlus className="size-4" />
                Dodaj do drużyny ({validRows.length})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
