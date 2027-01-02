// Baza wiedzy Asystenta FORMA: odpowiedzi, które nie wymagają modelu AI,
// oraz sugerowane pytania. Treść zależy od poziomu użytkownika: gość
// (niezalogowany), trener, koordynator, administrator klubu i master admin.

import {
  COMMAND_SCOPE_LABEL,
  getCommandHints,
  parseAssistantCommand,
  type CommandAudience,
} from "@/lib/assistant-commands";
import {
  GIBBERISH_REPLY,
  PROFANITY_REPLY,
  containsProfanity,
  isGibberish,
  normalizeAssistantText,
} from "@/lib/assistant-moderation";

export const ASSISTANT_AUDIENCES = [
  "guest",
  "coach",
  "coordinator",
  "club_admin",
  "master_admin",
] as const;

export type AssistantAudience = (typeof ASSISTANT_AUDIENCES)[number];

const STAFF: AssistantAudience[] = ["coach", "coordinator", "club_admin", "master_admin"];
const MANAGERS: AssistantAudience[] = ["coordinator", "club_admin", "master_admin"];
const ADMINS: AssistantAudience[] = ["club_admin", "master_admin"];
const EVERYONE: AssistantAudience[] = [...ASSISTANT_AUDIENCES];

export function toAssistantAudience(role: string | null | undefined): AssistantAudience {
  return role && (ASSISTANT_AUDIENCES as readonly string[]).includes(role)
    ? (role as AssistantAudience)
    : "guest";
}

export const ASSISTANT_PURPOSE_QUESTION = "Do czego służysz?";

const CONFIRMATION_NOTE = [
  "Szybkie komendy, które wykonam od razu: „Wyświetl treningi”, „Podaj listę zawodników”, „Kto był na treningu wczoraj?”, „Pokaż wyniki ankiet”. Listę z przyciskami otworzysz żarówką u góry okna.",
  "Zanim cokolwiek zapiszę w systemie, pokazuję podgląd, który musisz zatwierdzić.",
].join("\n");

type Answer = string | Partial<Record<AssistantAudience, string>>;

interface FaqEntry {
  id: string;
  /** Tekst sugestii pokazywanej w czacie (opcjonalnie inny dla roli). */
  question: string | Partial<Record<AssistantAudience, string>>;
  audiences: AssistantAudience[];
  patterns: RegExp[];
  answer: Answer;
}

/**
 * Polecenie, które wymaga danych klubu, więc idzie do modelu AI.
 * Pokazujemy je jako sugestię, ale nie odpowiadamy na nie lokalnie.
 */
interface AiSuggestion {
  question: string;
  audiences: AssistantAudience[];
}

const lines = (...parts: string[]) => parts.join("\n");

function commandsAnswer(audience: CommandAudience) {
  const hints = getCommandHints(audience);
  return lines(
    `${COMMAND_SCOPE_LABEL[audience]}. Te komendy wykonam od razu, bez AI:`,
    "",
    ...hints.map((hint, index) => `${index + 1}. ${hint.label}: ${hint.description}\n   Np. „${hint.examples[0]}”`),
    "",
    "Do każdej komendy możesz dopisać datę (np. „wczoraj”, „12.11”, „w tym tygodniu”, „ostatnie 30 dni”) i drużynę (np. „U15”).",
    "Listę z przyciskami „Wykonaj” otworzysz żarówką u góry okna."
  );
}

const ADD_PLAYERS_ADMIN = lines(
  "Masz trzy sposoby:",
  "• ręcznie w panelu administratora, w zakładce „Gracze”,",
  "• importem z pliku CSV (też w zakładce „Gracze”),",
  "• przeze mnie: napisz np. „Dodaj do U15 zawodników: Jan Kowalski 2011, Anna Nowak 2012”. Pokażę podgląd, a zapiszę dopiero po Twoim potwierdzeniu."
);

const FAQ: FaqEntry[] = [
  {
    id: "purpose",
    question: ASSISTANT_PURPOSE_QUESTION,
    audiences: EVERYONE,
    patterns: [
      /\bdo czego (ty )?(sluzysz|sluze|sluzy|jestes|mozesz sie przydac)\b/,
      /\bco (ty )?(potrafisz|umiesz|mozesz( zrobic)?|robisz)\b/,
      /\b(w czym|jak) (mi )?(mozesz|potrafisz) (mi )?pomoc\b/,
      /\b(kim|czym) (ty )?jestes\b/,
      /\bjakie masz (funkcje|mozliwosci)\b/,
    ],
    answer: {
      guest: lines(
        "Cześć! Jestem Asystent FORMA. Opowiadam o systemie FORMA, w którym trener po treningu szybko ocenia zawodników w skali minus, zero, plus, zawsze względem ich własnego poziomu, a nie rankingu drużyny.",
        "",
        "Jako gość możesz u mnie:",
        "• dowiedzieć się, do czego służy FORMA i dla kogo jest,",
        "• zapytać o skalę ocen, ankiety dla rodziców i ochronę danych,",
        "• sprawdzić, jak wdrożyć FORMĘ w swoim klubie.",
        "",
        "Masz konto trenera lub administratora? Zaloguj się. Wtedy pomogę Ci też z treningami, zawodnikami i drużynami Twojego klubu."
      ),
      coach: lines(
        "Jestem Asystent FORMA, Twój pomocnik w panelu trenera. Pracuję tylko na danych drużyn, które prowadzisz.",
        "",
        "Mogę:",
        "• wyszukać treningi po dacie, boisku lub rodzaju („Co było na treningu z 1 listopada?”),",
        "• pokazać kartę konkretnego zawodnika („Pokaż zawodnika Jan Kowalski”),",
        "• wypisać skład drużyny albo listę Twoich drużyn,",
        "• zaplanować nowy trening („Zaplanuj trening U15 w piątek o 17:00 na boisku głównym”),",
        "• podpowiedzieć, jak ocenić skład, oznaczyć nieobecność czy wysłać ankietę.",
        "",
        "Dodawanie zawodników i przygotowywanie list CSV robi administrator klubu.",
        CONFIRMATION_NOTE
      ),
      coordinator: lines(
        "Jestem Asystent FORMA, pomagam koordynatorowi ogarnąć cały klub, a nie tylko jedną drużynę.",
        "",
        "Mogę:",
        "• wyszukać treningi wszystkich drużyn klubu po dacie, boisku lub rodzaju,",
        "• pokazać kartę zawodnika i skład dowolnej drużyny,",
        "• zaplanować trening dla wybranej drużyny,",
        "• dodać zawodników do drużyny albo przygotować dla nich plik CSV.",
        "",
        "Przegląd klubu i oceny znajdziesz w panelu koordynatora.",
        CONFIRMATION_NOTE
      ),
      club_admin: lines(
        "Jestem Asystent FORMA, pomagam administratorowi klubu w codziennej pracy.",
        "",
        "Mogę:",
        "• wyszukać treningi, zawodników i składy wszystkich drużyn klubu,",
        "• dodać zawodników do drużyny na podstawie wklejonej listy,",
        "• przygotować plik CSV z zawodnikami do importu,",
        "• zaplanować trening dla wybranej drużyny.",
        "",
        "Drużynami, sztabem, boiskami i sezonami zarządzasz w panelu administratora. Mogę Ci podpowiedzieć, gdzie co jest.",
        CONFIRMATION_NOTE
      ),
      master_admin: lines(
        "Jestem Asystent FORMA. Jako master admin masz najszerszy dostęp w systemie.",
        "",
        "Mogę:",
        "• wyszukać treningi, zawodników i składy drużyn klubu przypisanego do Twojego profilu,",
        "• dodać zawodników, przygotować CSV i zaplanować trening (tak jak administrator klubu),",
        "• podpowiedzieć, gdzie w panelu master admina są kluby, dziennik audytu i zgłoszenia błędów.",
        "",
        "Zmiany w klubach wykonujesz ręcznie w panelu. Ja nie zmieniam niczego poza danymi klubu.",
        CONFIRMATION_NOTE
      ),
    },
  },

  {
    id: "commands",
    question: "Jakie komendy mogę wydać?",
    audiences: STAFF,
    patterns: [
      /\bjakie (mam |masz |sa )?(dostepne )?komend\w*/,
      /\b(lista|liste|spis) komend\w*/,
      /\bkomend\w*\b/,
      /\bco moge (ci )?(kazac|zlecic|wpisac|napisac|sprawdzic)\b/,
      /^(pomoc|help|instrukcja|jak zaczac|od czego zaczac)$/,
    ],
    answer: {
      coach: commandsAnswer("coach"),
      coordinator: commandsAnswer("coordinator"),
      club_admin: commandsAnswer("club_admin"),
      master_admin: commandsAnswer("master_admin"),
    },
  },

  // ───────── Gość ─────────
  {
    id: "scale",
    question: "Jak działa ocena minus, zero, plus?",
    audiences: EVERYONE,
    patterns: [
      /\b(skal\w*|ocen\w*) (minus|\-|plus)/,
      /\bminus zero plus\b/,
      /\bjak (dziala|wyglada) (ta )?(skala|ocena|ocenianie)\b/,
      /\bco (oznacza|znaczy) (minus|plus|zero)\b/,
    ],
    answer: lines(
      "Po treningu trener wybiera dla każdego zawodnika jedną z trzech ocen:",
      "• minus (−): słabiej niż zwykle, poniżej własnego poziomu,",
      "• zero (0): typowo, na swoim poziomie,",
      "• plus (+): powyżej siebie, lepiej niż zwykle.",
      "",
      "Ocena zawsze odnosi się do samego zawodnika, a nie do kolegów z drużyny. FORMA nie układa rankingów i nie wystawia not na tle rocznika. Klub widzi zmianę formy w czasie."
    ),
  },
  {
    id: "player-parent",
    question: "Co dostaje zawodnik i rodzic?",
    audiences: EVERYONE,
    patterns: [
      /\bco (dostaje|widzi|ma) (zawodnik|rodzic)/,
      /\b(dla|o) rodzic\w*\b/,
      /\bankiet\w* (dla )?(rodzic|zawodnik)/,
      /\bjak (dziala|wyglada) ankiet\w*/,
    ],
    answer: lines(
      "Zawodnik nie potrzebuje konta, żeby być ocenianym.",
      "",
      "Jeśli trener włączy ankietę, zawodnik albo rodzic dostaje link do dwóch pytań: zmęczenie i zadowolenie, w skali od 1 do 5. Link jest jednorazowy i dotyczy tylko tej jednej jednostki treningowej.",
      "",
      "Brak odpowiedzi na ankietę nie obniża oceny i nie zamienia się w zero."
    ),
  },
  {
    id: "account",
    question: "Czy zawodnik musi mieć konto?",
    audiences: ["guest"],
    patterns: [
      /\b(zawodnik|rodzic|dziecko)\w* (musi|powinien|potrzebuje) (miec |zalozyc )?kont/,
      /\bczy (trzeba|musze) (miec |zakladac |zalozyc )?kont/,
      /\bjak (zalozyc|utworzyc) kont/,
      /\brejestracj\w*/,
    ],
    answer: lines(
      "Nie. Zawodnicy i rodzice nie zakładają kont. Ankietę po treningu wypełniają przez jednorazowy link.",
      "",
      "Konta mają tylko osoby ze sztabu klubu (trenerzy, koordynatorzy, administratorzy). Zakłada je administrator klubu, a zaproszenie przychodzi mailem z adresu noreply@systemforma.pl."
    ),
  },
  {
    id: "onboarding",
    question: "Jak wdrożyć FORMĘ w moim klubie?",
    audiences: ["guest"],
    patterns: [
      /\b(wdroz\w*|wdrazac|wprowadzic|uruchomic|zaczac korzystac)\b/,
      /\bile (to )?kosztuje\b/,
      /\b(cen\w*|cennik\w*|oplat\w*|abonament\w*)\b/,
      /\b(kontakt\w*|napisac do was|adres e ?mail)\b/,
    ],
    answer: lines(
      "Najprościej napisać do zespołu FORMA: forma-kontakt@outlook.com. Dane kontaktowe są też w zakładce „Kontakt”.",
      "",
      "Po uruchomieniu klubu administrator zakłada drużyny, wprowadza skład (także z pliku CSV) i zaprasza trenerów. Każdy klub widzi wyłącznie własne dane.",
      "",
      "Szczegóły współpracy i ceny ustalisz bezpośrednio z zespołem."
    ),
  },
  {
    id: "privacy",
    question: "Jak chronione są dane zawodników?",
    audiences: ["guest"],
    patterns: [
      /\b(rodo|gdpr|prywatnosc\w*|ochron\w* danych|bezpieczen\w*)\b/,
      /\b(dane|danymi) (zawodnik|osobow|dzieci)/,
    ],
    answer: lines(
      "Każdy klub widzi tylko swoje dane, a konta sztabu są imienne. Trener ma dostęp wyłącznie do drużyn, do których go przypisano.",
      "",
      "Ankieta to jednorazowy link do jednej jednostki, a nie profil w serwisie.",
      "",
      "Zasady przetwarzania danych opisują „Polityka prywatności”, „Regulamin” i „Klauzula RODO”. Linki znajdziesz w stopce strony."
    ),
  },
  {
    id: "limits",
    question: "Czego FORMA nie robi?",
    audiences: ["guest"],
    patterns: [
      /\bczego (forma )?nie (robi|robisz)\b/,
      /\b(diagnoz\w*|lekarz\w*|medyczn\w*|leczeni\w*)\b/,
    ],
    answer: lines(
      "FORMA nie stawia diagnozy medycznej, nie dobiera leczenia i nie zastępuje rozmowy trenera z zawodnikiem.",
      "",
      "Seria minusów albo wysokie zmęczenie w ankiecie to sygnał, że warto sprawdzić, co się dzieje. Przyczynę ustala klub."
    ),
  },
  {
    id: "demo",
    question: "Gdzie mogę wypróbować FORMĘ?",
    audiences: ["guest"],
    patterns: [/\b(demo|wyprobowac|przetestowac|zobaczyc jak dziala|pokaz)\b/],
    answer:
      "Na stronie głównej możesz przejść działającą skalę ocen na wymyślonym składzie, a pełny przykład znajdziesz w wersji demo (przycisk „Wypróbuj demo”). Demo niczego nie zapisuje na serwerze.",
  },
  {
    id: "login",
    question: "Nie pamiętam hasła. Co zrobić?",
    audiences: ["guest"],
    patterns: [
      /\b(nie pamietam|zapomnial\w*|reset\w*|zmienic) (mojego )?hasl\w*/,
      /\bhasl\w*\b.*\b(nie dziala|zapomn|reset)/,
      /\bjak (sie )?zalogowac\b/,
      /\blogowani\w*\b/,
    ],
    answer:
      "Kliknij „Panel sztabu” i zaloguj się adresem e-mail z zaproszenia. Jeśli nie pamiętasz hasła, wybierz na ekranie logowania opcję resetu hasła. Link do ustawienia nowego hasła przyjdzie z adresu noreply@systemforma.pl.",
  },

  // ───────── Trener ─────────
  {
    id: "coach-evaluate",
    question: "Jak ocenić zawodników po treningu?",
    audiences: STAFF,
    patterns: [
      /\bjak (mam |moge )?(ocenic|oceniac|wystawic ocen)\w*/,
      /\bjak (zamknac|zakonczyc) trening\w*/,
    ],
    answer: lines(
      "Otwórz trening w panelu trenera (zakładka z jednostkami) i przejdź skład po kolei:",
      "1. Przy każdym zawodniku wybierz minus, zero, plus albo nieobecność.",
      "2. Oceny zapisują się na bieżąco.",
      "3. Gdy wszyscy są ocenieni, zamknij trening. Ankietę możesz wysłać, ale nie musisz.",
      "",
      "Pamiętaj: oceniasz zawodnika względem jego własnego poziomu, a nie na tle drużyny."
    ),
  },
  {
    id: "coach-absence",
    question: "Jak oznaczyć nieobecność lub kontuzję?",
    audiences: STAFF,
    patterns: [
      /\bjak (mam |moge )?(oznaczyc|zaznaczyc|zglosic|wpisac|dodac) (nieobecn|kontuzj|chorob)\w*/,
      /\b(powody|rodzaje) nieobecnosci\b/,
    ],
    answer: lines(
      "Przy ocenie zawodnika zamiast minusa, zera czy plusa wybierz nieobecność i jej powód:",
      "• nieusprawiedliwiona,",
      "• usprawiedliwiona,",
      "• choroba,",
      "• kontuzja (możesz dopisać jej rodzaj).",
      "",
      "Nieobecność nie zaniża średniej ocen i nie jest traktowana jak minus. Przy kolejnym treningu zobaczysz przypomnienie o zgłoszonej kontuzji."
    ),
  },
  {
    id: "coach-survey",
    question: "Jak wysłać ankietę po treningu?",
    audiences: STAFF,
    patterns: [/\b(wyslac|wysylac|udostepnic|wlaczyc|aktywowac) ankiet\w*/, /\bankiet\w* (po treningu|na miejscu)\b/],
    answer: lines(
      "W widoku treningu masz dwie opcje:",
      "• skopiować albo udostępnić linki do ankiety i wysłać je zawodnikom lub rodzicom,",
      "• uruchomić ankietę na miejscu, np. na telefonie po zajęciach.",
      "",
      "Ankieta ma dwa pytania (zmęczenie i zadowolenie, skala 1–5). Brak odpowiedzi nie wpływa na ocenę."
    ),
  },
  {
    id: "coach-analysis",
    question: "Gdzie zobaczę analizę drużyny?",
    audiences: STAFF,
    patterns: [
      /\bgdzie (jest|sa|znajde|zobacze|moge zobaczyc|sprawdze) (analiz|statystyk|raport|frekwencj|trend)\w*/,
      /\bjak (sprawdzic|zobaczyc) (analiz|statystyk|raport|frekwencj|trend)\w*/,
    ],
    answer: {
      coach:
        "W panelu trenera otwórz zakładkę „Analiza”. Znajdziesz tam frekwencję, rozkład ocen + / 0 / −, trend ocen na zrealizowanych treningach i powody nieobecności. Raport możesz zawęzić filtrami (okres, zespół).",
      coordinator:
        "W panelu koordynatora („Przegląd klubu”) widzisz treningi i kompletność ocen, regularność ocen według trenera oraz oceny z ostatnich treningów. Raport każdego zespołu możesz rozwinąć i przefiltrować.",
      club_admin:
        "Analizę zespołów znajdziesz w panelu koordynatora („Przegląd klubu”), do którego jako administrator też masz dostęp. Są tam frekwencja, rozkład ocen, trendy i kompletność ocen według trenera.",
      master_admin:
        "Analizę zespołów klubu znajdziesz w panelu koordynatora („Przegląd klubu”). Statystyki platformy, kluby i dziennik audytu są w panelu master admina.",
    },
  },

  // ───────── Koordynator ─────────
  {
    id: "coord-panel",
    question: "Co widzę w panelu koordynatora?",
    audiences: MANAGERS,
    patterns: [/\b(panel\w*|przeglad\w*) koordynator\w*/, /\bco (robi|widzi) koordynator\b/],
    answer: lines(
      "Panel koordynatora to przegląd całego klubu:",
      "• treningi i kompletność ocen w wybranym okresie,",
      "• regularność ocen według trenera,",
      "• oceny z ostatnich treningów i raporty zespołów,",
      "• karty zawodników z historią ocen i ankiet.",
      "",
      "Rolą koordynatora jest sprawdzanie, czy oceny w jego obszarze w ogóle powstają i czy coś nie wymaga reakcji."
    ),
  },
  {
    id: "coord-check-coaches",
    question: "Jak sprawdzić, czy trenerzy oceniają zawodników?",
    audiences: MANAGERS,
    patterns: [
      /\b(czy|jak sprawdzic czy) trener\w* ocenia\w*/,
      /\b(kompletnosc|regularnosc) ocen\w*/,
      /\b(jak|gdzie)\b.*\bbrak\w* ocen\w*/,
    ],
    answer:
      "W panelu koordynatora sprawdź sekcje „Treningi i kompletność ocen” oraz „Regularność ocen według trenera”. Od razu zobaczysz treningi bez kompletu ocen i trenerów, którzy zalegają z ocenianiem. Możesz filtrować według trenera, zespołu i okresu.",
  },
  {
    id: "coord-minus-series",
    question: "Co oznacza seria minusów u zawodnika?",
    audiences: MANAGERS,
    patterns: [/\bseri\w* minus\w*/, /\b(duzo|kilka|wiele) minus\w*/, /\bspadek formy\b/],
    answer:
      "Seria minusów oznacza, że zawodnik kilka razy z rzędu funkcjonował słabiej niż zwykle. To sygnał do rozmowy, a nie diagnoza. Warto sprawdzić frekwencję, wyniki ankiet (zmęczenie, zadowolenie) i porozmawiać z trenerem. Przyczynę ustala klub.",
  },

  // ───────── Administrator klubu ─────────
  {
    id: "admin-add-players",
    question: "Jak dodać zawodników do drużyny?",
    audiences: STAFF,
    patterns: [
      /\bjak (moge )?(dodac|wprowadzic|wpisac) (nowego |nowych )?zawodnik\w*/,
      /\bgdzie (dodac|dodaje) zawodnik\w*/,
    ],
    answer: {
      coach:
        "Zawodników do drużyny dodaje administrator klubu. Przekaż mu imię, nazwisko i rocznik nowej osoby. Po dodaniu pojawi się ona w składzie Twojej drużyny i na liście do oceny. Jeśli ktoś przyszedł tylko na jeden trening, w widoku treningu możesz dodać go jako zawodnika gościnnego.",
      coordinator:
        "Możesz zrobić to przeze mnie: napisz np. „Dodaj do U15 zawodników: Jan Kowalski 2011, Anna Nowak 2012”. Pokażę podgląd i zapiszę dopiero po Twoim potwierdzeniu. Pełna kartoteka zawodników (zakładka „Gracze”) jest w panelu administratora klubu.",
      club_admin: ADD_PLAYERS_ADMIN,
      master_admin: ADD_PLAYERS_ADMIN,
    },
  },
  {
    id: "admin-invite-coach",
    question: "Jak zaprosić trenera do klubu?",
    audiences: ADMINS,
    patterns: [
      /\bjak (moge )?(zaprosic|dodac|utworzyc kont\w* dla) (nowego )?(trener|szkoleniow|koordynator)\w*/,
      /\bjak (dodac|zaprosic) (kogos )?do sztabu\b/,
    ],
    answer:
      "W panelu administratora otwórz zakładkę „Sztab” i kliknij „Dodaj szkoleniowca”. Podaj dane i rolę. Zaproszenie z linkiem do ustawienia hasła przyjdzie na podany e-mail z adresu noreply@systemforma.pl. Potem przypisz trenera do drużyn w zakładce „Drużyny”.",
  },
  {
    id: "admin-csv",
    question: "Jak zaimportować zawodników z CSV?",
    audiences: ADMINS,
    patterns: [
      /\bjak (moge )?(zaimportowac|importowac|wgrac|wczytac)\b/,
      /\b(jak|gdzie)\b.*\bimport\w*/,
      /\bjak(i| ma) (wyglada(c)? )?(format|plik) csv\b/,
    ],
    answer: lines(
      "W zakładce „Gracze” wybierz import CSV i wskaż plik. Wymagane są imię, nazwisko i rocznik. Opcjonalnie numer, telefon, e-mail oraz dane rodzica.",
      "",
      "Nie masz pliku? Wklej mi listę zawodników i napisz „Przygotuj CSV”. Przygotuję plik do pobrania w poprawnym formacie."
    ),
  },
  {
    id: "admin-setup",
    question: "Jak skonfigurować boiska i sezony?",
    audiences: ADMINS,
    patterns: [
      /\bjak (moge )?(dodac|skonfigurowac|ustawic|zmienic) (nowe |nowy )?(boisk|sezon|hal)\w*/,
      /\bgdzie (sa |dodac |ustawic |ustawiam |dodaje )?(boisk|sezon)\w*/,
    ],
    answer:
      "W panelu administratora są osobne zakładki „Boiska” i „Sezony”. Dodaj boiska, na których trenujecie (są potem do wyboru przy planowaniu treningu), i ustaw daty bieżącego sezonu. Drużyny konfigurujesz w zakładce „Drużyny”.",
  },

  // ───────── Master admin ─────────
  {
    id: "master-new-club",
    question: "Jak dodać nowy klub?",
    audiences: ["master_admin"],
    patterns: [/\b(dodac|utworzyc|zalozyc) (nowy )?klub\w*/, /\bnowy klub\b/],
    answer:
      "W panelu master admina, w zakładce przeglądu, użyj formularza „Nowy klub”. Podaj dane pierwszego administratora: dostanie zaproszenie e-mailem i sam ustawi hasło. To on założy drużyny, sztab i skład.",
  },
  {
    id: "master-audit",
    question: "Gdzie znajdę dziennik audytu?",
    audiences: ["master_admin"],
    patterns: [/\b(audyt\w*|audit\w*|dziennik\w* zdarzen|histori\w* zmian)\b/],
    answer:
      "W panelu master admina przełącz się na zakładkę „Dziennik audytu”. Możesz filtrować wpisy po klubie, akcji i zasobie oraz porównać stan danych przed zmianą i po niej.",
  },
  {
    id: "master-bugs",
    question: "Gdzie są zgłoszenia błędów?",
    audiences: ["master_admin"],
    patterns: [/\bzgloszen\w* (bled\w*|problem\w*)\b/, /\bbug\w*\b/, /\bgdzie\b.*\bzgloszeni\w*/],
    answer:
      "Zgłoszenia błędów wysłane przyciskiem „Zgłoś błąd” trafiają do panelu master admina. Każde ma opis, adres strony i ewentualny zrzut ekranu. Możesz ustawić status: w toku, rozwiązane albo odrzucone.",
  },
  {
    id: "master-vs-admin",
    question: "Czym różni się master admin od admina klubu?",
    audiences: ["master_admin"],
    patterns: [/\b(roznic\w*|rozni sie)\b.*\badmin\w*/],
    answer:
      "Administrator klubu zarządza jednym klubem: drużynami, sztabem, zawodnikami, boiskami i sezonami. Master admin zarządza całą platformą: tworzy kluby, przegląda dziennik audytu wszystkich klubów i obsługuje zgłoszenia błędów. Ma też dostęp do paneli klubowych.",
  },
];

// Dane klubu (treningi, zawodnicy, ankiety) obsługują teraz komendy z lib/assistant-commands.ts,
// więc lista podpowiedzi wymagających AI jest pusta. Zostaje na przyszłe polecenia AI.
const AI_SUGGESTIONS: AiSuggestion[] = [];

/** Kolejność sugestii dla każdej roli (identyfikatory pytań z FAQ). */
const SUGGESTION_ORDER: Record<AssistantAudience, string[]> = {
  guest: ["purpose", "scale", "player-parent", "account", "onboarding", "privacy", "limits", "demo"],
  coach: ["purpose", "commands", "coach-evaluate", "coach-absence", "coach-survey", "coach-analysis", "admin-add-players", "scale"],
  coordinator: ["purpose", "commands", "coord-panel", "coord-check-coaches", "coord-minus-series", "coach-analysis", "admin-add-players"],
  club_admin: ["purpose", "commands", "admin-add-players", "admin-invite-coach", "admin-csv", "admin-setup", "coord-check-coaches"],
  master_admin: ["purpose", "commands", "master-new-club", "master-audit", "master-bugs", "master-vs-admin", "admin-invite-coach"],
};

/** Sugestie widoczne pod rozmową, dopasowane do roli. */
export interface AssistantSuggestion {
  text: string;
  /** true: wymaga modelu AI (i zgody na przesłanie treści). */
  requiresAi: boolean;
}

function questionFor(entry: FaqEntry, audience: AssistantAudience) {
  return typeof entry.question === "string"
    ? entry.question
    : entry.question[audience] ?? Object.values(entry.question)[0] ?? "";
}

export function getAssistantSuggestions(audience: AssistantAudience): AssistantSuggestion[] {
  const ordered = SUGGESTION_ORDER[audience]
    .map((id) => FAQ.find((entry) => entry.id === id && entry.audiences.includes(audience)))
    .filter((entry): entry is FaqEntry => Boolean(entry));
  return [
    ...ordered.map((entry) => ({ text: questionFor(entry, audience), requiresAi: false })),
    ...AI_SUGGESTIONS.filter((item) => item.audiences.includes(audience)).map((item) => ({
      text: item.question,
      requiresAi: true,
    })),
  ];
}

function answerFor(entry: FaqEntry, audience: AssistantAudience) {
  if (typeof entry.answer === "string") return entry.answer;
  return entry.answer[audience] ?? Object.values(entry.answer)[0] ?? "";
}

// Polecenia na danych klubu („Pokaż…”, „Zaplanuj…”, „Dodaj do U15…”) idą do serwera.
const DATA_COMMAND =
  /^(prosze )?(pokaz|wyszukaj|szukaj|znajdz|zaplanuj|dodaj|przygotuj|utworz|stworz|wypisz|wyswietl|wygeneruj|zrob|podaj|daj)\b/;

function findFaq(message: string, audience: AssistantAudience) {
  const text = normalizeAssistantText(message);
  if (!text || text.length > 160) return null;
  const allowed = FAQ.filter((entry) => entry.audiences.includes(audience));
  // Dokładne kliknięcie sugestii wygrywa z dopasowaniem wzorca.
  const exact = allowed.find((entry) => normalizeAssistantText(questionFor(entry, audience)) === text);
  if (exact) return exact;
  if (audience !== "guest" && (DATA_COMMAND.test(text) || parseAssistantCommand(message))) return null;
  return allowed.find((entry) => entry.patterns.some((pattern) => pattern.test(text))) ?? null;
}

export function isPurposeQuestion(message: string) {
  return findFaq(message, "guest")?.id === "purpose";
}

export function getPurposeAnswer(audience: AssistantAudience) {
  return answerFor(FAQ[0], audience);
}

const GREETING = /^(czesc|hej|hejka|witam|witaj|dzien dobry|dobry wieczor|siema|halo|elo)\b/;
const THANKS = /^(dzieki|dziekuje|dziekuje bardzo|dzieki wielkie|super dzieki|ok dzieki|thx|thanks)\b/;
const GOODBYE = /^(pa|do widzenia|do zobaczenia|na razie|narka)\b/;

function smallTalk(message: string, audience: AssistantAudience) {
  const text = normalizeAssistantText(message);
  if (text.split(" ").length > 4) return null;
  if (GREETING.test(text)) {
    return audience === "guest"
      ? "Dzień dobry! Jestem Asystent FORMA. Zapytaj mnie o system FORMA albo wybierz jedną z sugestii poniżej."
      : "Dzień dobry! W czym mogę dziś pomóc? Możesz wybrać jedną z sugestii albo napisać własne pytanie.";
  }
  if (THANKS.test(text)) return "Proszę bardzo! Jeśli będziesz czegoś potrzebować, jestem tutaj.";
  if (GOODBYE.test(text)) return "Do zobaczenia! Powodzenia na treningach.";
  return null;
}

export const GUEST_FALLBACK_ANSWER = lines(
  "Tego jeszcze nie wiem. Jako gościowi odpowiadam na pytania o system FORMA: skalę ocen, ankiety, konta, ochronę danych i wdrożenie w klubie. Wybierz jedną z sugestii pod rozmową.",
  "Po zalogowaniu pomogę Ci też z danymi Twojego klubu."
);

export type LocalReplyKind = "faq" | "small_talk" | "moderation" | "guest_fallback";

/**
 * Odpowiedź udzielana bez modelu AI. Zwraca null, gdy pytanie wymaga AI.
 * Kolejność: moderacja → bezsens → baza wiedzy → small talk → (gość: odpowiedź domyślna).
 */
export function getLocalReply(
  message: string,
  audience: AssistantAudience
): { kind: LocalReplyKind; reply: string } | null {
  if (containsProfanity(message)) return { kind: "moderation", reply: PROFANITY_REPLY };
  if (isGibberish(message)) return { kind: "moderation", reply: GIBBERISH_REPLY };
  const faq = findFaq(message, audience);
  if (faq) return { kind: "faq", reply: answerFor(faq, audience) };
  // Komendy (treningi, zawodnicy, ankiety) wykonuje serwer z kontrolą uprawnień.
  if (audience !== "guest" && parseAssistantCommand(message)) return null;
  const chat = smallTalk(message, audience);
  if (chat) return { kind: "small_talk", reply: chat };
  if (audience === "guest") return { kind: "guest_fallback", reply: GUEST_FALLBACK_ANSWER };
  return null;
}

export const ASSISTANT_SUBTITLES: Record<AssistantAudience, string> = {
  guest: "Zapytaj, czym jest FORMA",
  coach: "Twoje drużyny: treningi, zawodnicy, ankiety",
  coordinator: "Analityk: dane całego klubu",
  club_admin: "Admin: wszystkie dane Twojego klubu",
  master_admin: "Dane klubu i podpowiedzi do paneli",
};
