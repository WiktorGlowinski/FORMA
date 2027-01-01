export type EvaluationScore = "-" | "0" | "+";
export type AbsenceReason = "unexcused" | "excused" | "sick" | "injury";

export type Mark =
  | { type: "score"; score: EvaluationScore }
  | { type: "absence"; reason: AbsenceReason };

export interface DemoPlayer {
  id: string;
  firstName: string;
  lastName: string;
  jerseyNumber: number;
  role: string;
}

export const NAV = [
  { href: "#funkcje", label: "Funkcje" },
  { href: "#konspekty", label: "Konspekty" },
  { href: "#skala", label: "Skala" },
  { href: "#asystent", label: "Asystent" },
  { href: "#role", label: "Dla kogo" },
] as const;

export const PAGE_LINKS = [
  { href: "/jak-dziala", label: "Jak działa?" },
  { href: "/kontakt", label: "Kontakt" },
] as const;

export const FOOTER_LINKS = [
  { href: "/jak-dziala", label: "Jak działa?" },
  { href: "/kontakt", label: "Kontakt" },
  { href: "/polityka-prywatnosci", label: "Polityka prywatności" },
  { href: "/regulamin", label: "Regulamin" },
  { href: "/rodo", label: "RODO" },
] as const;

export const CONTACT_EMAIL = "forma-kontakt@outlook.com";

export const ABSENCE_REASONS: { id: AbsenceReason; label: string }[] = [
  { id: "unexcused", label: "Nieusprawiedliwiona" },
  { id: "excused", label: "Usprawiedliwiona" },
  { id: "sick", label: "Choroba" },
  { id: "injury", label: "Kontuzja" },
];

export const SCORE_OPTIONS: {
  score: EvaluationScore;
  title: string;
  hint: string;
}[] = [
  { score: "-", title: "Słabiej", hint: "poniżej swojego poziomu" },
  { score: "0", title: "Typowo", hint: "na swoim poziomie" },
  { score: "+", title: "Powyżej", hint: "lepiej niż zwykle" },
];

/** Wymyślony skład. Żadnych prawdziwych zawodników. */
export const DEMO_PLAYERS: DemoPlayer[] = [
  { id: "lena", firstName: "Lena", lastName: "Wójcik", jerseyNumber: 7, role: "Skrzydłowa" },
  { id: "marek", firstName: "Marek", lastName: "Zieliński", jerseyNumber: 4, role: "Obrońca" },
  { id: "oliwia", firstName: "Oliwia", lastName: "Nowak", jerseyNumber: 11, role: "Napastniczka" },
  { id: "jan", firstName: "Jan", lastName: "Kaczmarek", jerseyNumber: 9, role: "Napastnik" },
  { id: "hanna", firstName: "Hanna", lastName: "Lis", jerseyNumber: 2, role: "Obrończyni" },
];

/* ============================================================
   STRONA GŁÓWNA: teksty sekcji (components/landing/sections/)
   Ikony są wybierane w komponentach po polu `icon`.
   ============================================================ */

export interface SectionIntro {
  eyebrow: string;
  title: string;
  lead?: string;
}

export const HERO = {
  eyebrow: "Dla klubów piłkarskich i ich zawodników",
  title: "Prowadź formę składu. Zostaw każdemu jego własną skalę.",
  lead:
    "Forma jest narzędziem dla klubu, który po treningu chce wiedzieć, jak funkcjonował każdy zawodnik, oraz dla zawodnika, który ma być oceniony względem siebie, a nie względem kolegi z drużyny. Trener planuje zajęcia w konspekcie, po treningu zamyka ocenę w kilka minut, a klub dostaje historię każdego zawodnika.",
  primaryCta: "Wypróbuj szybką ocenę",
  secondaryCta: "Jak czytać skalę",
  chips: [
    { label: "Konspekty", target: "konspekty" },
    { label: "Szybka ocena", target: "skala" },
    { label: "Ankiety po treningu", target: "ankieta" },
    { label: "Asystent AI", target: "asystent" },
    { label: "Aplikacja na telefon", target: "telefon" },
  ],
  cards: [
    {
      title: "Dla klubu",
      text: "Akademia, szkółka i zespół seniorski prowadzą tu jeden zapis formy. Trener pracuje na boisku, koordynator widzi, czy oceny powstają, a skład zostaje w Waszym klubie.",
    },
    {
      title: "Dla zawodnika",
      text: "Plus oznacza, że zagrałeś powyżej siebie. Nie oznacza, że jesteś najlepszy w drużynie. Ankieta po treningu to cztery krótkie pytania: zmęczenie, samopoczucie, radość i poczucie przynależności. Jest bez konta, a brak odpowiedzi nie staje się minusem.",
    },
  ],
  boardLabel: "Względem siebie",
  boardNote:
    "Dwóch zawodników może dostać plus na tym samym treningu, choć ich poziom sportowy jest różny. Obaj zagrali powyżej siebie. Forma nie układa składu od najlepszego do najsłabszego.",
} as const;

export type FeatureIcon =
  | "notebook-pen"
  | "clipboard-check"
  | "smile-plus"
  | "chart-line"
  | "sparkles"
  | "smartphone";

export const FEATURES: { intro: SectionIntro; items: { icon: FeatureIcon; title: string; text: string }[] } = {
  intro: { eyebrow: "Funkcje", title: "Wszystko, czego trener potrzebuje wokół jednego treningu." },
  items: [
    {
      icon: "notebook-pen",
      title: "Konspekty",
      text: "Plan zajęć w trzech częściach, ćwiczenia z biblioteki klubu, schematy i PDF w układzie PZPN.",
    },
    {
      icon: "clipboard-check",
      title: "Szybka ocena",
      text: "Jedno nazwisko na ekranie: minus, zero, plus albo nieobecność z powodem. Cały skład w kilka minut.",
    },
    {
      icon: "smile-plus",
      title: "Ankiety",
      text: "Po treningu zawodnik albo rodzic odpowiada na cztery krótkie pytania. Bez konta i bez logowania.",
    },
    {
      icon: "chart-line",
      title: "Historia zawodnika",
      text: "Rozkład ocen, frekwencja i ankiety przy każdym zawodniku, w czasie, a nie w rankingu.",
    },
    {
      icon: "sparkles",
      title: "Asystent",
      text: "Podpowiada, gdzie co jest, wyszukuje treningi i zawodników, pomaga wprowadzić dane.",
    },
    {
      icon: "smartphone",
      title: "Na telefonie",
      text: "Instalujesz Formę na ekranie głównym i dostajesz przypomnienia o ocenie i konspekcie.",
    },
  ],
};

export const STEPS: { intro: SectionIntro; items: { index: string; title: string; text: string }[] } = {
  intro: { eyebrow: "Przebieg", title: "Od gwizdka do historii zawodnika." },
  items: [
    {
      index: "01",
      title: "Zaplanuj",
      text: "Konspekt z celem, częściami treningu i ćwiczeniami. Z szablonu, z biblioteki albo zaimportowany z pliku.",
    },
    {
      index: "02",
      title: "Poprowadź",
      text: "Konspekt jest pod ręką na telefonie albo wydrukowany w PDF.",
    },
    {
      index: "03",
      title: "Oceń",
      text: "Jedno nazwisko na ekranie. Minus, zero, plus albo nieobecność z powodem. Pomyłka? Wróć, zanim zamkniesz trening.",
    },
    {
      index: "04",
      title: "Zapytaj",
      text: "Jednym przyciskiem wysyłasz ankietę. Zawodnik odpowiada z telefonu, bez konta.",
    },
    {
      index: "05",
      title: "Wyciągnij wnioski",
      text: "Zaznaczasz, czy cel konspektu został osiągnięty, i zapisujesz wnioski. Historia zostaje przy zawodniku.",
    },
  ],
};

export type SessionPlanPointIcon = "library" | "copy" | "pen-tool" | "file-up" | "printer" | "target";

export const SESSION_PLANS = {
  intro: {
    eyebrow: "Konspekty",
    title: "Konspekt, który nie zabiera wieczoru.",
    lead: "Trener układa zajęcia w trzech częściach: wstępnej, głównej i końcowej. Każde ćwiczenie ma opis, wskazówki, czas i schemat. Konspekt zapisuje się sam w trakcie pisania.",
  } satisfies SectionIntro,
  points: [
    {
      icon: "library",
      text: "Biblioteka ćwiczeń klubu. Dodajesz ćwiczenie jednym przyciskiem, razem z opisem i schematem.",
    },
    { icon: "copy", text: "Szablony. Dobry konspekt zapisujesz raz i wczytujesz przy kolejnym treningu." },
    {
      icon: "pen-tool",
      text: "Edytor schematów. Układasz zawodników, stożki, bramki i drabinki na boisku i rysujesz podania, prowadzenie i bieg.",
    },
    {
      icon: "file-up",
      text: "Import. Wczytaj konspekt z Worda, PDF albo zdjęcia kartki. Forma układa go w swój format, a Ty poprawiasz szczegóły.",
    },
    {
      icon: "printer",
      text: "PDF w układzie PZPN albo w układzie Formy, z grafikami ćwiczeń: cel gry, zasady gry, działania i przybory.",
    },
    {
      icon: "target",
      text: "Po treningu jedno pytanie: czy cel został osiągnięty? Tak, częściowo albo nie, plus krótkie wnioski.",
    },
  ] satisfies { icon: SessionPlanPointIcon; text: string }[],
  footnote: "Profil PZPN włącza administrator klubu. Bez niego konspekt nie używa nazewnictwa PZPN.",
  mock: {
    label: "Przykładowy konspekt treningu U12",
    badge: "przykład",
    header: "U12 · Prowadzenie piłki i drybling · 90 min",
    goal: "Cel: prowadzenie piłki ze zmianą kierunku i tempa.",
    parts: [
      { title: "Wstępna", minutes: 30, block: "Rozgrzewka z piłką w kwadracie" },
      { title: "Główna", minutes: 45, block: "Drybling 1 na 1 do małych bramek" },
      { title: "Końcowa", minutes: 15, block: "Gra 4 na 4 i rozciąganie" },
    ],
    diagramLabel:
      "Schemat ćwiczenia na boisku: czterech zawodników, dwa stożki, falista linia oznacza prowadzenie piłki, prosta linia oznacza podanie.",
    legend: { dribble: "prowadzenie", pass: "podanie" },
    cta: "Zobacz, jak działa ocena",
  },
};

export const SURVEY = {
  intro: {
    eyebrow: "Ankieta",
    title: "Cztery pytania po treningu. Głos zawodnika obok oceny trenera.",
    lead: "Link jest jednorazowy i działa przez dobę. Brak odpowiedzi nie zamienia się w zero i nie obniża oceny.",
  } satisfies SectionIntro,
  questions: [
    { question: "Jak bardzo jesteś zmęczony?", emoji: ["🔋", "😅", "🥵"] },
    { question: "Jak się dziś czułeś?", emoji: ["😔", "😐", "😄"] },
    { question: "Czy trening sprawił Ci radość?", emoji: ["😕", "🙂", "🤩"] },
    { question: "Czy czułeś się częścią drużyny?", emoji: ["🙁", "🤝", "⚽"] },
  ],
  note: "Młodsze dzieci dostają prostszą wersję z obrazkami, starsi zawodnicy skalę od 1 do 5. Wersję dobiera wiek zawodnika, a administrator klubu może ją zmienić dla drużyny.",
};

export const ASSISTANT = {
  intro: {
    eyebrow: "Asystent",
    title: "Zapytaj Formę, zamiast szukać w menu.",
    lead: "Asystent zna Formę od środka. Wie, w jakiej roli jesteś, i odpowiada na podstawie tego, co naprawdę masz w panelu.",
  } satisfies SectionIntro,
  mock: {
    label: "Przykładowa rozmowa z asystentem Formy",
    badge: "przykład",
    exchanges: [
      {
        question: "Gdzie dodam nowego trenera?",
        answer: "W zakładce „Sztab” wybierz „Dodaj szkoleniowca”. Trener dostanie zaproszenie e-mailem.",
        action: "Przejdź do: Sztab",
      },
      {
        question: "Pokaż treningi U14 z zeszłego tygodnia",
        answer: "Znalazłem 2 treningi:",
        list: ["wtorek 15.12, 17:30 · Boisko główne", "czwartek 17.12, 17:30 · Orlik"],
      },
      {
        question: "Kowalski Jan 2014 nr 7\nNowak Piotr 2014 nr 10\nLis Ola 2013 nr 3",
        answer: "Rozpoznałem 3 zawodników. Sprawdź i dodaj do drużyny.",
      },
    ],
  },
  points: [
    "Podpowiada, gdzie co jest w Twoim panelu, i od razu prowadzi na właściwy ekran.",
    "Wyszukuje treningi i zawodników po dacie, drużynie albo nazwisku.",
    "Zakłada trening albo zawodników dopiero po Twoim potwierdzeniu.",
    "Zamienia wklejoną listę z Excela w gotowy skład, bez przepisywania.",
  ],
  privacy: {
    title: "Twoje dane i AI",
    text: "Asystent AI korzysta z usługi Azure OpenAI firmy Microsoft. Dane są przechowywane w Unii Europejskiej, a samo generowanie odpowiedzi może odbywać się w centrach danych Microsoftu poza UE. Treści nie są używane do trenowania modeli. Imiona i nazwiska zawodników są przed wysłaniem zastępowane znacznikami. Listy zawodników wklejane w formacie importu są rozpoznawane w przeglądarce i nie trafiają do AI.",
  },
};

export const PHONE = {
  eyebrow: "Telefon",
  title: "Forma w kieszeni dresu.",
  text: "Zainstaluj Formę na ekranie głównym telefonu, bez sklepu z aplikacjami. Ocena i konspekt są zrobione pod jedną rękę, a przypomnienia przychodzą same: o niezamkniętej ocenie i o konspekcie, który czeka na dokończenie.",
  steps: [
    { title: "Android", text: "W menu przeglądarki wybierz „Zainstaluj aplikację”." },
    { title: "iPhone", text: "W Safari stuknij „Udostępnij” i wybierz „Dodaj do ekranu początkowego”." },
    { title: "Powiadomienia", text: "W panelu wybierz „Włącz powiadomienia”." },
  ],
  mock: {
    label: "Telefon z powiadomieniem Formy: drużyna U12, trening się skończył, oceń skład",
    app: "FORMA",
    time: "teraz",
    title: "U12",
    body: "Trening się skończył. Oceń skład.",
  },
};

export const ROLES = {
  intro: { eyebrow: "Dla kogo", title: "Cztery role w klubie, jeden zawodnik w środku." } satisfies SectionIntro,
  items: [
    {
      title: "Trener",
      text: "Planuje zajęcia w konspekcie, ocenia zespoły, do których jest przypisany, i wysyła ankiety. Konspekt może drukować, zapisywać jako szablon albo importować z pliku.",
    },
    {
      title: "Koordynator",
      text: "Prowadzi bibliotekę ćwiczeń i szablonów klubu, przegląda treningi, oceny i konspekty. Czyta, ale nie zmienia ocen ani konspektów trenera.",
    },
    {
      title: "Administrator klubu",
      text: "Zaprasza sztab, prowadzi drużyny i składy, wkleja listy zawodników z Excela i ustawia, czy klub pracuje według profilu PZPN. Dane innego klubu nie są stąd widoczne.",
    },
    {
      title: "Zawodnik lub rodzic",
      text: "Opcjonalny link po treningu: cztery krótkie pytania, bez konta. Brak odpowiedzi nie jest zerem.",
    },
  ],
};

export const DATA_SAFETY = {
  intro: { eyebrow: "Dane", title: "Dane zostają w klubie." } satisfies SectionIntro,
  items: [
    "Każdy klub widzi tylko swoje dane. Pilnuje tego sama baza, nie tylko ekran.",
    "Trener widzi swoje drużyny. Koordynator czyta, ale nie zmienia ocen trenera.",
    "Powiadomienia nie zawierają danych zawodników, a linki do ankiet nie trafiają do wyszukiwarek.",
  ],
  linksPrefix: "Szczegóły opisują",
};

export const FINAL_CTA = {
  title: "Zobacz Formę w działaniu.",
  text: "Przejdź szybką ocenę na wymyślonym składzie albo napisz do nas, żeby uruchomić klub.",
  primary: { label: "Wypróbuj szybką ocenę", href: "/demo" },
  secondary: { label: "Napisz do nas", href: "/kontakt" },
};

export function playerName(player: DemoPlayer) {
  return `${player.firstName} ${player.lastName}`;
}

export function markLabel(mark: Mark) {
  if (mark.type === "score") {
    if (mark.score === "-") return "Słabiej niż zwykle";
    if (mark.score === "0") return "Typowy poziom";
    return "Powyżej siebie";
  }
  const reason = ABSENCE_REASONS.find((item) => item.id === mark.reason);
  return `Nieobecny · ${reason?.label ?? "bez powodu"}`;
}