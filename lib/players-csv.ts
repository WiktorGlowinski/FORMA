export interface PlayerCsvRow {
  firstName: string;
  lastName: string;
  birthYear: string | number;
  jerseyNumber?: string | number | null;
  phone?: string | null;
  email?: string | null;
  parentName?: string | null;
  parentPhone?: string | null;
  parentEmail?: string | null;
}

export const PLAYER_CSV_HEADERS = [
  "imie",
  "nazwisko",
  "rocznik",
  "numer",
  "telefon_gracza",
  "email_gracza",
  "imie_rodzica",
  "telefon_rodzica",
  "email_rodzica",
] as const;

export const PLAYER_CSV_SAMPLE_ROWS: readonly PlayerCsvRow[] = [
  {
    firstName: "Jakub",
    lastName: "Błaszczykowski",
    birthYear: 2001,
    jerseyNumber: 16,
    phone: "501200300",
    email: "j.blaszczykowski@forma.pl",
  },
  {
    firstName: "Kacper",
    lastName: "Kowalski",
    birthYear: 2011,
    jerseyNumber: 10,
    phone: "600100200",
    email: "kacper.k@poczta.pl",
    parentName: "Piotr Kowalski",
    parentPhone: "509888777",
    parentEmail: "piotr.kowalski@rodzic.pl",
  },
];

function cleanCsvCell(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/[;\r\n]+/g, " ")
    .trim();
}

export function formatPlayersCsv(rows: readonly PlayerCsvRow[]): string {
  const csvRows = [
    PLAYER_CSV_HEADERS.join(";"),
    ...rows.map((player) =>
      [
        cleanCsvCell(player.firstName),
        cleanCsvCell(player.lastName),
        cleanCsvCell(player.birthYear),
        cleanCsvCell(player.jerseyNumber),
        cleanCsvCell(player.phone),
        cleanCsvCell(player.email),
        cleanCsvCell(player.parentName),
        cleanCsvCell(player.parentPhone),
        cleanCsvCell(player.parentEmail),
      ].join(";")
    ),
  ];
  return `\uFEFF${csvRows.join("\r\n")}`;
}

export function downloadPlayersCsv(rows: readonly PlayerCsvRow[], fileName: string): void {
  const csvContent = formatPlayersCsv(rows);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
