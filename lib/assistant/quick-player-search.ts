import {
  findMentionedPlayerNames,
  type PlayerName,
} from "@/lib/assistant/pseudonymize-core";

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/gi, "l")
    .toLocaleLowerCase("pl-PL");
}

function hasSearchIntent(message: string): boolean {
  const text = normalizeText(message);
  if (/\b(?:dodaj|utworz|stworz|zapisz|generuj|csv|plik)\w*\b/u.test(text)) {
    return false;
  }
  return /\b(?:pokaz\w*|znajdz\w*|zawodnik\w*|karta|ocen\w*|jak\s+radzi\s+sobie)\b/u.test(
    text
  );
}

function explicitPlayerName(message: string): string | null {
  const match = message.match(
    /\b(?:zawodnika?|gracza|piłkarza)\s+([\p{L}][\p{L}'’-]*)\s+([\p{L}][\p{L}'’-]*)\b/iu
  );
  const firstName = match?.[1];
  const lastName = match?.[2];
  if (!firstName || !lastName || /^(?:z|do|na|w|u)$/iu.test(firstName)) {
    return null;
  }
  return `${firstName} ${lastName}`;
}

export function resolveQuickPlayerSearchName(
  message: string,
  players: readonly PlayerName[]
): string | null {
  if (!hasSearchIntent(message)) return null;

  const matches = findMentionedPlayerNames(message, players);
  if (matches.length === 1) {
    return `${matches[0].firstName} ${matches[0].lastName}`;
  }
  if (matches.length > 1) return null;

  return explicitPlayerName(message);
}

export async function runQuickPlayerSearch<
  TQuick extends { reply: string; players?: unknown[] },
  TModel,
>(
  message: string,
  players: readonly PlayerName[],
  searchPlayer: (playerName: string) => Promise<TQuick>,
  requestModel: () => Promise<TModel>
): Promise<{ kind: "quick"; result: TQuick } | { kind: "model"; result: TModel }> {
  const playerName = resolveQuickPlayerSearchName(message, players);
  if (!playerName) return { kind: "model", result: await requestModel() };

  const result = await searchPlayer(playerName);
  if (Array.isArray(result.players) && result.players.length > 1) {
    return { kind: "model", result: await requestModel() };
  }
  return { kind: "quick", result };
}
