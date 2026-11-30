// Odpowiedzi Asystenta FORMA, które nie wymagają modelu AI.
// Treść zależy od poziomu użytkownika: gość (niezalogowany), trener,
// koordynator, administrator klubu i master admin.

export const ASSISTANT_AUDIENCES = [
  "guest",
  "coach",
  "coordinator",
  "club_admin",
  "master_admin",
] as const;

export type AssistantAudience = (typeof ASSISTANT_AUDIENCES)[number];

export function toAssistantAudience(role: string | null | undefined): AssistantAudience {
  return role && (ASSISTANT_AUDIENCES as readonly string[]).includes(role)
    ? (role as AssistantAudience)
    : "guest";
}

export const ASSISTANT_PURPOSE_QUESTION = "Do czego służysz?";

export const ASSISTANT_SUGGESTIONS: readonly string[] = [ASSISTANT_PURPOSE_QUESTION];

function normalize(value: string) {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PURPOSE_PATTERNS = [
  /\bdo czego (ty )?(sluzysz|sluze|sluzy|jestes|mozesz sie przydac)\b/,
  /\bco (ty )?(potrafisz|umiesz|mozesz( zrobic)?|robisz)\b/,
  /\bw czym (mi )?(mozesz|potrafisz) (mi )?pomoc\b/,
  /\bjak (mi )?(mozesz|potrafisz) (mi )?pomoc\b/,
  /\bkim (ty )?jestes\b/,
  /\bczym (ty )?jestes\b/,
  /\bjakie masz (funkcje|mozliwosci)\b/,
];

export function isPurposeQuestion(message: string) {
  const text = normalize(message);
  if (!text || text.length > 120) return false;
  return PURPOSE_PATTERNS.some((pattern) => pattern.test(text));
}

const CONFIRMATION_NOTE =
  "Zanim cokolwiek zapiszę w systemie, pokazuję podgląd, który musisz zatwierdzić.";

const PURPOSE_ANSWERS: Record<AssistantAudience, string> = {
  guest: [
    "Cześć! Jestem Asystent FORMA. Opowiadam o systemie FORMA, w którym trener po treningu szybko ocenia zawodników w skali minus, zero, plus, zawsze względem ich własnego poziomu, a nie rankingu drużyny.",
    "",
    "Jako gość możesz u mnie:",
    "• dowiedzieć się, do czego służy FORMA i dla kogo jest,",
    "• trafić do opisu działania (zakładka „Jak działa”) i do wersji demo,",
    "• znaleźć kontakt z zespołem, jeśli chcesz wdrożyć FORMĘ w swoim klubie.",
    "",
    "Masz konto trenera lub administratora? Zaloguj się. Wtedy pomogę Ci też z treningami, zawodnikami i drużynami Twojego klubu.",
  ].join("\n"),
  coach: [
    "Jestem Asystent FORMA, Twój pomocnik w panelu trenera. Pracuję tylko na danych drużyn, które prowadzisz.",
    "",
    "Mogę:",
    "• wyszukać treningi po dacie, boisku lub rodzaju („Co było na treningu z 1 listopada?”),",
    "• pokazać kartę konkretnego zawodnika („Pokaż zawodnika Jan Kowalski”),",
    "• wypisać skład drużyny albo listę Twoich drużyn,",
    "• zaplanować nowy trening („Zaplanuj trening U15 w piątek o 17:00 na boisku głównym”).",
    "",
    "Dodawanie zawodników i przygotowywanie list CSV robi administrator klubu.",
    CONFIRMATION_NOTE,
  ].join("\n"),
  coordinator: [
    "Jestem Asystent FORMA, pomagam koordynatorowi ogarnąć cały klub, a nie tylko jedną drużynę.",
    "",
    "Mogę:",
    "• wyszukać treningi wszystkich drużyn klubu po dacie, boisku lub rodzaju,",
    "• pokazać kartę zawodnika i skład dowolnej drużyny,",
    "• zaplanować trening dla wybranej drużyny,",
    "• dodać zawodników do drużyny albo przygotować dla nich plik CSV.",
    "",
    "Przegląd klubu i oceny znajdziesz w panelu koordynatora.",
    CONFIRMATION_NOTE,
  ].join("\n"),
  club_admin: [
    "Jestem Asystent FORMA, pomagam administratorowi klubu w codziennej pracy.",
    "",
    "Mogę:",
    "• wyszukać treningi, zawodników i składy wszystkich drużyn klubu,",
    "• dodać zawodników do drużyny na podstawie wklejonej listy,",
    "• przygotować plik CSV z zawodnikami do importu,",
    "• zaplanować trening dla wybranej drużyny.",
    "",
    "Drużynami, sztabem, boiskami i sezonami zarządzasz w panelu administratora. Mogę Ci podpowiedzieć, gdzie co jest.",
    CONFIRMATION_NOTE,
  ].join("\n"),
  master_admin: [
    "Jestem Asystent FORMA. Jako master admin masz najszerszy dostęp w systemie.",
    "",
    "Mogę:",
    "• wyszukać treningi, zawodników i składy drużyn klubu przypisanego do Twojego profilu,",
    "• dodać zawodników, przygotować CSV i zaplanować trening (tak jak administrator klubu).",
    "",
    "Zarządzanie klubami i dziennik zdarzeń (audit logs) masz w panelu master admina. Tam działasz ręcznie, ja niczego nie zmieniam poza danymi klubu.",
    CONFIRMATION_NOTE,
  ].join("\n"),
};

export function getPurposeAnswer(audience: AssistantAudience) {
  return PURPOSE_ANSWERS[audience];
}

export const GUEST_FALLBACK_ANSWER = [
  "Na razie jako gościowi odpowiadam na pytanie „Do czego służysz?”, więc kliknij tę podpowiedź pod rozmową.",
  "Więcej o systemie znajdziesz w zakładce „Jak działa” i w wersji demo, a po zalogowaniu pomogę Ci z danymi Twojego klubu.",
].join("\n");

export const ASSISTANT_SUBTITLES: Record<AssistantAudience, string> = {
  guest: "Zapytaj, czym jest FORMA",
  coach: "Treningi, zawodnicy i składy Twoich drużyn",
  coordinator: "Treningi i zawodnicy całego klubu",
  club_admin: "Treningi, zawodnicy, CSV i planowanie",
  master_admin: "Dane klubu i podpowiedzi do paneli",
};
