export const ASSISTANT_ROLES = [
  "coach",
  "coordinator",
  "club_admin",
  "master_admin",
] as const;

export type AssistantRole = (typeof ASSISTANT_ROLES)[number];

export interface AppMapEntry {
  href: string;
  label: string;
  /** true: pozycja pokazywana bezpośrednio w menu górnym panelu roli. */
  nav?: boolean;
}

const ADMIN_PANEL_ENTRIES: readonly AppMapEntry[] = [
  { href: "/admin", label: "Przegląd", nav: true },
  { href: "/admin/druzyny", label: "Drużyny", nav: true },
  { href: "/admin/sztab", label: "Sztab", nav: true },
  { href: "/admin/zawodnicy", label: "Gracze", nav: true },
  { href: "/admin/sezony", label: "Sezony", nav: true },
  { href: "/admin/boiska", label: "Boiska", nav: true },
  { href: "/admin/szkolenie", label: "Szkolenie", nav: true },
];

export const APP_MAP: Record<AssistantRole, readonly AppMapEntry[]> = {
  coach: [
    { href: "/trener", label: "Jednostki", nav: true },
    { href: "/trener/konspekty", label: "Konspekty", nav: true },
    { href: "/trener/zawodnicy", label: "Kadra", nav: true },
    { href: "/trener/analiza", label: "Analiza", nav: true },
  ],
  coordinator: [
    { href: "/koordynator", label: "Przegląd klubu", nav: true },
    { href: "/koordynator/biblioteka", label: "Biblioteka", nav: true },
  ],
  club_admin: ADMIN_PANEL_ENTRIES,
  master_admin: [
    { href: "/master-admin", label: "Panel", nav: true },
    { href: "/master-admin?view=clubs", label: "Statystyki klubów", nav: false },
    { href: "/master-admin?view=notifications", label: "Statystyki powiadomień", nav: false },
    { href: "/master-admin?view=ai", label: "Statystyki AI", nav: false },
    { href: "/master-admin?view=errors", label: "Błędy serwera i zgłoszenia", nav: false },
    { href: "/master-admin?view=data", label: "Statystyki danych", nav: false },
    { href: "/master-admin?view=audit", label: "Dziennik audytu", nav: false },
    { href: "/master-admin?view=links", label: "Linki administracyjne", nav: false },
    { href: "/admin", label: "Panel administratora", nav: false },
    { href: "/admin/druzyny", label: "Drużyny", nav: false },
    { href: "/admin/sztab", label: "Sztab", nav: false },
    { href: "/admin/zawodnicy", label: "Gracze", nav: false },
    { href: "/admin/sezony", label: "Sezony", nav: false },
    { href: "/admin/boiska", label: "Boiska", nav: false },
    { href: "/admin/szkolenie", label: "Szkolenie", nav: false },
    { href: "/koordynator", label: "Przegląd klubu", nav: false },
  ],
};

export function getAppMapForRole(role: AssistantRole): readonly AppMapEntry[] {
  return APP_MAP[role];
}

export function getNavLinksForRole(role: AssistantRole): AppMapEntry[] {
  return APP_MAP[role].filter((entry) => entry.nav !== false);
}

export function findAllowedPageForRole(
  role: AssistantRole,
  href: string
): AppMapEntry | null {
  const trimmed = href.trim();
  if (!trimmed) return null;
  return APP_MAP[role].find((entry) => entry.href === trimmed) ?? null;
}
