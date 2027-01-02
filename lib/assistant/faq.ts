import {
  findAllowedPageForRole,
  type AssistantRole,
} from "@/lib/assistant/app-map";

export interface LocalFaqEntry {
  roles: readonly AssistantRole[];
  patterns: readonly string[];
  answer: string;
  href?: string;
}

export interface LocalFaqReply {
  answer: string;
  openPage?: { href: string; label: string };
}

function normalizeFaqText(value: string): string {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ALL_ROLES: readonly AssistantRole[] = [
  "coach",
  "coordinator",
  "club_admin",
  "master_admin",
];

const LOCAL_FAQ_ENTRIES: readonly LocalFaqEntry[] = [
  // ───────── Administrator klubu ─────────
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "gdzie dodam trenera",
      "jak dodac trenera",
      "jak zaprosic trenera",
      "gdzie zaprosic trenera",
      "dodac szkoleniowca",
      "zaprosic szkoleniowca",
      "nowego trenera",
      "dodac do sztabu",
      "dodac analityka",
      "zaprosic analityka",
    ],
    answer:
      "Wejdź w zakładkę „Sztab” (/admin/sztab), kliknij „Dodaj szkoleniowca”, wybierz rolę (Trener lub Analityk), wpisz dane i kliknij „Wyślij zaproszenie”. Na podany e-mail trafi link do ustawienia hasła i aktywacji konta.",
    href: "/admin/sztab",
  },
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "gdzie wlacze konspekty",
      "jak wlaczyc konspekty",
      "ustawienia szkolenia",
      "profil programu",
      "pzpn",
      "konspekty treningow",
    ],
    answer:
      "Wejdź w „Szkolenie” (/admin/szkolenie), przełącz „Konspekty treningów” na Włączone, wybierz profil programu („Standard” lub „Program Certyfikacji PZPN dla Szkółek Piłkarskich”) i kliknij „Zapisz ustawienia”.",
    href: "/admin/szkolenie",
  },
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "jak dodac zawodnika",
      "gdzie dodam zawodnika",
      "import csv",
      "zaimportowac zawodnikow",
      "importowac zawodnikow",
      "przeniesc zawodnika",
      "zmienic druzyne zawodnika",
    ],
    answer:
      "Wejdź w „Gracze” (/admin/zawodnicy). Możesz dodać zawodnika ręcznie przyciskiem „Dodaj gracza”, zaimportować listę przez „Importuj z CSV” albo przenieść zawodnika przyciskiem „Zmień drużynę”.",
    href: "/admin/zawodnicy",
  },
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "jak dodac druzyne",
      "gdzie dodam druzyne",
      "utworzyc druzyne",
      "przypisac trenera",
      "odpiac trenera",
    ],
    answer:
      "Wejdź w „Drużyny” (/admin/druzyny). Utworzysz tam zespół przyciskiem „Utwórz drużynę”, a po wybraniu drużyny przypiszesz szkoleniowca przyciskiem „Przypisz trenera”.",
    href: "/admin/druzyny",
  },
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "jak dodac boisko",
      "gdzie dodam boisko",
      "boiska i obiekty",
      "dezaktywowac boisko",
    ],
    answer:
      "Wejdź w „Boiska” (/admin/boiska), wpisz nazwę obiektu i kliknij „Dodaj boisko”. Dodane obiekty pojawią się trenerom przy planowaniu treningów.",
    href: "/admin/boiska",
  },
  {
    roles: ["club_admin", "master_admin"],
    patterns: [
      "nowy sezon",
      "jak dodac sezon",
      "zmienic herb",
      "gdzie herb",
      "logo klubu",
      "wgraj herb",
    ],
    answer:
      "Wejdź w „Sezony” (/admin/sezony). Otworzysz tam nowy cykl przyciskiem „Nowy sezon” oraz wgrasz lub zmienisz herb klubu przyciskiem „Wgraj herb z dysku” / „Zmień plik herbu”.",
    href: "/admin/sezony",
  },

  // ───────── Trener ─────────
  {
    roles: ["coach"],
    patterns: [
      "jak ocenic",
      "ocenic sklad",
      "ocenic zawodnikow",
      "gdzie ocenic trening",
      "zaplanowac trening",
      "utworzyc trening",
      "odwolac trening",
    ],
    answer:
      "Wejdź w „Jednostki” (/trener). Kliknij „Zaplanuj trening”, aby dodać zajęcia, albo „Oceń skład” na karcie treningu, aby wystawić oceny -, 0, + lub oznaczyć nieobecność.",
    href: "/trener",
  },
  {
    roles: ["coach"],
    patterns: [
      "nieobecnosc",
      "kontuzj",
      "chorob",
      "goscinny",
      "dodac goscia",
    ],
    answer:
      "W widoku oceny treningu wybierz „Nieobecność / Kontuzja (↓)” zamiast oceny, a następnie powód. Zawodnika spoza stałego składu dodasz przyciskiem „+ Gość”.",
    href: "/trener",
  },
  {
    roles: ["coach"],
    patterns: [
      "ankieta",
      "wyslac ankiete",
      "ankieta na miejscu",
      "rpe",
    ],
    answer:
      "W widoku oceny treningu w sekcji „Ankieta potreningowa RPE” kliknij „Wyślij” lub „Kopiuj” przy linku zawodnika/rodzica albo uruchom „Ankieta na miejscu”.",
    href: "/trener",
  },
  {
    roles: ["coach"],
    patterns: [
      "gdzie analiza",
      "analiza druzyny",
      "sygnalizator szatniowy",
      "samopoczucie zespolu",
    ],
    answer:
      "Statystyki drużyny znajdziesz w zakładce „Analiza” (/trener/analiza): „Sygnalizator szatniowy”, „Samopoczucie zespołu” oraz „Plan vs Realia”.",
    href: "/trener/analiza",
  },
  {
    roles: ["coach"],
    patterns: [
      "gdzie kadra",
      "lista zawodnikow w panelu",
      "karta zawodnika",
    ],
    answer:
      "Skład przypisanych drużyn i przejście do kart zawodników znajdziesz w zakładce „Kadra” (/trener/zawodnicy).",
    href: "/trener/zawodnicy",
  },
  {
    roles: ["coach"],
    patterns: [
      "jak dodac zawodnika",
      "nowego zawodnika do bazy",
      "plik csv",
    ],
    answer:
      "Stałych zawodników dodaje administrator klubu w swoim panelu. Jako trener możesz jednorazowo dodać zawodnika gościnnego przyciskiem „+ Gość” w widoku treningu.",
  },

  // ───────── Koordynator / Analityk ─────────
  {
    roles: ["coordinator"],
    patterns: [
      "koordynator a analityk",
      "roznica miedzy koordynatorem",
      "co to analityk",
      "przeglad klubu",
      "zgodnosc ocen",
      "filtrowac raport",
    ],
    answer:
      "Określenia „koordynator” i „analityk” są tożsame i używane zamiennie. W ekranie „Przegląd klubu” (/koordynator) możesz filtrować raport („Zastosuj filtry”) i sprawdzać sekcję „Zgodność ocen trenerów”.",
    href: "/koordynator",
  },
  {
    roles: ["coordinator"],
    patterns: [
      "zmienic ocene",
      "edytowac ocene",
      "usunac ocene",
    ],
    answer:
      "Koordynator/analityk może wyłącznie odczytywać oceny wystawione przez trenera prowadzącego — nie może ich zmieniać ani usuwać.",
  },

  // ───────── Master Admin ─────────
  {
    roles: ["master_admin"],
    patterns: [
      "nowy klub",
      "utworzyc klub",
      "dodac klub",
      "dziennik audytu",
      "audit logs",
      "zgloszenia bledow",
      "panel master",
    ],
    answer:
      "W ekranie „Panel” (/master-admin) znajdziesz zakładki „Przegląd i kluby” (sekcje „Nowy klub”, „Zgłoszenia błędów”, „Kluby”, „Ostatni audyt”) oraz „Audit Logs”. Pierwszy administrator nowego klubu dostaje zaproszenie e-mailem i sam ustawia hasło.",
    href: "/master-admin",
  },

  // ───────── Wspólne ─────────
  {
    roles: ALL_ROLES,
    patterns: [
      "skala ocen",
      "minus zero plus",
      "co oznacza minus",
      "co oznacza plus",
      "diagnoz",
      "czego forma nie robi",
    ],
    answer:
      "Ocena -, 0, + odnosi się zawsze do własnego poziomu zawodnika (nie jest rankingiem drużyny). FORMA nie stawia diagnoz medycznych i nie zastępuje lekarza ani fizjoterapeuty.",
  },
  {
    roles: ALL_ROLES,
    patterns: [
      "jakie komendy",
      "szybkie komendy",
      "bez ai",
      "bez gemini",
    ],
    answer:
      "Bez AI działają szybkie komendy pod ikoną żarówki: „Wyświetl treningi”, „Podaj listę zawodników”, „Podaj listę zawodników z treningu” oraz „Pokaż wyniki ankiet”.",
  },
];

export function findLocalFaqReply(
  message: string,
  role: AssistantRole
): LocalFaqReply | null {
  const normalized = normalizeFaqText(message);
  if (!normalized) return null;

  for (const entry of LOCAL_FAQ_ENTRIES) {
    if (!entry.roles.includes(role)) continue;
    const matched = entry.patterns.some((pattern) =>
      normalized.includes(normalizeFaqText(pattern))
    );
    if (!matched) continue;

    if (entry.href) {
      const allowed = findAllowedPageForRole(role, entry.href);
      if (allowed) {
        return {
          answer: entry.answer,
          openPage: { href: allowed.href, label: allowed.label },
        };
      }
    }
    return { answer: entry.answer };
  }

  return null;
}
