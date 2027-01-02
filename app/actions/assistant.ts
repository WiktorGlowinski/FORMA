"use server";

import { revalidatePath } from "next/cache";
import type { CsvPlayerRecord } from "@/app/actions/admin";
import { createTrainingAction } from "@/app/actions/coach";
import { createClient } from "@/lib/supabase-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getErrorMessage } from "@/lib/error-message";
import { recordAppEvent } from "@/lib/app-events";
import { MAX_BIRTH_YEAR, validatePlayerRecord } from "@/lib/player-validation";
import { formatPlayersCsv } from "@/lib/players-csv";
import {
  addDays,
  extractDatesFromMessage,
  parseAssistantCommand,
  todayInPoland,
  type AssistantCommand,
} from "@/lib/assistant-commands";
import {
  GIBBERISH_REPLY,
  PROFANITY_REPLY,
  containsProfanity,
  isGibberish,
} from "@/lib/assistant-moderation";
import { findAllowedPageForRole, type AssistantRole } from "@/lib/assistant/app-map";
import {
  AI_CONSENT_VERSION,
  AI_DISABLED_FALLBACK_REPLY,
  getAiConsent,
  hasValidAiConsent,
  isAiConsentDecision,
  type AiConsentState,
} from "@/lib/assistant/consent";
import { findLocalFaqReply } from "@/lib/assistant/faq";
import { getAssistantKnowledge } from "@/lib/assistant/knowledge";
import { requestPlanWithPseudonymizedPlayers } from "@/lib/assistant/pseudonymize";
import { runQuickPlayerSearch } from "@/lib/assistant/quick-player-search";
import {
  buildLocalCsvGeneration,
  isCsvGenerationRequest,
} from "@/lib/assistant/local-csv";
import { createAiUnavailableReply } from "@/lib/assistant/unavailable-fallback";
import { getAssistantHistory } from "@/lib/assistant/history";
import { AI_CONSENT_REQUIRED } from "@/lib/ai/config";
import {
  AiUnavailableError,
} from "@/lib/ai/errors";
import {
  ASSISTANT_TIMEOUT_REPLY,
  requestAssistantPlan,
  type AssistantPlan,
} from "@/lib/assistant/plan";

interface AssistantProfile {
  userId: string;
  clubId: string;
  role: AssistantRole;
  aiConsentDecision: string | null;
  aiConsentVersion: number | null;
  aiConsentAt: string | null;
}

export interface AssistantHistoryMessage {
  role: "user" | "assistant";
  content: string;
  hasDatabaseResults?: boolean;
}

export interface AssistantTrainingResult {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  teamName: string;
  topic: string | null;
  trainingType: string | null;
  mainGoal: string | null;
  organizationalNote: string | null;
  field: string | null;
  status: string;
  href: string | null;
}

export interface AssistantPlayerResult {
  id: string;
  firstName: string;
  lastName: string;
  birthYear: number | null;
  jerseyNumber: number | null;
  teamName: string;
  href: string | null;
}

export interface AssistantTeamResult {
  id: string;
  name: string;
  ageGroup: string | null;
  playerCount: number;
  players: AssistantPlayerResult[];
  href: string | null;
}

export interface AssistantProposal {
  kind: "create_players";
  teamId: string;
  teamName: string;
  players: CsvPlayerRecord[];
}

export interface AssistantTrainingProposal {
  kind: "create_training";
  teamId: string;
  teamName: string;
  fieldId: string;
  fieldName: string;
  date: string;
  startTime: string;
  endTime: string;
  topic: string;
  mainGoal: string;
  trainingType: string;
  organizationalNote: string;
}

export type AssistantPendingAction = AssistantProposal | AssistantTrainingProposal;

export interface AssistantRosterPlayer {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number | null;
  /** null: trening jeszcze nieoceniony. */
  present: boolean | null;
  score: string | null;
  absenceReason: string | null;
  isGuest: boolean;
  href: string | null;
}

export interface AssistantTrainingRoster {
  trainingId: string;
  date: string;
  startTime: string;
  endTime: string;
  teamName: string;
  field: string | null;
  topic: string | null;
  status: string;
  evaluated: boolean;
  presentCount: number;
  absentCount: number;
  players: AssistantRosterPlayer[];
  href: string | null;
}

export interface AssistantSurveyResponse {
  playerId: string;
  firstName: string;
  lastName: string;
  completed: boolean;
  fatigue: number | null;
  satisfaction: number | null;
  note: string | null;
}

export interface AssistantSurveySummary {
  trainingId: string;
  date: string;
  teamName: string;
  topic: string | null;
  sent: number;
  completed: number;
  avgFatigue: number | null;
  avgSatisfaction: number | null;
  responses: AssistantSurveyResponse[];
  href: string | null;
}

export interface AssistantOpenPage {
  href: string;
  label: string;
}

export interface AssistantReply {
  reply: string;
  openPage?: AssistantOpenPage;
  trainings?: AssistantTrainingResult[];
  players?: AssistantPlayerResult[];
  teams?: AssistantTeamResult[];
  trainingRosters?: AssistantTrainingRoster[];
  surveySummaries?: AssistantSurveySummary[];
  csvRecords?: CsvPlayerRecord[];
  proposal?: AssistantPendingAction;
}

const MAX_ASSISTANT_PLAYERS = 15;
const PLAYER_LIST_LIMIT_REPLY = "Podaj maksymalnie 15 zawodników w jednej wiadomości. Dłuższą listę podziel na części albo użyj importu CSV w panelu admina.";
const ASSISTANT_PUBLIC_ERRORS = new Set([
  "Zaloguj się, aby używać asystenta.",
  "Profil nie ma aktywnego przypisania do klubu.",
  "Asystent jest dostępny dla trenerów i administratorów.",
  "Asystent AI nie jest skonfigurowany. Dodaj GEMINI_API_KEY w konfiguracji serwera.",
  "Asystent AI nie jest skonfigurowany. Ustaw AZURE_OPENAI_ENDPOINT, AZURE_OPENAI_API_KEY, AZURE_OPENAI_DEPLOYMENT i AZURE_OPENAI_API_VERSION.",
  "Usługa AI chwilowo nie odpowiada. Spróbuj ponownie za chwilę.",
  ASSISTANT_TIMEOUT_REPLY,
  "Asystent AI chwilowo osiągnął limit zapytań. Spróbuj ponownie za chwilę.",
  "Klucz GEMINI_API_KEY jest nieprawidłowy albo nie ma dostępu do Gemini API.",
  "Klucz Azure OpenAI jest nieprawidłowy",
  "Usługa AI chwilowo nie odpowiada. Sprawdź GEMINI_API_KEY i GEMINI_MODEL w konfiguracji serwera.",
  "Usługa AI zwróciła odpowiedź w nieoczekiwanym formacie.",
  "Usługa AI nie zwróciła treści odpowiedzi.",
  "Usługa AI zwróciła pustą odpowiedź.",
  "Nie udało się odczytać odpowiedzi asystenta. Spróbuj sformułować polecenie inaczej.",
  "Odpowiedź asystenta ma nieprawidłowy format.",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function getOptionalString(value: unknown): string | undefined {
  const result = getString(value);
  return result || undefined;
}

function getNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeName(value: string) {
  return value.trim().toLocaleLowerCase("pl-PL");
}

function escapeLikeTerm(value: string) {
  return value
    .replace(/[\\%_]/g, "\\$&")
    .replace(/[(),]/g, " ")
    .trim()
    .slice(0, 80);
}

const trainingSearchStopWords = new Set([
  "trening", "treningu", "treningiem", "treningach", "treningi", "treningów",
  "jednostka", "jednostke", "jednostkę", "jednostki", "jednostek", "pokaz",
  "znajdz", "wyszukaj", "wyswietl", "sprawdz", "pokazcie",
  "mi", "prosze", "czy", "co", "jaki", "jaka", "jakie",
  "byl", "byla", "bylo", "byly", "mial", "miala", "na", "w", "z",
  "do", "od", "dnia", "dniu", "dnia", "listopada", "listopad", "stycznia",
  "lutego", "marca", "kwietnia", "maja", "czerwca", "lipca", "sierpnia",
  "wrzesnia", "pazdziernika", "grudnia",
]);

function deriveTrainingSearchTerms(message: string) {
  return Array.from(new Set(
    message
      .toLocaleLowerCase("pl-PL")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .match(/[\p{L}\p{N}-]+/gu) || []
  ))
    .filter((word) => word.length > 2 && !trainingSearchStopWords.has(word))
    .slice(0, 5);
}

function deriveTrainingLocation(message: string) {
  const match = message.match(
    /(?:na|z|w)\s+(?:boisku|obiekcie|hali|stadionie)\s+([\p{L}\p{N} -]{2,60}?)(?=\s+\d{1,2}(?:[./-]|\s+(?:stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|wrzesnia|października|pazdziernika|listopada|grudnia))|[,?.]|$)/iu
  );
  const location = match?.[1]?.trim();
  if (!location || ["boisku", "obiekcie", "hali", "stadionie"].includes(normalizeName(location))) return "";
  return location.replace(/\s+(?:z|w|na|do|dnia)\s*$/iu, "").trim();
}

function deriveTeamName(message: string) {
  const afterTeamWord = message.match(/(?:drużyn(?:ę|a|y)|druzyn(?:e|a|y)|kadr(?:ę|a|y)|skład)\s+(.+)/iu)?.[1];
  if (afterTeamWord) return afterTeamWord.replace(/[?.!,]+$/g, "").trim();
  return "";
}

function derivePlayerName(message: string) {
  const match = message.match(
    /(?:zawodnik\w*|zawodniczk\w*|gracz\w*|piłkarz\w*|kartotek\w*|profil\w*)\s+(?:o\s+)?([\p{L}'-]+\s+[\p{L}'-]+(?:\s+[\p{L}'-]+)?)(?=\s+(?:z|w|na|do|drużyny|zespołu)\b|[,.!?]|$)/iu
  );
  const nameParts = match?.[1]?.trim().split(/\s+/) || [];
  while (nameParts.length > 2 && ["z", "w", "na", "do", "drużyny", "zespołu"].includes(normalizeName(nameParts[nameParts.length - 1]))) {
    nameParts.pop();
  }
  return nameParts.length > 2 ? `${nameParts[0]} ${nameParts[nameParts.length - 1]}` : nameParts.join(" ");
}

function normalizePlayerRecords(value: unknown): CsvPlayerRecord[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;

  const records: CsvPlayerRecord[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const firstName = getString(item.firstName);
    const lastName = getString(item.lastName);
    const rawJerseyNumber = item.jerseyNumber;
    const parsedJerseyNumber = getNumber(rawJerseyNumber);
    const jerseyNumberValue = parsedJerseyNumber === 0 ? null : rawJerseyNumber;
    if (validatePlayerRecord({
      firstName,
      lastName,
      birthYear: item.birthYear,
      jerseyNumber: jerseyNumberValue,
    }).length > 0) return null;

    const birthYear = Number(item.birthYear);
    const jerseyNumber =
      jerseyNumberValue === undefined ||
      jerseyNumberValue === null ||
      (typeof jerseyNumberValue === "string" && !jerseyNumberValue.trim())
        ? null
        : Number(jerseyNumberValue);

    records.push({
      firstName,
      lastName,
      birthYear,
      jerseyNumber,
      phone: getOptionalString(item.phone),
      email: getOptionalString(item.email),
      parentName: getOptionalString(item.parentName),
      parentPhone: getOptionalString(item.parentPhone),
      parentEmail: getOptionalString(item.parentEmail),
    });
  }
  return records;
}

function hasOversizedPlayerList(message: string): boolean {
  const mentionsPlayers = /\b(?:zawodnik\w*|zawodniczk\w*|piłkarz\w*|gracz\w*)\b/i.test(message);
  const requestsCsv = /\b(?:csv|import\w*|eksport\w*)\b/i.test(message);
  const requestsPlayerCreation =
    mentionsPlayers && /\b(?:dodaj|zapisz|przygotuj|wygeneruj|utw[oó]rz|stw[oó]rz|dodawanie)\b/i.test(message);
  if (!requestsCsv && !requestsPlayerCreation) {
    return false;
  }

  const lines = message.split(/\r?\n/).filter((line) => line.trim());
  const birthYearCount = (message.match(/\b(?:19|20)\d{2}\b/g) || []).length;
  const numberedRowCount = lines.filter((line) => /^\s*\d+\s*[.)-]\s*/.test(line)).length;
  const bulletRowCount = lines.filter((line) => /^\s*[-*]\s+/.test(line)).length;
  const nameOnlyRowCount = lines.filter((line) =>
    /^\s*[\p{L}][\p{L}'’-]+(?:\s+[\p{L}][\p{L}'’-]+){1,2}\s*[,;.]?\s*$/u.test(line)
  ).length;
  const playerRowCount = Math.max(numberedRowCount, bulletRowCount, nameOnlyRowCount);

  return Math.max(birthYearCount, playerRowCount) > MAX_ASSISTANT_PLAYERS;
}

function validatePlayerContacts(players: CsvPlayerRecord[]) {
  const currentYear = MAX_BIRTH_YEAR;
  for (const player of players) {
    if (currentYear - player.birthYear < 18) {
      if (!player.parentName || !player.parentPhone || !player.parentEmail) {
        return `Uzupełnij imię, telefon i e-mail opiekuna zawodnika ${player.firstName} ${player.lastName}.`;
      }
    } else if (!player.phone || !player.email) {
      return `Uzupełnij telefon i e-mail zawodnika ${player.firstName} ${player.lastName}.`;
    }
  }
  return null;
}

async function getAssistantProfile(): Promise<AssistantProfile> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Zaloguj się, aby używać asystenta.");

  const { data: profile, error } = await supabaseAdmin
    .from("profiles")
    .select("club_id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (!profile || profile.is_active === false || !profile.club_id) {
    throw new Error("Profil nie ma aktywnego przypisania do klubu.");
  }
  if (!["coach", "coordinator", "club_admin", "master_admin"].includes(profile.role)) {
    throw new Error("Asystent jest dostępny dla trenerów i administratorów.");
  }

  // Osobne zapytanie: jeśli migracja nie została jeszcze nałożona, traktujemy zgodę jako brak (tryb bez AI).
  const { data: consentProfile } = await supabaseAdmin
    .from("profiles")
    .select("ai_consent_decision, ai_consent_version, ai_consent_at")
    .eq("id", user.id)
    .maybeSingle();

  return {
    userId: user.id,
    clubId: profile.club_id,
    role: profile.role as AssistantRole,
    aiConsentDecision: consentProfile?.ai_consent_decision ?? null,
    aiConsentVersion: consentProfile?.ai_consent_version ?? null,
    aiConsentAt: consentProfile?.ai_consent_at ?? null,
  };
}

export async function setAiConsentAction(
  decision: unknown
): Promise<{ success: boolean; consent?: AiConsentState; error?: string }> {
  try {
    if (!isAiConsentDecision(decision)) {
      return { success: false, error: "Nieprawidłowa decyzja zgody." };
    }
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return { success: false, error: "Zaloguj się, aby zapisać zgodę." };
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError || !profile || profile.is_active === false) {
      return { success: false, error: "Profil nie jest aktywny." };
    }

    const now = new Date().toISOString();
    const { error: updateError } = await supabaseAdmin
      .from("profiles")
      .update({
        ai_consent_decision: decision,
        ai_consent_version: AI_CONSENT_VERSION,
        ai_consent_at: now,
      })
      .eq("id", user.id);
    if (updateError) throw updateError;

    return {
      success: true,
      consent: getAiConsent({
        ai_consent_decision: decision,
        ai_consent_version: AI_CONSENT_VERSION,
        ai_consent_at: now,
      }),
    };
  } catch (error: unknown) {
    console.error("Błąd setAiConsentAction:", error);
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się zapisać zgody na AI."),
    };
  }
}

function validateHistory(history: unknown): AssistantHistoryMessage[] {
  return getAssistantHistory(history);
}

async function getAuthorizedTeamIds(profile: AssistantProfile) {
  if (profile.role !== "coach") {
    const { data: teams, error } = await supabaseAdmin
      .from("teams")
      .select("id")
      .eq("club_id", profile.clubId)
      .eq("is_active", true);
    if (error) throw error;
    return (teams || []).map((team) => team.id);
  }

  const { data: assignments, error: assignmentError } = await supabaseAdmin
    .from("team_coaches")
    .select("team_id")
    .eq("coach_id", profile.userId)
    .is("revoked_at", null);
  if (assignmentError) throw assignmentError;
  const assignedTeamIds = (assignments || []).map((assignment) => assignment.team_id);
  if (assignedTeamIds.length === 0) return [];

  const { data: teams, error } = await supabaseAdmin
    .from("teams")
    .select("id")
    .eq("club_id", profile.clubId)
    .eq("is_active", true)
    .in("id", assignedTeamIds);
  if (error) throw error;
  return (teams || []).map((team) => team.id);
}

// Trener otwiera dane w swoim panelu, analityk i administracja w panelu koordynatora.
function trainingHref(profile: AssistantProfile, trainingId: string) {
  return profile.role === "coach" ? `/trener/${trainingId}` : `/koordynator/trening/${trainingId}`;
}

function playerHref(profile: AssistantProfile, playerId: string) {
  return profile.role === "coach" ? `/trener/zawodnicy/${playerId}` : `/koordynator/zawodnik/${playerId}`;
}

/**
 * Zakres treningów: trener widzi treningi przypisanych drużyn oraz te, które prowadzi;
 * analityk (koordynator), administrator i master admin cały klub.
 */
function trainingScopeFilter(profile: AssistantProfile, teamIds: string[]) {
  if (profile.role !== "coach") return null;
  const led = `lead_coach_id.eq.${profile.userId}`;
  return teamIds.length > 0 ? `team_id.in.(${teamIds.join(",")}),${led}` : led;
}

async function findTeam(profile: AssistantProfile, requestedName: string) {
  if (!requestedName) return null;
  const teamIds = await getAuthorizedTeamIds(profile);
  if (teamIds.length === 0) return null;
  const { data: teams, error } = await supabaseAdmin
    .from("teams")
    .select("id, name")
    .eq("club_id", profile.clubId)
    .eq("is_active", true)
    .in("id", teamIds);
  if (error) throw error;
  const wanted = normalizeName(requestedName);
  const exact = (teams || []).find((team) => normalizeName(team.name) === wanted);
  if (exact) return exact;
  // „U15” → „U15 Orły”, o ile pasuje dokładnie jedna drużyna.
  const partial = (teams || []).filter((team) => normalizeName(team.name).includes(wanted));
  return partial.length === 1 ? partial[0] : null;
}

async function searchTrainings(profile: AssistantProfile, data: Record<string, unknown>) {
  const dateStart = getString(data.dateStart);
  const dateEnd = getString(data.dateEnd) || dateStart;
  const topic = getString(data.topic);
  const location = getString(data.location);
  const teamName = getString(data.teamName);
  if (!validDate(dateStart)) {
    return { reply: "Podaj proszę konkretną datę albo zakres dat treningów." };
  }
  if (!validDate(dateEnd) || dateEnd < dateStart) {
    return { reply: "Zakres dat jest nieprawidłowy. Podaj datę końcową nie wcześniejszą niż początkowa." };
  }

  const teamIds = await getAuthorizedTeamIds(profile);
  if (teamIds.length === 0 && profile.role !== "coach") {
    return { reply: "Nie znalazłem aktywnych drużyn dostępnych dla Twojego konta." };
  }
  let scope = trainingScopeFilter(profile, teamIds);
  let scopedTeamIds = teamIds;
  if (teamName) {
    const team = await findTeam(profile, teamName);
    if (!team) return { reply: `Nie znalazłem dostępnej drużyny „${teamName}”. Sprawdź nazwę i spróbuj ponownie.` };
    scopedTeamIds = [team.id];
    scope = null;
  }

  let query = supabaseAdmin
    .from("trainings")
    .select("id, date, start_time, end_time, location, topic, main_goal, training_type, organizational_note, status, team_id, teams!inner(name)")
    .eq("club_id", profile.clubId);
  query = scope ? query.or(scope) : query.in("team_id", scopedTeamIds);
  query = query
    .gte("date", dateStart)
    .lte("date", dateEnd)
    .order("date", { ascending: true })
    .order("start_time", { ascending: true })
    .limit(40);

  const safeLocation = escapeLikeTerm(location);
  if (safeLocation) query = query.ilike("location", `%${safeLocation}%`);
  const searchTerms = Array.from(new Set([
    ...deriveTrainingSearchTerms(topic),
    ...deriveTrainingSearchTerms(getString(data.searchTerms)),
  ])).slice(0, 5);
  const safeTerms = searchTerms.map(escapeLikeTerm).filter(Boolean);
  if (safeTerms.length > 0) {
    query = query.or(safeTerms.flatMap((term) => [
      `topic.ilike.%${term}%`,
      `main_goal.ilike.%${term}%`,
      `training_type.ilike.%${term}%`,
      `organizational_note.ilike.%${term}%`,
    ]).join(","));
  }
  const { data: trainings, error } = await query;
  if (error) throw error;

  const result: AssistantTrainingResult[] = (trainings || []).map((training) => {
    const team = Array.isArray(training.teams) ? training.teams[0] : training.teams;
    return {
      id: training.id,
      date: training.date,
      startTime: training.start_time?.slice(0, 5) || "",
      endTime: training.end_time?.slice(0, 5) || "",
      teamName: team?.name || "Drużyna",
      topic: training.topic,
      trainingType: training.training_type,
      mainGoal: training.main_goal,
      organizationalNote: training.organizational_note,
      field: training.location,
      status: training.status,
      href: trainingHref(profile, training.id),
    };
  });
  if (result.length === 0) return { reply: "Nie znalazłem treningów pasujących do tych kryteriów.", trainings: result };
  return {
    reply: `Znalazłem ${result.length} ${result.length === 1 ? "trening" : "treningów"}.`,
    trainings: result,
  };
}

async function searchPlayers(profile: AssistantProfile, data: Record<string, unknown>) {
  const requestedName = getString(data.playerName);
  if (!requestedName) return { reply: "Podaj proszę imię i nazwisko konkretnego zawodnika, którego mam wyszukać." };
  const words = requestedName.split(/\s+/).filter(Boolean).slice(0, 3);
  if (words.length < 2) {
    return { reply: "Podaj imię i nazwisko zawodnika, żebym mógł znaleźć właściwą osobę." };
  }

  let teamIds = await getAuthorizedTeamIds(profile);
  if (teamIds.length === 0) return { reply: "Nie znalazłem aktywnych drużyn dostępnych dla Twojego konta." };

  const teamName = getString(data.teamName);
  if (teamName) {
    const team = await findTeam(profile, teamName);
    if (!team) return { reply: `Nie znalazłem dostępnej drużyny „${teamName}”.` };
    teamIds = [team.id];
  }

  const safeFirstName = escapeLikeTerm(words[0]);
  const safeLastName = escapeLikeTerm(words[words.length - 1]);
  if (!safeFirstName || !safeLastName) {
    return { reply: "Podaj proszę imię i nazwisko konkretnego zawodnika." };
  }

  let query = supabaseAdmin
    .from("players")
    .select("id, first_name, last_name, birth_year, jersey_number, current_team_id, teams!current_team_id(name)")
    .eq("club_id", profile.clubId)
    .eq("is_active", true)
    .in("current_team_id", teamIds)
    .limit(9);

  query = query
    .ilike("first_name", `%${safeFirstName}%`)
    .ilike("last_name", `%${safeLastName}%`);

  const { data: rows, error } = await query;
  if (error) throw error;

  const result: AssistantPlayerResult[] = (rows || []).map((player) => {
    const team = Array.isArray(player.teams) ? player.teams[0] : player.teams;
    return {
      id: player.id,
      firstName: player.first_name,
      lastName: player.last_name,
      birthYear: player.birth_year,
      jerseyNumber: player.jersey_number,
      teamName: team?.name || "Brak drużyny",
      href: playerHref(profile, player.id),
    };
  });

  if (result.length === 0) {
    return { reply: `Nie znalazłem aktywnego zawodnika „${requestedName}” w dostępnych drużynach. Sprawdź pisownię albo podaj drużynę.` };
  }
  if (result.length === 1) {
    return { reply: `Znalazłem zawodnika ${result[0].firstName} ${result[0].lastName}.`, players: result };
  }
  return { reply: `Znalazłem kilka osób pasujących do „${requestedName}”. Wybierz właściwego zawodnika:`, players: result };
}

async function searchTeam(profile: AssistantProfile, data: Record<string, unknown>) {
  const requestedName = getString(data.teamName);
  if (!requestedName) return { reply: "Podaj nazwę drużyny, której kadrę mam wyświetlić." };

  const team = await findTeam(profile, requestedName);
  if (!team) return { reply: `Nie znalazłem dostępnej drużyny „${requestedName}”.` };

  const { data: teamData, error: teamError } = await supabaseAdmin
    .from("teams")
    .select("id, name, age_group")
    .eq("id", team.id)
    .eq("club_id", profile.clubId)
    .maybeSingle();
  if (teamError) throw teamError;
  if (!teamData) return { reply: "Ta drużyna nie jest już dostępna." };

  const { data: rows, error } = await supabaseAdmin
    .from("players")
    .select("id, first_name, last_name, birth_year, jersey_number")
    .eq("club_id", profile.clubId)
    .eq("current_team_id", team.id)
    .eq("is_active", true)
    .order("last_name")
    .order("first_name")
    .limit(500);
  if (error) throw error;

  const players: AssistantPlayerResult[] = (rows || []).map((player) => ({
    id: player.id,
    firstName: player.first_name,
    lastName: player.last_name,
    birthYear: player.birth_year,
    jerseyNumber: player.jersey_number,
    teamName: teamData.name,
    href: playerHref(profile, player.id),
  }));

  return {
    reply: players.length
      ? `Drużyna ${teamData.name} ma ${players.length} aktywnych zawodników.`
      : `Drużyna ${teamData.name} nie ma obecnie aktywnych zawodników.`,
    teams: [{
      id: teamData.id,
      name: teamData.name,
      ageGroup: teamData.age_group,
      playerCount: players.length,
      players,
      href: profile.role === "coach" ? null : "/admin/druzyny",
    }],
  };
}

async function searchTeams(profile: AssistantProfile) {
  const teamIds = await getAuthorizedTeamIds(profile);
  if (teamIds.length === 0) {
    return { reply: "Nie znalazłem aktywnych drużyn dostępnych dla Twojego konta.", teams: [] };
  }

  const [{ data: teams, error: teamsError }, { data: players, error: playersError }] = await Promise.all([
    supabaseAdmin
      .from("teams")
      .select("id, name, age_group")
      .eq("club_id", profile.clubId)
      .eq("is_active", true)
      .in("id", teamIds)
      .order("name")
      .limit(500),
    supabaseAdmin
      .from("players")
      .select("id, first_name, last_name, birth_year, jersey_number, current_team_id")
      .eq("club_id", profile.clubId)
      .eq("is_active", true)
      .in("current_team_id", teamIds)
      .order("last_name")
      .order("first_name")
      .limit(5000),
  ]);
  if (teamsError) throw teamsError;
  if (playersError) throw playersError;

  const playersByTeam = new Map<string, AssistantPlayerResult[]>();
  for (const player of players || []) {
    const team = (teams || []).find((item) => item.id === player.current_team_id);
    if (!team) continue;
    const teamPlayers = playersByTeam.get(team.id) || [];
    teamPlayers.push({
      id: player.id,
      firstName: player.first_name,
      lastName: player.last_name,
      birthYear: player.birth_year,
      jerseyNumber: player.jersey_number,
      teamName: team.name,
      href: playerHref(profile, player.id),
    });
    playersByTeam.set(team.id, teamPlayers);
  }

  const results: AssistantTeamResult[] = (teams || []).map((team) => {
    const teamPlayers = playersByTeam.get(team.id) || [];
    return {
      id: team.id,
      name: team.name,
      ageGroup: team.age_group,
      playerCount: teamPlayers.length,
      players: teamPlayers,
      href: profile.role === "coach" ? null : "/admin/druzyny",
    };
  });

  return {
    reply: `Masz dostęp do ${results.length} ${results.length === 1 ? "drużyny" : "drużyn"}.`,
    teams: results,
  };
}

const TRAINING_STATUS_LABELS: Record<string, string> = {
  scheduled: "zaplanowany",
  ready: "gotowy",
  unrated: "do oceny",
  completed: "zakończony",
  cancelled: "odwołany",
};

function formatPlDate(isoDate: string) {
  const [year, month, day] = isoDate.split("-");
  return `${Number(day)}.${month}.${year}`;
}

function formatRange(dateStart: string, dateEnd: string) {
  return dateStart === dateEnd ? formatPlDate(dateStart) : `${formatPlDate(dateStart)}–${formatPlDate(dateEnd)}`;
}

function average(values: number[]) {
  if (values.length === 0) return null;
  return Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;
}

function relationOne<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

interface ScopedTrainingRow {
  id: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  location: string | null;
  topic: string | null;
  status: string;
  team_id: string;
  teams: { name: string } | { name: string }[] | null;
}

/** Treningi dostępne dla użytkownika (z uwzględnieniem roli) w zakresie dat albo ostatnie przed datą. */
async function queryScopedTrainings(
  profile: AssistantProfile,
  options: {
    dateStart?: string;
    dateEnd?: string;
    latestUntil?: string;
    teamName?: string;
    limit: number;
    newestFirst?: boolean;
  }
): Promise<{ rows: ScopedTrainingRow[]; reply?: string }> {
  const teamIds = await getAuthorizedTeamIds(profile);
  if (teamIds.length === 0 && profile.role !== "coach") {
    return { rows: [], reply: "Nie znalazłem aktywnych drużyn dostępnych dla Twojego konta." };
  }
  let scope = trainingScopeFilter(profile, teamIds);
  let scopedTeamIds = teamIds;
  if (options.teamName) {
    const team = await findTeam(profile, options.teamName);
    if (!team) {
      return { rows: [], reply: `Nie znalazłem dostępnej drużyny „${options.teamName}”. Sprawdź nazwę i spróbuj ponownie.` };
    }
    scopedTeamIds = [team.id];
    scope = null;
  }

  let query = supabaseAdmin
    .from("trainings")
    .select("id, date, start_time, end_time, location, topic, status, team_id, teams!inner(name)")
    .eq("club_id", profile.clubId)
    .neq("status", "cancelled");
  query = scope ? query.or(scope) : query.in("team_id", scopedTeamIds);
  if (options.dateStart) query = query.gte("date", options.dateStart);
  if (options.dateEnd) query = query.lte("date", options.dateEnd);
  if (options.latestUntil) query = query.lte("date", options.latestUntil);
  const newestFirst = options.newestFirst ?? false;
  const { data, error } = await query
    .order("date", { ascending: !newestFirst })
    .order("start_time", { ascending: !newestFirst })
    .limit(options.limit);
  if (error) throw error;
  return { rows: (data || []) as ScopedTrainingRow[] };
}

async function listTrainingPlayers(profile: AssistantProfile, command: AssistantCommand): Promise<AssistantReply> {
  const today = todayInPoland();
  const { rows, reply } = command.dateStart
    ? await queryScopedTrainings(profile, {
        dateStart: command.dateStart,
        dateEnd: command.dateEnd || command.dateStart,
        teamName: command.teamName,
        limit: 5,
      })
    : await queryScopedTrainings(profile, { latestUntil: today, teamName: command.teamName, limit: 1, newestFirst: true });
  if (reply) return { reply };
  if (rows.length === 0) {
    return {
      reply: command.dateStart
        ? `Nie znalazłem treningów w dniu ${formatRange(command.dateStart, command.dateEnd || command.dateStart)} w dostępnych drużynach.`
        : "Nie znalazłem jeszcze żadnego treningu w dostępnych drużynach.",
    };
  }

  const trainingIds = rows.map((row) => row.id);
  const { data: evaluations, error: evaluationsError } = await supabaseAdmin
    .from("evaluations")
    .select("training_id, player_id, is_present, score, absence_reason, is_guest, players!inner(id, first_name, last_name, jersey_number)")
    .eq("club_id", profile.clubId)
    .in("training_id", trainingIds);
  if (evaluationsError) throw evaluationsError;

  const unevaluatedTeamIds = Array.from(new Set(
    rows.filter((row) => !(evaluations || []).some((item) => item.training_id === row.id)).map((row) => row.team_id)
  ));
  let rosterPlayers: Array<{ id: string; first_name: string; last_name: string; jersey_number: number | null; current_team_id: string }> = [];
  if (unevaluatedTeamIds.length > 0) {
    const { data, error } = await supabaseAdmin
      .from("players")
      .select("id, first_name, last_name, jersey_number, current_team_id")
      .eq("club_id", profile.clubId)
      .eq("is_active", true)
      .in("current_team_id", unevaluatedTeamIds)
      .limit(2000);
    if (error) throw error;
    rosterPlayers = data || [];
  }

  const byName = (left: AssistantRosterPlayer, right: AssistantRosterPlayer) =>
    left.lastName.localeCompare(right.lastName, "pl") || left.firstName.localeCompare(right.firstName, "pl");

  const rosters: AssistantTrainingRoster[] = rows.map((row) => {
    const rowEvaluations = (evaluations || []).filter((item) => item.training_id === row.id);
    const evaluated = rowEvaluations.length > 0;
    const players: AssistantRosterPlayer[] = evaluated
      ? rowEvaluations.flatMap((item) => {
          const player = relationOne(item.players);
          if (!player) return [];
          return [{
            id: player.id,
            firstName: player.first_name,
            lastName: player.last_name,
            jerseyNumber: player.jersey_number,
            present: item.is_present !== false,
            score: item.is_present === false ? null : item.score,
            absenceReason: item.is_present === false ? item.absence_reason : null,
            isGuest: item.is_guest === true,
            href: playerHref(profile, player.id),
          }];
        })
      : rosterPlayers
          .filter((player) => player.current_team_id === row.team_id)
          .map((player) => ({
            id: player.id,
            firstName: player.first_name,
            lastName: player.last_name,
            jerseyNumber: player.jersey_number,
            present: null,
            score: null,
            absenceReason: null,
            isGuest: false,
            href: playerHref(profile, player.id),
          }));
    players.sort(byName);
    return {
      trainingId: row.id,
      date: row.date,
      startTime: row.start_time?.slice(0, 5) || "",
      endTime: row.end_time?.slice(0, 5) || "",
      teamName: relationOne(row.teams)?.name || "Drużyna",
      field: row.location,
      topic: row.topic,
      status: TRAINING_STATUS_LABELS[row.status] || row.status,
      evaluated,
      presentCount: players.filter((player) => player.present === true).length,
      absentCount: players.filter((player) => player.present === false).length,
      players,
      href: trainingHref(profile, row.id),
    };
  });

  if (rosters.length === 1) {
    const [roster] = rosters;
    const prefix = command.dateStart ? "Trening" : "Ostatni trening";
    const when = `${formatPlDate(roster.date)}${roster.startTime ? `, ${roster.startTime}` : ""}`;
    return {
      reply: roster.evaluated
        ? `${prefix} ${roster.teamName} (${when}): obecnych ${roster.presentCount} z ${roster.players.length}.`
        : `${prefix} ${roster.teamName} (${when}) nie jest jeszcze oceniony. Pokazuję aktualny skład drużyny (${roster.players.length} zawodników).`,
      trainingRosters: rosters,
    };
  }
  return {
    reply: `Znalazłem ${rosters.length} treningi w wybranym terminie. Poniżej lista zawodników z każdego z nich.`,
    trainingRosters: rosters,
  };
}

async function listSurveyResults(profile: AssistantProfile, command: AssistantCommand): Promise<AssistantReply> {
  const today = todayInPoland();
  const dateStart = command.dateStart || addDays(today, -13);
  const dateEnd = command.dateEnd || command.dateStart || today;
  const { rows, reply } = await queryScopedTrainings(profile, {
    dateStart,
    dateEnd,
    teamName: command.teamName,
    limit: 40,
    newestFirst: true,
  });
  if (reply) return { reply };
  if (rows.length === 0) {
    return { reply: `Brak treningów w okresie ${formatRange(dateStart, dateEnd)}, więc nie ma też wyników ankiet.` };
  }

  const { data: surveys, error } = await supabaseAdmin
    .from("post_training_surveys")
    .select("training_id, player_id, is_completed, fatigue, satisfaction, feedback_note, players!inner(first_name, last_name)")
    .eq("club_id", profile.clubId)
    .in("training_id", rows.map((row) => row.id));
  if (error) throw error;

  const summaries: AssistantSurveySummary[] = rows.flatMap((row) => {
    const rowSurveys = (surveys || []).filter((survey) => survey.training_id === row.id);
    if (rowSurveys.length === 0) return [];
    const responses: AssistantSurveyResponse[] = rowSurveys.map((survey) => {
      const player = relationOne(survey.players);
      return {
        playerId: survey.player_id,
        firstName: player?.first_name || "",
        lastName: player?.last_name || "",
        completed: survey.is_completed === true,
        fatigue: survey.is_completed ? survey.fatigue : null,
        satisfaction: survey.is_completed ? survey.satisfaction : null,
        note: survey.is_completed && survey.feedback_note ? String(survey.feedback_note).slice(0, 300) : null,
      };
    }).sort((left, right) =>
      Number(right.completed) - Number(left.completed) ||
      left.lastName.localeCompare(right.lastName, "pl")
    );
    const completed = responses.filter((response) => response.completed);
    return [{
      trainingId: row.id,
      date: row.date,
      teamName: relationOne(row.teams)?.name || "Drużyna",
      topic: row.topic,
      sent: responses.length,
      completed: completed.length,
      avgFatigue: average(completed.flatMap((response) => (response.fatigue == null ? [] : [response.fatigue]))),
      avgSatisfaction: average(completed.flatMap((response) => (response.satisfaction == null ? [] : [response.satisfaction]))),
      responses,
      href: trainingHref(profile, row.id),
    }];
  });

  const period = formatRange(dateStart, dateEnd);
  if (summaries.length === 0) {
    return { reply: `W okresie ${period} nie wysłano żadnych ankiet po treningach.` };
  }
  const allCompleted = summaries.flatMap((summary) => summary.responses.filter((response) => response.completed));
  const sent = summaries.reduce((sum, summary) => sum + summary.sent, 0);
  const fatigue = average(allCompleted.flatMap((response) => (response.fatigue == null ? [] : [response.fatigue])));
  const satisfaction = average(allCompleted.flatMap((response) => (response.satisfaction == null ? [] : [response.satisfaction])));
  const highFatigue = allCompleted.filter((response) => (response.fatigue ?? 0) >= 4).length;
  return {
    reply: [
      `Ankiety z okresu ${period}: wypełniono ${allCompleted.length} z ${sent} (${Math.round((allCompleted.length / sent) * 100)}%) po ${summaries.length} ${summaries.length === 1 ? "treningu" : "treningach"}.`,
      allCompleted.length > 0
        ? `Średnie zmęczenie: ${fatigue ?? "–"}/5, średnie zadowolenie: ${satisfaction ?? "–"}/5.`
        : "Nikt jeszcze nie wypełnił ankiety.",
      highFatigue > 0 ? `Wysokie zmęczenie (4–5) zgłosiło ${highFatigue} ${highFatigue === 1 ? "zawodnik" : "zawodników"}. Warto to sprawdzić.` : "",
    ].filter(Boolean).join(" "),
    surveySummaries: summaries,
  };
}

/** Komendy z listy podpowiedzi. Wykonywane bez modelu AI, zawsze w zakresie uprawnień roli. */
async function runAssistantCommand(
  profile: AssistantProfile,
  command: AssistantCommand,
  message: string
): Promise<AssistantReply> {
  switch (command.action) {
    case "list_trainings": {
      const today = todayInPoland();
      const dateStart = command.dateStart || addDays(today, -7);
      const dateEnd = command.dateEnd || command.dateStart || addDays(today, 14);
      const result = await searchTrainings(profile, {
        dateStart,
        dateEnd,
        teamName: command.teamName || "",
        location: deriveTrainingLocation(message),
      });
      return { ...result, reply: `${result.reply} Zakres: ${formatRange(dateStart, dateEnd)}.` };
    }
    case "list_players": {
      if (command.teamName) return searchTeam(profile, { teamName: command.teamName });
      const result = await searchTeams(profile);
      const total = (result.teams || []).reduce((sum, team) => sum + team.playerCount, 0);
      return result.teams && result.teams.length > 0
        ? { ...result, reply: `Lista zawodników: ${total} aktywnych w ${result.teams.length} ${result.teams.length === 1 ? "drużynie" : "drużynach"}. Rozwiń drużynę, aby zobaczyć skład.` }
        : result;
    }
    case "training_players":
      return listTrainingPlayers(profile, command);
    case "survey_results":
      return listSurveyResults(profile, command);
  }
}

function commandFromPlan(action: AssistantCommand["action"], data: Record<string, unknown>): AssistantCommand {
  const dateStart = getString(data.dateStart);
  const dateEnd = getString(data.dateEnd);
  const teamName = getString(data.teamName);
  return {
    action,
    ...(validDate(dateStart) ? { dateStart } : {}),
    ...(validDate(dateEnd) ? { dateEnd } : {}),
    ...(teamName ? { teamName } : {}),
  };
}

function resolvePlanFromMessage(plan: AssistantPlan, message: string): AssistantPlan {
  const data = { ...plan.data };
  const dates = extractDatesFromMessage(message);
  const isTrainingRequest = /\b(trening\w*|jednostk\w*)\b/i.test(message);
  const isCreationRequest = /\b(zaplanuj|dodaj|utw[oó]rz|stw[oó]rz|zorganizuj)\b/i.test(message);
  const isTeamRosterRequest = /\b(cał\w* drużyn\w*|kadr\w*|skład\w*|wszys\w* zawodnik\w*|lista zawodnik\w*)\b/i.test(message);
  const isAllTeamsRequest = /\b(moj\w* drużyn\w*|wszystk\w* drużyn\w*|drużyn\w* (które|ktore) (obsługuj\w*|obsluguj\w*|prowadz\w*)|jak\w* drużyn\w*|drużyn\w* mam)\b/i.test(message);
  const hasPlayerLookup = /\b(poka[zż]|znajd[zź]|wyszukaj|wy[sś]wietl)\b/i.test(message) &&
    /\b(zawodnik\w*|zawodniczk\w*|gracz\w*|piłkarz\w*|kartotek\w*|profil\w*)\b/i.test(message) &&
    !isTeamRosterRequest;

  if (plan.action === "search_trainings" ||
      (isTrainingRequest && dates.length > 0 && !isCreationRequest)) {
    if (dates.length > 0) {
      data.dateStart = dates[0];
      data.dateEnd = dates[dates.length - 1];
    }
    const derivedTerms = deriveTrainingSearchTerms(message);
    if (!getString(data.topic) && derivedTerms.length > 0) {
      data.topic = derivedTerms.join(" ");
    }
    data.searchTerms = derivedTerms.join(" ");
    if (!getString(data.location)) data.location = deriveTrainingLocation(message);
    return { ...plan, action: "search_trainings", data };
  }

  if (plan.action === "search_players" || hasPlayerLookup) {
    const playerName = getString(data.playerName) || derivePlayerName(message);
    if (playerName) data.playerName = playerName;
    return { ...plan, action: "search_players", data };
  }

  if (plan.action === "search_teams" || isAllTeamsRequest) {
    return { ...plan, action: "search_teams", data };
  }

  if (plan.action === "search_team" || isTeamRosterRequest) {
    if (!getString(data.teamName)) {
      data.teamName = deriveTeamName(message);
    }
    return { ...plan, action: "search_team", data };
  }

  return plan;
}

function parseTrainingData(data: Record<string, unknown>) {
  return {
    teamName: getString(data.teamName),
    fieldName: getString(data.fieldName),
    date: getString(data.date),
    startTime: getString(data.startTime),
    endTime: getString(data.endTime),
    topic: getString(data.topic),
    mainGoal: getString(data.mainGoal),
    trainingType: getString(data.trainingType),
    organizationalNote: getString(data.organizationalNote),
  };
}

function validTrainingText(data: ReturnType<typeof parseTrainingData>) {
  return data.teamName.length <= 100 &&
    data.fieldName.length <= 100 &&
    data.topic.length <= 200 &&
    data.mainGoal.length <= 2000 &&
    data.trainingType.length <= 100 &&
    data.organizationalNote.length <= 3000;
}

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function validTime(value: string) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

async function planTrainingCreation(profile: AssistantProfile, data: Record<string, unknown>) {
  const requested = parseTrainingData(data);
  if (!requested.teamName || !requested.fieldName || !requested.date || !requested.startTime || !requested.endTime) {
    return { reply: "Do utworzenia treningu potrzebuję drużyny, boiska, daty oraz godzin rozpoczęcia i zakończenia." };
  }
  if (!validTrainingText(requested)) {
    return { reply: "Opis treningu jest zbyt długi. Skróć temat, cel lub notatkę i spróbuj ponownie." };
  }
  if (!validDate(requested.date) || !validTime(requested.startTime) || !validTime(requested.endTime)) {
    return { reply: "Data albo godziny treningu mają nieprawidłowy format. Podaj datę jako RRRR-MM-DD i godziny jako GG:MM." };
  }
  if (requested.endTime <= requested.startTime) {
    return { reply: "Godzina zakończenia musi być późniejsza niż godzina rozpoczęcia." };
  }

  const team = await findTeam(profile, requested.teamName);
  if (!team) {
    return { reply: "Nie znalazłem aktywnej drużyny o tej nazwie wśród drużyn dostępnych dla Twojego konta. Sprawdź nazwę i spróbuj ponownie." };
  }

  const { data: fields, error } = await supabaseAdmin
    .from("club_fields")
    .select("id, name")
    .eq("club_id", profile.clubId)
    .eq("is_active", true)
    .order("name");
  if (error) throw error;
  const field = (fields || []).find((item) => normalizeName(item.name) === normalizeName(requested.fieldName));
  if (!field) {
    const available = (fields || []).map((item) => item.name).join(", ");
    return { reply: `Nie znalazłem aktywnego boiska „${requested.fieldName}”. Dostępne boiska: ${available || "brak skonfigurowanych boisk"}.` };
  }

  return {
    reply: "Sprawdź dane treningu. Utworzę go dopiero po Twoim potwierdzeniu.",
    proposal: {
      kind: "create_training" as const,
      teamId: team.id,
      teamName: team.name,
      fieldId: field.id,
      fieldName: field.name,
      date: requested.date,
      startTime: requested.startTime,
      endTime: requested.endTime,
      topic: requested.topic,
      mainGoal: requested.mainGoal,
      trainingType: requested.trainingType,
      organizationalNote: requested.organizationalNote,
    },
  };
}

function parsePlayerTeamName(data: Record<string, unknown>) {
  return getString(data.teamName);
}

async function planPlayerCreation(profile: AssistantProfile, data: Record<string, unknown>) {
  if (profile.role === "coach") {
    return { reply: "Dodawanie zawodników jest dostępne tylko dla administratora klubu." };
  }
  const players = normalizePlayerRecords(data.players);
  if (!players) {
    return { reply: "Nie udało mi się odczytać poprawnych danych zawodników. Podaj imię, nazwisko i rocznik każdej osoby." };
  }
  if (players.length > MAX_ASSISTANT_PLAYERS) return { reply: PLAYER_LIST_LIMIT_REPLY };
  const validationError = validatePlayerContacts(players);
  if (validationError) return { reply: validationError };

  const teamName = parsePlayerTeamName(data);
  const team = teamName ? await findTeam(profile, teamName) : null;
  if (teamName && !team) {
    return { reply: `Nie znalazłem aktywnej drużyny „${teamName}”. Sprawdź jej nazwę i ponów polecenie.` };
  }
  if (!team) {
    return { reply: "Do której aktywnej drużyny przypisać zawodników? Podaj jej nazwę." };
  }

  return {
    reply: `Przygotowałem ${players.length} zawodników do dodania do drużyny ${team.name}. Sprawdź podgląd i potwierdź zapis.`,
    proposal: {
      kind: "create_players" as const,
      teamId: team.id,
      teamName: team.name,
      players,
    },
  };
}

const ASSISTANT_RATE_WINDOW_MS = 60_000;
const ASSISTANT_RATE_MAX_REQUESTS = 20;
const assistantRateLimit = new Map<string, number[]>();

function isAssistantRateLimited(userId: string): boolean {
  const now = Date.now();
  const cutoff = now - ASSISTANT_RATE_WINDOW_MS;
  const timestamps = (assistantRateLimit.get(userId) || []).filter((ts) => ts > cutoff);
  if (timestamps.length >= ASSISTANT_RATE_MAX_REQUESTS) {
    assistantRateLimit.set(userId, timestamps);
    return true;
  }
  timestamps.push(now);
  assistantRateLimit.set(userId, timestamps);
  if (assistantRateLimit.size > 1000) {
    for (const [key, list] of assistantRateLimit.entries()) {
      const fresh = list.filter((ts) => ts > cutoff);
      if (fresh.length === 0) assistantRateLimit.delete(key);
      else assistantRateLimit.set(key, fresh);
    }
  }
  return false;
}

export async function runAssistantAction(
  rawMessage: string,
  rawHistory: unknown
): Promise<{ success: boolean; data?: AssistantReply; error?: string }> {
  try {
    const profile = await getAssistantProfile();
    if (isAssistantRateLimited(profile.userId)) {
      return { success: false, error: "Zbyt wiele zapytań do asystenta. Odczekaj chwilę i spróbuj ponownie." };
    }
    const message = rawMessage.trim();
    if (!message || message.length > 3000) {
      return { success: false, error: "Wpisz polecenie do 3000 znaków." };
    }
    // Moderacja przed wysłaniem do AI: wulgaryzmy i bezsensowne wiadomości nie trafiają do modelu.
    if (containsProfanity(message)) {
      return { success: true, data: { reply: PROFANITY_REPLY } };
    }
    if (isGibberish(message)) {
      return { success: true, data: { reply: GIBBERISH_REPLY } };
    }
    if (hasOversizedPlayerList(message)) {
      return { success: true, data: { reply: PLAYER_LIST_LIMIT_REPLY } };
    }
    const history = validateHistory(rawHistory).filter((item) => !hasOversizedPlayerList(item.content));

    // Komendy z podpowiedzi (treningi, zawodnicy, ankiety) nie wymagają AI ani zgody.
    const command = parseAssistantCommand(message);
    if (command) {
      return { success: true, data: await runAssistantCommand(profile, command, message) };
    }

    if (isCsvGenerationRequest(message)) {
      if (profile.role === "coach") {
        return {
          success: true,
          data: { reply: "Generowanie list zawodników jest dostępne w panelu administratora." },
        };
      }
      const localCsv = buildLocalCsvGeneration(message, new Date().getFullYear());
      if (localCsv) return { success: true, data: localCsv };
    }

    // Bez wymaganej zgody: wyłącznie lokalne FAQ roli albo stały komunikat.
    // Dostawca AI nie jest wywoływany bez zgody, gdy jej wymaganie jest aktywne.
    if (!hasValidAiConsent({
      ai_consent_decision: profile.aiConsentDecision,
      ai_consent_version: profile.aiConsentVersion,
      ai_consent_at: profile.aiConsentAt,
    }, AI_CONSENT_REQUIRED)) {
      const faqReply = findLocalFaqReply(message, profile.role);
      if (faqReply) {
        return {
          success: true,
          data: {
            reply: faqReply.answer,
            ...(faqReply.openPage ? { openPage: faqReply.openPage } : {}),
          },
        };
      }
      return {
        success: true,
        data: { reply: AI_DISABLED_FALLBACK_REPLY },
      };
    }

    let plan: AssistantPlan;
    try {
      const knowledge = getAssistantKnowledge(profile.role);
      const supabase = await createClient();
      const authorizedTeamIds = await getAuthorizedTeamIds(profile);
      let roster: Array<{
        first_name: string;
        last_name: string;
        current_team_id: string | null;
        is_active: boolean | null;
      }> = [];
      if (authorizedTeamIds.length > 0) {
        const { data: players, error: playersError } = await supabase
          .from("players")
          .select("first_name, last_name, current_team_id, is_active")
          .eq("club_id", profile.clubId)
          .in("current_team_id", authorizedTeamIds);
        if (playersError) throw playersError;
        roster = players ?? [];
      }

      const playerNames = roster.map((player) => ({
        firstName: player.first_name,
        lastName: player.last_name,
      }));
      const accessiblePlayers = roster
        .filter((player) => player.is_active)
        .map((player) => ({
          firstName: player.first_name,
          lastName: player.last_name,
        }));

      const assistantResponse = await runQuickPlayerSearch(
        message,
        accessiblePlayers,
        (playerName) => searchPlayers(profile, { playerName }),
        () =>
          requestPlanWithPseudonymizedPlayers(
            message,
            history,
            playerNames,
            (anonymizedMessage, anonymizedHistory) =>
              requestAssistantPlan(
                anonymizedMessage,
                anonymizedHistory,
                profile.role,
                knowledge,
                "runAssistantAction"
              )
          )
      );
      if (assistantResponse.kind === "quick") {
        return { success: true, data: assistantResponse.result };
      }
      plan = resolvePlanFromMessage(assistantResponse.result, message);
    } catch (error: unknown) {
      if (error instanceof AiUnavailableError) {
        await recordAppEvent({
          kind: "ai_fallback",
          source: "runAssistantAction",
          clubId: profile.clubId,
          message: "Asystent przeszedł do odpowiedzi w trybie podstawowym.",
        });
        return createAiUnavailableReply(message, profile.role);
      }
      if (error instanceof Error && error.message === ASSISTANT_TIMEOUT_REPLY) throw error;
      const rosterRequest = /\b(cał\w* drużyn\w*|kadr\w*|skład\w*|wszys\w* zawodnik\w*|lista zawodnik\w*)\b/i.test(message);
      const allTeamsRequest = /\b(moj\w* drużyn\w*|wszystk\w* drużyn\w*|drużyn\w* (które|ktore) (obsługuj\w*|obsluguj\w*|prowadz\w*)|jak\w* drużyn\w*|drużyn\w* mam)\b/i.test(message);
      if (allTeamsRequest) {
        return { success: true, data: await searchTeams(profile) };
      }
      const teamName = deriveTeamName(message);
      if (rosterRequest && teamName) {
        return { success: true, data: await searchTeam(profile, { teamName }) };
      }
      throw error;
    }
    switch (plan.action) {
      case "search_trainings":
        return { success: true, data: await searchTrainings(profile, plan.data) };
      case "search_players":
        return { success: true, data: await searchPlayers(profile, plan.data) };
      case "search_team":
        return { success: true, data: await searchTeam(profile, plan.data) };
      case "search_teams":
        return { success: true, data: await searchTeams(profile) };
      case "training_players":
      case "survey_results":
        return { success: true, data: await runAssistantCommand(profile, commandFromPlan(plan.action, plan.data), message) };
      case "generate_csv": {
        if (profile.role === "coach") {
          return { success: true, data: { reply: "Generowanie list zawodników jest dostępne w panelu administratora." } };
        }
        const players = normalizePlayerRecords(plan.data.players);
        if (!players) {
          return {
            success: true,
            data: {
              reply: "Podaj listę zawodników z imieniem, nazwiskiem i rocznikiem (np. Jan Kowalski 2011, Anna Nowak 2012 nr 10), a przygotuję gotowy plik CSV do importu.",
            },
          };
        }
        if (players.length > MAX_ASSISTANT_PLAYERS) {
          return { success: true, data: { reply: PLAYER_LIST_LIMIT_REPLY } };
        }
        const missingContactsNote = validatePlayerContacts(players)
          ? " Brakujące dane kontaktowe zostawiłem puste — możesz je uzupełnić w pliku przed importem lub później w panelu."
          : "";
        return {
          success: true,
          data: {
            reply: `Przygotowałem plik CSV dla ${players.length} zawodników (separator średnik, gotowy do importu w zakładce „Gracze”). Przejrzyj podgląd i kliknij „Pobierz CSV”.${missingContactsNote}`,
            csvRecords: players,
          },
        };
      }
      case "create_players":
        return { success: true, data: await planPlayerCreation(profile, plan.data) };
      case "create_training":
        return { success: true, data: await planTrainingCreation(profile, plan.data) };
      case "open_page": {
        const target = findAllowedPageForRole(profile.role, getString(plan.data.href));
        if (!target) {
          return {
            success: true,
            data: { reply: plan.reply || "Nie masz dostępu do tej strony." },
          };
        }
        return {
          success: true,
          data: {
            reply: plan.reply || `Możesz przejść do ekranu „${target.label}”.`,
            openPage: { href: target.href, label: target.label },
          },
        };
      }
      case "none":
        return { success: true, data: { reply: plan.reply || "W czym mogę pomóc?" } };
      default:
        return { success: true, data: { reply: "Mogę wyszukać treningi, przygotować CSV albo zaplanować utworzenie zawodników lub treningu." } };
    }
  } catch (error: unknown) {
    console.error("Błąd runAssistantAction:", error);
    await recordAppEvent({
      kind: "server_error",
      source: "runAssistantAction",
      message: "Nie udało się wykonać polecenia asystenta.",
    });
    const publicError =
      error instanceof Error && ASSISTANT_PUBLIC_ERRORS.has(error.message)
        ? error.message
        : "Nie udało się wykonać polecenia asystenta.";
    return { success: false, error: publicError };
  }
}

function isPlayerProposal(value: unknown): value is AssistantProposal {
  return isRecord(value) &&
    value.kind === "create_players" &&
    typeof value.teamId === "string" &&
    typeof value.teamName === "string" &&
    Array.isArray(value.players);
}

function isTrainingProposal(value: unknown): value is AssistantTrainingProposal {
  return isRecord(value) &&
    value.kind === "create_training" &&
    typeof value.teamId === "string" &&
    typeof value.teamName === "string" &&
    typeof value.fieldId === "string" &&
    typeof value.fieldName === "string" &&
    typeof value.date === "string" &&
    typeof value.startTime === "string" &&
    typeof value.endTime === "string";
}

export async function confirmAssistantAction(rawProposal: unknown) {
  try {
    const profile = await getAssistantProfile();
    if (isPlayerProposal(rawProposal)) {
      if (profile.role === "coach") {
        return { success: false, message: "Dodawanie zawodników jest dostępne tylko dla administratora klubu." };
      }
      const players = normalizePlayerRecords(rawProposal.players);
      if (!players) return { success: false, message: "Dane zawodników są nieprawidłowe. Wygeneruj podgląd ponownie." };
      if (players.length > MAX_ASSISTANT_PLAYERS) {
        return { success: false, message: PLAYER_LIST_LIMIT_REPLY };
      }
      const validationError = validatePlayerContacts(players);
      if (validationError) return { success: false, message: validationError };
      const team = await findTeam(profile, rawProposal.teamName);
      if (!team || team.id !== rawProposal.teamId) {
        return { success: false, message: "Drużyna docelowa jest niedostępna. Wygeneruj podgląd ponownie." };
      }

      const currentYear = new Date().getFullYear();
      const rows = players.map((player) => {
        const isJunior = player.birthYear ? currentYear - player.birthYear < 18 : false;
        return {
          club_id: profile.clubId,
          current_team_id: team.id,
          first_name: player.firstName.trim(),
          last_name: player.lastName.trim(),
          jersey_number: player.jerseyNumber ?? null,
          birth_year: player.birthYear ?? null,
          phone: player.phone?.trim() || null,
          email: player.email?.trim().toLowerCase() || null,
          parent_name: player.parentName?.trim() || null,
          parent_phone: player.parentPhone?.trim() || null,
          parent_email: player.parentEmail?.trim().toLowerCase() || null,
          preferred_survey_recipient: isJunior ? "parent" : "player",
          is_active: true,
        };
      });

      const { data: created, error: insertError } = await supabaseAdmin
        .from("players")
        .insert(rows)
        .select("id");
      if (insertError) throw insertError;

      const createdCount = created?.length || 0;
      if (createdCount > 0) {
        const historyRows = created.map((player) => ({
          club_id: profile.clubId,
          player_id: player.id,
          team_id: team.id,
          joined_at: new Date().toISOString(),
        }));
        const { error: historyError } = await supabaseAdmin
          .from("player_team_history")
          .insert(historyRows);
        if (historyError) throw historyError;
      }
      if (createdCount > 0) {
        revalidatePath("/admin/zawodnicy");
        revalidatePath("/admin");
      }
      return {
        success: true,
        message: `Dodano ${createdCount} zawodników do drużyny ${team.name}.`,
      };
    }

    if (isTrainingProposal(rawProposal)) {
      const requestedTraining = parseTrainingData({
        teamName: rawProposal.teamName,
        fieldName: rawProposal.fieldName,
        date: rawProposal.date,
        startTime: rawProposal.startTime,
        endTime: rawProposal.endTime,
        topic: rawProposal.topic,
        mainGoal: rawProposal.mainGoal,
        trainingType: rawProposal.trainingType,
        organizationalNote: rawProposal.organizationalNote,
      });
      const teamIds = await getAuthorizedTeamIds(profile);
      if (!teamIds.includes(rawProposal.teamId)) {
        return { success: false, message: "Nie masz już dostępu do wybranej drużyny." };
      }
      if (!validTrainingText(requestedTraining) ||
          !validDate(rawProposal.date) ||
          !validTime(rawProposal.startTime) ||
          !validTime(rawProposal.endTime) ||
          rawProposal.endTime <= rawProposal.startTime) {
        return { success: false, message: "Dane treningu są nieprawidłowe. Wygeneruj podgląd ponownie." };
      }
      const { data: team, error: teamError } = await supabaseAdmin
        .from("teams")
        .select("id, name, club_id, is_active")
        .eq("id", rawProposal.teamId)
        .eq("club_id", profile.clubId)
        .eq("is_active", true)
        .maybeSingle();
      if (teamError) throw teamError;
      const { data: field, error: fieldError } = await supabaseAdmin
        .from("club_fields")
        .select("id, name")
        .eq("id", rawProposal.fieldId)
        .eq("club_id", profile.clubId)
        .eq("is_active", true)
        .maybeSingle();
      if (fieldError) throw fieldError;
      if (!team || !field) {
        return { success: false, message: "Dane treningu lub wybrane boisko są już nieaktualne. Wygeneruj podgląd ponownie." };
      }

      if (profile.role === "coach") {
        const result = await createTrainingAction({
          teamId: team.id,
          date: rawProposal.date,
          startTime: `${rawProposal.startTime}:00`,
          endTime: `${rawProposal.endTime}:00`,
          fieldId: field.id,
          topic: getString(rawProposal.topic) || undefined,
          mainGoal: getString(rawProposal.mainGoal) || undefined,
          trainingType: getString(rawProposal.trainingType) || undefined,
          organizationalNote: getString(rawProposal.organizationalNote) || undefined,
        });
        if (!result.success) return { success: false, message: result.error || "Nie udało się utworzyć treningu." };
      } else {
        const { error } = await supabaseAdmin
          .from("trainings")
          .insert({
            club_id: team.club_id,
            team_id: team.id,
            lead_coach_id: null,
            date: rawProposal.date,
            start_time: `${rawProposal.startTime}:00`,
            end_time: `${rawProposal.endTime}:00`,
            location: field.name,
            topic: getString(rawProposal.topic) || null,
            main_goal: getString(rawProposal.mainGoal) || null,
            training_type: getString(rawProposal.trainingType) || null,
            organizational_note: getString(rawProposal.organizationalNote) || null,
            status: "scheduled",
            survey_enabled: false,
          });
        if (error) throw error;
        revalidatePath("/admin");
        revalidatePath("/admin/druzyny");
      }

      revalidatePath("/trener");
      return { success: true, message: `Zaplanowano trening drużyny ${team.name} na ${rawProposal.date}.` };
    }

    return { success: false, message: "Nieprawidłowa lub nieaktualna operacja." };
  } catch (error: unknown) {
    console.error("Błąd confirmAssistantAction:", error);
    await recordAppEvent({
      kind: "server_error",
      source: "confirmAssistantAction",
      message: "Nie udało się zatwierdzić operacji asystenta.",
    });
    return { success: false, message: getErrorMessage(error, "Nie udało się zatwierdzić operacji.") };
  }
}

export interface RefinedRosterRowInput {
  id: string;
  rawLine: string;
  firstName: string;
  lastName: string;
  birthYear: string;
  jerseyNumber: string;
  phone: string;
  email: string;
  parentName: string;
  parentPhone: string;
  parentEmail: string;
}

export async function refineRosterRowsWithAiAction(
  rawRows: unknown
): Promise<{ success: boolean; rows?: RefinedRosterRowInput[]; error?: string }> {
  try {
    const profile = await getAssistantProfile();
    if (profile.role === "coach") {
      return { success: false, error: "Ta funkcja jest dostępna tylko dla administratora klubu." };
    }
    if (!hasValidAiConsent({
      ai_consent_decision: profile.aiConsentDecision,
      ai_consent_version: profile.aiConsentVersion,
      ai_consent_at: profile.aiConsentAt,
    }, AI_CONSENT_REQUIRED)) {
      return { success: false, error: "Wymagana jest aktywna zgoda na AI." };
    }
    if (!Array.isArray(rawRows) || rawRows.length === 0 || rawRows.length > 30) {
      return { success: false, error: "Przekaż od 1 do 30 niepewnych wierszy." };
    }
    const sanitized: RefinedRosterRowInput[] = rawRows
      .filter(isRecord)
      .map((item) => ({
        id: getString(item.id),
        rawLine: getString(item.rawLine).slice(0, 500),
        firstName: getString(item.firstName).slice(0, 100),
        lastName: getString(item.lastName).slice(0, 100),
        birthYear: getString(item.birthYear).slice(0, 10),
        jerseyNumber: getString(item.jerseyNumber).slice(0, 10),
        phone: getString(item.phone).slice(0, 40),
        email: getString(item.email).slice(0, 120),
        parentName: getString(item.parentName).slice(0, 120),
        parentPhone: getString(item.parentPhone).slice(0, 40),
        parentEmail: getString(item.parentEmail).slice(0, 120),
      }))
      .filter((row) => row.id.length > 0);

    if (sanitized.length === 0) {
      return { success: false, error: "Brak poprawnych wierszy do poprawy." };
    }

    const prompt = [
      "Popraw wyłącznie rozpoznanie pól dla poniższych niepewnych wierszy listy zawodników.",
      "Nie wymyślaj brakujących danych — czego nie ma w tekście, zostaw puste.",
      "Zwróć action \"generate_csv\" i data.players jako tablicę w tej samej kolejności.",
      JSON.stringify(sanitized.map((r) => ({
        rawLine: r.rawLine,
        firstName: r.firstName,
        lastName: r.lastName,
        birthYear: r.birthYear,
        jerseyNumber: r.jerseyNumber,
        phone: r.phone,
        email: r.email,
        parentName: r.parentName,
        parentPhone: r.parentPhone,
        parentEmail: r.parentEmail,
      }))),
    ].join("\n");

    const plan = await requestAssistantPlan(
      prompt,
      [],
      profile.role,
      getAssistantKnowledge(profile.role),
      "refineRosterRowsWithAiAction"
    );
    const playersRaw = Array.isArray(plan.data.players) ? plan.data.players : [];
    const merged: RefinedRosterRowInput[] = sanitized.map((orig, idx) => {
      const cand = playersRaw[idx];
      if (!isRecord(cand)) return orig;
      return {
        id: orig.id,
        rawLine: orig.rawLine,
        firstName: getString(cand.firstName) || orig.firstName,
        lastName: getString(cand.lastName) || orig.lastName,
        birthYear:
          cand.birthYear != null && String(cand.birthYear).trim() !== ""
            ? String(cand.birthYear).trim()
            : orig.birthYear,
        jerseyNumber:
          cand.jerseyNumber != null && String(cand.jerseyNumber).trim() !== ""
            ? String(cand.jerseyNumber).trim()
            : orig.jerseyNumber,
        phone: getString(cand.phone) || orig.phone,
        email: getString(cand.email) || orig.email,
        parentName: getString(cand.parentName) || orig.parentName,
        parentPhone: getString(cand.parentPhone) || orig.parentPhone,
        parentEmail: getString(cand.parentEmail) || orig.parentEmail,
      };
    });

    return { success: true, rows: merged };
  } catch (error: unknown) {
    console.error("Błąd refineRosterRowsWithAiAction:", error);
    await recordAppEvent({
      kind: "server_error",
      source: "refineRosterRowsWithAiAction",
      message: "Nie udało się poprawić wierszy z AI.",
    });
    return {
      success: false,
      error: getErrorMessage(error, "Nie udało się poprawić wierszy z AI."),
    };
  }
}

export async function downloadAssistantCsvAction(rawRecords: unknown) {
  try {
    const profile = await getAssistantProfile();
    if (profile.role === "coach") {
      return { success: false, error: "Eksport zawodników jest dostępny tylko dla administratora klubu." };
    }
    const records = normalizePlayerRecords(rawRecords);
    if (!records) return { success: false, error: "Dane CSV są nieprawidłowe. Wygeneruj listę ponownie." };
    return { success: true, csv: formatPlayersCsv(records) };
  } catch (error: unknown) {
    console.error("Błąd downloadAssistantCsvAction:", error);
    await recordAppEvent({
      kind: "server_error",
      source: "downloadAssistantCsvAction",
      message: "Nie udało się przygotować pliku CSV.",
    });
    return { success: false, error: getErrorMessage(error, "Nie udało się przygotować pliku CSV.") };
  }
}
