// Komendy Asystenta FORMA rozpoznawane bez modelu AI.
// Moduł jest współdzielony: przeglądarka sprawdza, czy wiadomość to komenda
// (wtedy nie trzeba zgody na Gemini), a serwer wykonuje ją z kontrolą uprawnień.

export type AssistantCommandAction =
  | "list_trainings"
  | "training_players"
  | "list_players"
  | "survey_results";

export interface AssistantCommand {
  action: AssistantCommandAction;
  /** Zakres dat (RRRR-MM-DD). Brak = domyślny zakres komendy. */
  dateStart?: string;
  dateEnd?: string;
  teamName?: string;
}

// ───────── Daty ─────────

const MONTHS: Record<string, number> = {
  stycznia: 1, styczen: 1, lutego: 2, luty: 2, marca: 3, marzec: 3,
  kwietnia: 4, kwiecien: 4, maja: 5, maj: 5, czerwca: 6, czerwiec: 6,
  lipca: 7, lipiec: 7, sierpnia: 8, sierpien: 8, wrzesnia: 9, wrzesien: 9,
  pazdziernika: 10, pazdziernik: 10, listopada: 11, listopad: 11,
  grudnia: 12, grudzien: 12,
};

function stripAccents(value: string) {
  return value.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function validDateParts(year: number, month: number, day: number) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function formatDateParts(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Dzisiejsza data w strefie Europe/Warsaw (RRRR-MM-DD). */
export function todayInPoland(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(isoDate: string, days: number) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/** Konkretne daty w treści: 2026-11-05, 5.11, 5.11.2026, 5 listopada (2026). */
export function extractDatesFromMessage(message: string, today = todayInPoland()) {
  const found: Array<{ index: number; date: string }> = [];
  const currentYear = Number(today.slice(0, 4));

  for (const match of message.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    if (validDateParts(year, month, day)) found.push({ index: match.index ?? 0, date: formatDateParts(year, month, day) });
  }

  for (const match of message.matchAll(/\b(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?\b/g)) {
    const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3] || currentYear)];
    if (validDateParts(year, month, day)) found.push({ index: match.index ?? 0, date: formatDateParts(year, month, day) });
  }

  const text = stripAccents(message);
  const wordPattern = /\b(\d{1,2})\s+(stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|wrzesnia|pazdziernika|listopada|grudnia)(?:\s+(\d{4}))?\b/g;
  for (const match of text.matchAll(wordPattern)) {
    const month = MONTHS[match[2]];
    const [day, year] = [Number(match[1]), Number(match[3] || currentYear)];
    if (month && validDateParts(year, month, day)) found.push({ index: match.index ?? 0, date: formatDateParts(year, month, day) });
  }

  return found
    .sort((left, right) => left.index - right.index)
    .map((item) => item.date)
    .filter((date, index, dates) => dates.indexOf(date) === index);
}

function startOfWeek(isoDate: string) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0 = niedziela
  return addDays(isoDate, -((weekday + 6) % 7));
}

/** Zakres dat z treści (konkretne daty albo określenia względne). */
export function extractDateRange(message: string, today = todayInPoland()) {
  const dates = extractDatesFromMessage(message, today);
  if (dates.length > 0) {
    const sorted = [...dates].sort();
    return { dateStart: sorted[0], dateEnd: sorted[sorted.length - 1] };
  }

  const text = stripAccents(message);
  if (/\bprzedwczoraj\w*/.test(text)) return { dateStart: addDays(today, -2), dateEnd: addDays(today, -2) };
  if (/\bwczoraj\w*/.test(text)) return { dateStart: addDays(today, -1), dateEnd: addDays(today, -1) };
  if (/\bpojutrze\b/.test(text)) return { dateStart: addDays(today, 2), dateEnd: addDays(today, 2) };
  if (/\bjutr\w*/.test(text)) return { dateStart: addDays(today, 1), dateEnd: addDays(today, 1) };
  if (/\b(dzis|dzisiaj|dzisiejsz\w*)\b/.test(text)) return { dateStart: today, dateEnd: today };

  const lastDays = text.match(/\b(ostatni\w*|minion\w*)\s+(\d{1,3})\s+dni\b/);
  if (lastDays) {
    const days = Math.min(Number(lastDays[2]), 366);
    return { dateStart: addDays(today, -(days - 1)), dateEnd: today };
  }

  const monday = startOfWeek(today);
  if (/\b(w )?(tym|biezacym) tygodniu\b/.test(text)) return { dateStart: monday, dateEnd: addDays(monday, 6) };
  if (/\b(zeszl\w*|poprzedni\w*|ubieg\w*|ostatni\w*) tydz\w*|\b(zeszlym|poprzednim|ubieglym|ostatnim) tygodniu\b/.test(text)) {
    return { dateStart: addDays(monday, -7), dateEnd: addDays(monday, -1) };
  }
  if (/\b(przyszl\w*|nastepn\w*|kolejn\w*) tydz\w*|\b(przyszlym|nastepnym|kolejnym) tygodniu\b/.test(text)) {
    return { dateStart: addDays(monday, 7), dateEnd: addDays(monday, 13) };
  }

  const monthStart = `${today.slice(0, 8)}01`;
  if (/\b(w )?(tym|biezacym) miesiacu\b/.test(text)) {
    const [year, month] = today.split("-").map(Number);
    const nextMonth = month === 12 ? `${year + 1}-01-01` : formatDateParts(year, month + 1, 1);
    return { dateStart: monthStart, dateEnd: addDays(nextMonth, -1) };
  }
  if (/\b(zeszl\w*|poprzedni\w*|ubieg\w*) miesi\w*/.test(text)) {
    const previousEnd = addDays(monthStart, -1);
    return { dateStart: `${previousEnd.slice(0, 8)}01`, dateEnd: previousEnd };
  }
  return null;
}

// ───────── Drużyna ─────────

export function extractTeamName(message: string) {
  const ageGroup = message.match(/\b[Uu]\s?-?(\d{1,2})\b/);
  if (ageGroup) return `U${ageGroup[1]}`;
  const named = message.match(/(?:^|\s)(?:drużyn\p{L}*|druzyn\p{L}*|zespo[łl]\p{L}*|grup\p{L}*)\s+([\p{L}\p{N}][\p{L}\p{N} -]{0,40}?)(?=\s+(?:z|w|na|od|do|dnia|wczoraj|dzi[sś]|jutro|ostatni\w*)\b|[?.!,]|$)/iu);
  const name = named?.[1]?.trim();
  if (!name || /^(moj\w*|wszystk\w*|klub\w*|t[ea]j|tych)$/iu.test(name)) return undefined;
  return name;
}

// ───────── Rozpoznawanie komend ─────────

function normalize(value: string) {
  return stripAccents(value).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

const SHOW = /\b(pokaz\w*|wyswietl\w*|podaj\w*|wypisz\w*|lista|liste|listy|zestawien\w*|jakie|jaka|kto|ktorzy|sprawdz\w*|daj)\b/;
const CREATE = /\b(zaplanuj\w*|dodaj\w*|utworz\w*|stworz\w*|zorganizuj\w*|usun\w*|edytuj\w*|zmien\w*|przygotuj csv|wyslij\w*|wysylac|jak (moge |mam )?(wyslac|ocenic|dodac))\b/;
const TRAINING = /\b(trening\w*|zajec\w*|zajecia|jednost\w*)\b/;
const PLAYERS_PLURAL = /\b(zawodnikow|zawodnicy|zawodniczki|zawodniczek|graczy|gracze|pilkarzy|sklad\w*|kadr\w*|obecn\w*|nieobecn\w*|frekwencj\w*)\b/;
const SURVEY = /\b(ankiet\w*|zmeczeni\w*|zadowoleni\w*)\b/;

export function parseAssistantCommand(message: string, today?: string): AssistantCommand | null {
  const text = normalize(message);
  if (!text || text.length > 200 || CREATE.test(text)) return null;
  // Pytania „jak/gdzie/dlaczego…” to prośba o wyjaśnienie, nie o dane.
  if (/^(jak|gdzie|dlaczego|czemu|po co|czym|co oznacza|co to|czy moge|czy mozna)\b/.test(text)) return null;

  // Datę bieżącą liczymy dopiero tutaj (po odrzuceniu wiadomości, które nie są komendami).
  const range = extractDateRange(message, today ?? todayInPoland()) ?? undefined;
  const teamName = extractTeamName(message);
  const base = { ...range, ...(teamName ? { teamName } : {}) };

  // „Pokaż wyniki ankiet (z wczoraj / U15)”
  if (SURVEY.test(text) && (SHOW.test(text) || /\bwynik\w*|\bodpowiedz\w*|\bsrednia\w*/.test(text))) {
    return { action: "survey_results", ...base };
  }

  // „Podaj listę zawodników z treningu 12.11”, „Kto był na treningu wczoraj?”
  const askedWhoWasThere = /\bkto (byl|przyszedl|bedzie|jest)\b/.test(text);
  if (TRAINING.test(text) && (PLAYERS_PLURAL.test(text) || askedWhoWasThere)) {
    return { action: "training_players", ...base };
  }

  // „Podaj listę zawodników (U15)”
  if (PLAYERS_PLURAL.test(text) && (SHOW.test(text) || /\bwszys\w*/.test(text)) && !TRAINING.test(text)) {
    return { action: "list_players", ...base };
  }

  // „Wyświetl treningi (w tym tygodniu)”. Pytania o temat treningu idą do AI.
  if (/\btreningi\b|\btreningow\b|\btreningach\b|\bzajecia\b|\bplan zajec\b/.test(text) && SHOW.test(text)) {
    return { action: "list_trainings", ...base };
  }
  return null;
}

// ───────── Podpowiedzi dla użytkownika ─────────

export type CommandAudience = "coach" | "coordinator" | "club_admin" | "master_admin";

export interface AssistantCommandHint {
  id: AssistantCommandAction;
  label: string;
  /** Tekst wysyłany albo wstawiany do pola wiadomości. */
  prompt: string;
  /**
   * true: wstawia tekst do pola z dzisiejszą datą na końcu (użytkownik może ją zmienić),
   * false: wysyła od razu. Datę dopisuje widżet w chwili kliknięcia, nie podczas renderowania.
   */
  needsEdit: boolean;
  description: string;
  examples: string[];
}

const SCOPE: Record<CommandAudience, string> = {
  coach: "drużyn, do których jesteś przypisany",
  coordinator: "wszystkich drużyn klubu",
  club_admin: "wszystkich drużyn Twojego klubu",
  master_admin: "drużyn klubu przypisanego do Twojego profilu",
};

/** Dzisiejsza data w zapisie „30.11.2026” (wywoływać w obsłudze zdarzenia, nie w renderze). */
export function todayAsPolishDate() {
  const [year, month, day] = todayInPoland().split("-").map(Number);
  return `${day}.${String(month).padStart(2, "0")}.${year}`;
}

export function getCommandHints(audience: CommandAudience): AssistantCommandHint[] {
  const scope = SCOPE[audience];
  return [
    {
      id: "list_trainings",
      label: "Wyświetl treningi",
      prompt: "Wyświetl treningi",
      needsEdit: false,
      description: `Treningi ${scope}: ostatni tydzień i najbliższe 2 tygodnie.`,
      examples: ["Wyświetl treningi w tym tygodniu", "Wyświetl treningi U15 w zeszłym miesiącu"],
    },
    {
      id: "training_players",
      label: "Zawodnicy z treningu",
      prompt: "Podaj listę zawodników z treningu",
      needsEdit: true,
      description: "Obecności, nieobecności i oceny na treningu z wybranego dnia. Bez daty pokażę ostatni trening.",
      examples: ["Kto był na treningu wczoraj?", "Podaj listę zawodników z treningu 5 listopada"],
    },
    {
      id: "list_players",
      label: "Lista zawodników",
      prompt: "Podaj listę zawodników",
      needsEdit: false,
      description: `Aktywni zawodnicy ${scope}, pogrupowani według drużyn.`,
      examples: ["Podaj listę zawodników U15", "Pokaż skład drużyny Orły"],
    },
    {
      id: "survey_results",
      label: "Wyniki ankiet",
      prompt: "Pokaż wyniki ankiet",
      needsEdit: false,
      description: "Zmęczenie i zadowolenie po treningach (ostatnie 14 dni), z odpowiedziami zawodników.",
      examples: ["Pokaż wyniki ankiet z wczoraj", "Pokaż wyniki ankiet U15 w tym miesiącu"],
    },
  ];
}

export const COMMAND_SCOPE_LABEL: Record<CommandAudience, string> = {
  coach: "Widzisz dane tylko swoich drużyn i treningów",
  coordinator: "Widzisz dane całego klubu (analityk)",
  club_admin: "Widzisz wszystkie dane swojego klubu",
  master_admin: "Widzisz dane klubu przypisanego do profilu",
};
