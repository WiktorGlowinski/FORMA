import { isPolishFirstName } from "@/lib/data/polish-first-names";
import { parseRosterText } from "@/lib/roster-parser";
import { SURROGATE_NAMES, type SurrogateName } from "@/lib/assistant/surrogate-names";

export interface PlayerName {
  firstName: string;
  lastName: string;
}

export interface AssistantTextMessage {
  role: "user" | "assistant";
  content: string;
}

interface ReplacementCandidate {
  source: string;
  playerIndex: number;
  standaloneSurname?: boolean;
}

const ACCENT_GROUPS: Record<string, string> = {
  a: "[aą]",
  ą: "[aą]",
  c: "[cć]",
  ć: "[cć]",
  e: "[eę]",
  ę: "[eę]",
  l: "[lł]",
  ł: "[lł]",
  n: "[nń]",
  ń: "[nń]",
  o: "[oó]",
  ó: "[oó]",
  s: "[sś]",
  ś: "[sś]",
  z: "[zźż]",
  ź: "[zźż]",
  ż: "[zźż]",
};

const POLISH_SURNAME_ENDINGS = [
  "a", "ą", "ę", "em", "ie", "iego", "im", "ich", "owi", "ego",
  "emu", "y", "ymi", "ych", "ami", "ach", "om", "owie", "ów",
];
const POLISH_FEMININE_SURNAME_ENDINGS = ["a", "ę", "ą", "ej", "iej"];
const SURROGATE_FIRST_NAME_ENDINGS = ["", "a", "owi", "em", "u", "ie", "ę", "ą"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ł/gi, "l")
    .toLocaleLowerCase("pl-PL");
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function accentInsensitivePattern(value: string): string {
  return Array.from(value)
    .map((character) => {
      const lower = character.toLocaleLowerCase("pl-PL");
      if (/\s/u.test(character)) return "\\s+";
      return ACCENT_GROUPS[lower] ?? escapeRegex(character);
    })
    .join("");
}

function boundaryPattern(value: string): string {
  return `(?<![\\p{L}\\p{N}_])${value}(?![\\p{L}\\p{N}_])`;
}

function surnameStem(lastName: string): string {
  if (/[aiy]$/iu.test(lastName)) return Array.from(lastName).slice(0, -1).join("");
  return lastName;
}

function surnamePattern(lastName: string): string {
  const stem = surnameStem(lastName);
  const endings = (
    /a$/iu.test(lastName)
      ? POLISH_FEMININE_SURNAME_ENDINGS
      : POLISH_SURNAME_ENDINGS
  )
    .map(accentInsensitivePattern)
    .join("|");
  return [
    accentInsensitivePattern(lastName),
    ...(Array.from(stem).length >= 4
      ? [`${accentInsensitivePattern(stem)}(?:${endings})`]
      : []),
  ].join("|");
}

function fullPlayerNamePatterns(player: PlayerName): string[] {
  const firstName = accentInsensitivePattern(player.firstName.trim());
  const lastName = surnamePattern(player.lastName.trim());
  return [
    boundaryPattern(`${firstName}\\s+(?:${lastName})`),
    boundaryPattern(`(?:${lastName})\\s+${firstName}`),
  ];
}

export function findMentionedPlayerNames(
  text: string,
  players: readonly PlayerName[]
): PlayerName[] {
  return players.filter((player) =>
    fullPlayerNamePatterns(player).some((pattern) =>
      new RegExp(pattern, "iu").test(text)
    )
  );
}

function containsNamePair(text: string, player: PlayerName): boolean {
  return [
    `${accentInsensitivePattern(player.firstName)}\\s+${accentInsensitivePattern(player.lastName)}`,
    `${accentInsensitivePattern(player.lastName)}\\s+${accentInsensitivePattern(player.firstName)}`,
  ].some((pattern) => new RegExp(boundaryPattern(pattern), "iu").test(text));
}

function surrogateFirstNamePattern(firstName: string): string {
  const base = accentInsensitivePattern(firstName);
  return `(?:${SURROGATE_FIRST_NAME_ENDINGS.map((ending) => `${base}${ending}`).join("|")})`;
}

function surrogateSurnamePattern(lastName: string): string {
  const characters = Array.from(lastName);
  const prefixLength = Math.max(4, characters.length - 2);
  return `${accentInsensitivePattern(characters.slice(0, prefixLength).join(""))}[\\p{L}'’-]*`;
}

function surrogateNamePatterns(surrogate: SurrogateName): string[] {
  const firstName = surrogateFirstNamePattern(surrogate.firstName);
  const lastName = surrogateSurnamePattern(surrogate.lastName);
  return [
    boundaryPattern(`${firstName}\\s+${lastName}`),
    boundaryPattern(`${lastName}\\s+${firstName}`),
  ];
}

function findSurrogatePlayer(
  firstName: string,
  lastName: string,
  originalBySurrogate: ReadonlyMap<
    string,
    { surrogate: SurrogateName; original: PlayerName }
  >
): PlayerName | undefined {
  const combined = `${firstName} ${lastName}`.trim();
  for (const { surrogate, original } of originalBySurrogate.values()) {
    if (surrogateNamePatterns(surrogate).some((pattern) =>
      new RegExp(pattern, "iu").test(combined)
    )) {
      return original;
    }

    const firstPattern = new RegExp(`^${surrogateFirstNamePattern(surrogate.firstName)}$`, "iu");
    const lastPattern = new RegExp(`^${surrogateSurnamePattern(surrogate.lastName)}$`, "iu");
    if (
      (firstPattern.test(firstName) && lastPattern.test(lastName)) ||
      (firstPattern.test(lastName) && lastPattern.test(firstName))
    ) {
      return original;
    }
  }
  return undefined;
}

function surroundingWord(text: string, start: number, end: number): {
  previous: string | null;
  next: string | null;
} {
  const previous = text
    .slice(0, start)
    .match(/([\p{L}][\p{L}'’-]*)[\s.,;:!?()[\]{}"“”'’]*$/u)?.[1] ?? null;
  const next = text
    .slice(end)
    .match(/^[\s.,;:!?()[\]{}"“”'’]*([\p{L}][\p{L}'’-]*)/u)?.[1] ?? null;
  return { previous, next };
}

function restoreValue(
  value: unknown,
  restoreText: (text: string) => string,
  originalBySurrogate: ReadonlyMap<
    string,
    { surrogate: SurrogateName; original: PlayerName }
  >
): unknown {
  if (typeof value === "string") return restoreText(value);
  if (Array.isArray(value)) {
    return value.map((item) => restoreValue(item, restoreText, originalBySurrogate));
  }
  if (isRecord(value)) {
    const firstName = typeof value.firstName === "string" ? value.firstName : "";
    const lastName = typeof value.lastName === "string" ? value.lastName : "";
    const matchedName = findSurrogatePlayer(firstName, lastName, originalBySurrogate);
    const restored: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (matchedName && key === "firstName") {
        restored[key] = matchedName.firstName;
      } else if (matchedName && key === "lastName") {
        restored[key] = matchedName.lastName;
      } else {
        restored[key] = restoreValue(item, restoreText, originalBySurrogate);
      }
    }
    if (matchedName && !("firstName" in restored)) restored.firstName = matchedName.firstName;
    if (matchedName && !("lastName" in restored)) restored.lastName = matchedName.lastName;
    return restored;
  }
  return value;
}

export function createPlayerPseudonymizer(
  players: readonly PlayerName[],
  avoidText = ""
) {
  const surrogateByPrivateToken = new Map<string, SurrogateName>();
  const originalBySurrogate = new Map<
    string,
    { surrogate: SurrogateName; original: PlayerName }
  >();
  const privateTokenByPlayer = new Map<number, string>();
  const surnameCounts = new Map<string, number>();
  const stemCounts = new Map<string, number>();
  const knownFirstNames = new Set(players.map((player) => normalizeName(player.firstName)));
  const databaseNamePairs = new Set(
    players.map((player) => normalizeName(`${player.firstName} ${player.lastName}`))
  );
  const usedSurrogatePairs = new Set<string>();

  function getPrivateToken(playerIndex: number, player: PlayerName): string {
    const existing = privateTokenByPlayer.get(playerIndex);
    if (existing) return existing;

    for (const surrogate of SURROGATE_NAMES) {
      const pairKey = normalizeName(`${surrogate.firstName} ${surrogate.lastName}`);
      if (
        usedSurrogatePairs.has(pairKey) ||
        databaseNamePairs.has(pairKey) ||
        containsNamePair(avoidText, surrogate)
      ) {
        continue;
      }

      const privateToken = `\uE000${playerIndex + 1}\uE001`;
      usedSurrogatePairs.add(pairKey);
      privateTokenByPlayer.set(playerIndex, privateToken);
      surrogateByPrivateToken.set(privateToken, surrogate);
      originalBySurrogate.set(pairKey, { surrogate, original: player });
      return privateToken;
    }

    throw new Error("Nie ma dostępnych imion zastępczych dla tej rozmowy.");
  }

  for (const player of players) {
    if (!player.lastName.trim()) continue;
    const surnameKey = normalizeName(player.lastName);
    surnameCounts.set(surnameKey, (surnameCounts.get(surnameKey) ?? 0) + 1);
    const stem = surnameStem(player.lastName);
    if (Array.from(stem).length >= 4) {
      const stemKey = normalizeName(stem);
      stemCounts.set(stemKey, (stemCounts.get(stemKey) ?? 0) + 1);
    }
  }

  const candidates: ReplacementCandidate[] = [];
  for (const [playerIndex, player] of players.entries()) {
    const firstName = player.firstName.trim();
    const lastName = player.lastName.trim();
    if (!firstName || !lastName) continue;

    for (const fullNamePattern of fullPlayerNamePatterns({ firstName, lastName })) {
      candidates.push({
        source: fullNamePattern,
        playerIndex,
      });
    }

    const surnameStemValue = surnameStem(lastName);
    const playerSurnamePattern = surnamePattern(lastName);
    const surnameKey = normalizeName(lastName);
    const stemKey = normalizeName(surnameStemValue);
    if (
      surnameCounts.get(surnameKey) === 1 &&
      (Array.from(surnameStemValue).length < 4 || stemCounts.get(stemKey) === 1)
    ) {
      candidates.push({
        source: boundaryPattern(`(?:${playerSurnamePattern})`),
        playerIndex,
        standaloneSurname: true,
      });
    }
  }
  candidates.sort((left, right) => right.source.length - left.source.length);

  function pseudonymize(text: string): string {
    let result = text;
    for (const candidate of candidates) {
      const matcher = new RegExp(candidate.source, "giu");
      result = result.replace(matcher, (match: string, offset: number, source: string) => {
        if (candidate.standaloneSurname) {
          const adjacent = surroundingWord(source, offset, offset + match.length);
          const hasAdjacentFirstName = [adjacent.previous, adjacent.next].some(
            (word) =>
              word !== null &&
              (isPolishFirstName(word) || knownFirstNames.has(normalizeName(word)))
          );
          if (hasAdjacentFirstName) return match;
        }
        const player = players[candidate.playerIndex];
        if (!player) return match;
        return getPrivateToken(candidate.playerIndex, player);
      });
    }
    for (const [privateToken, surrogate] of surrogateByPrivateToken) {
      result = result.replaceAll(
        privateToken,
        `${surrogate.firstName} ${surrogate.lastName}`
      );
    }
    return result;
  }

  function restoreText(text: string): string {
    let result = text;
    for (const { surrogate, original } of originalBySurrogate.values()) {
      for (const pattern of surrogateNamePatterns(surrogate)) {
        result = result.replace(
          new RegExp(pattern, "giu"),
          () => `${original.firstName} ${original.lastName}`
        );
      }
    }
    return result;
  }

  function restoreData(data: Record<string, unknown>): Record<string, unknown> {
    const restored = restoreValue(data, restoreText, originalBySurrogate);
    if (!isRecord(restored)) throw new Error("Nie udało się odtworzyć danych zawodników.");
    return restored;
  }

  return { pseudonymize, restoreText, restoreData };
}

export function shouldSkipMessagePseudonymization(message: string): boolean {
  if (/\b(?:csv|plik\p{L}*|(?:dodaj|zapisz)\p{L}*\s+zawodnik(?:a|ów|ow|i)?)\b/iu.test(message)) {
    return true;
  }

  const parsed = parseRosterText(message, {
    currentYear: new Date().getFullYear(),
    nameOrder: "auto",
  });
  return parsed.rows.some(
    (row) => (row.firstName.value || row.lastName.value) && row.birthYear.value
  );
}

export async function requestPlanWithPseudonymizedPlayers<
  T extends { reply: string; data: Record<string, unknown> },
>(
  message: string,
  history: readonly AssistantTextMessage[],
  players: readonly PlayerName[],
  request: (message: string, history: AssistantTextMessage[]) => Promise<T>
): Promise<Omit<T, "reply" | "data"> & { reply: string; data: Record<string, unknown> }> {
  const pseudonymizer = createPlayerPseudonymizer(
    players,
    [message, ...history.map((item) => item.content)].join("\n")
  );
  const anonymizedPlan = await request(
    shouldSkipMessagePseudonymization(message) ? message : pseudonymizer.pseudonymize(message),
    history.map((item) => ({
      role: item.role,
      content: pseudonymizer.pseudonymize(item.content),
    }))
  );
  return {
    ...anonymizedPlan,
    reply: pseudonymizer.restoreText(anonymizedPlan.reply),
    data: pseudonymizer.restoreData(anonymizedPlan.data),
  };
}
