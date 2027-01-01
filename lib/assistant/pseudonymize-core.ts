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
  marker: string;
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
  if (/[iy]$/iu.test(lastName)) return Array.from(lastName).slice(0, -1).join("");
  return lastName;
}

function restoreValue(value: unknown, restoreText: (text: string) => string): unknown {
  if (typeof value === "string") return restoreText(value);
  if (Array.isArray(value)) return value.map((item) => restoreValue(item, restoreText));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, restoreValue(item, restoreText)])
    );
  }
  return value;
}

export function createPlayerPseudonymizer(players: readonly PlayerName[]) {
  const markerByPrivateToken = new Map<string, string>();
  const originalNameByMarker = new Map<string, string>();
  const surnameCounts = new Map<string, number>();
  const stemCounts = new Map<string, number>();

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
  let markerIndex = 0;
  for (const player of players) {
    const firstName = player.firstName.trim();
    const lastName = player.lastName.trim();
    if (!firstName || !lastName) continue;

    markerIndex += 1;
    const marker = `[Zawodnik ${markerIndex}]`;
    const privateToken = `\uE000${markerIndex}\uE001`;
    markerByPrivateToken.set(privateToken, marker);
    originalNameByMarker.set(marker, `${firstName} ${lastName}`);

    candidates.push({
      source: boundaryPattern(
        `${accentInsensitivePattern(firstName)}\\s+${accentInsensitivePattern(lastName)}`
      ),
      marker: privateToken,
    });

    const surnameKey = normalizeName(lastName);
    if (surnameCounts.get(surnameKey) === 1) {
      candidates.push({
        source: boundaryPattern(accentInsensitivePattern(lastName)),
        marker: privateToken,
      });

      const stem = surnameStem(lastName);
      const stemKey = normalizeName(stem);
      if (Array.from(stem).length >= 4 && stemCounts.get(stemKey) === 1) {
        const endings = POLISH_SURNAME_ENDINGS.map(accentInsensitivePattern).join("|");
        candidates.push({
          source: boundaryPattern(
            `${accentInsensitivePattern(stem)}(?:${endings})`
          ),
          marker: privateToken,
        });
      }
    }
  }
  candidates.sort((left, right) => right.source.length - left.source.length);

  function pseudonymize(text: string): string {
    let result = text;
    for (const candidate of candidates) {
      result = result.replace(new RegExp(candidate.source, "giu"), candidate.marker);
    }
    for (const [privateToken, marker] of markerByPrivateToken) {
      result = result.replaceAll(privateToken, marker);
    }
    return result;
  }

  function restoreText(text: string): string {
    let result = text;
    for (const [marker, fullName] of originalNameByMarker) {
      result = result.replace(
        new RegExp(escapeRegex(marker), "giu"),
        () => fullName
      );
    }
    return result;
  }

  function restoreData(data: Record<string, unknown>): Record<string, unknown> {
    const restored: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(data)) {
      restored[key] = restoreValue(value, restoreText);
    }
    return restored;
  }

  return { pseudonymize, restoreText, restoreData };
}

export async function requestPlanWithPseudonymizedPlayers<
  T extends { reply: string; data: Record<string, unknown> },
>(
  message: string,
  history: readonly AssistantTextMessage[],
  players: readonly PlayerName[],
  request: (message: string, history: AssistantTextMessage[]) => Promise<T>
): Promise<Omit<T, "reply" | "data"> & { reply: string; data: Record<string, unknown> }> {
  const pseudonymizer = createPlayerPseudonymizer(players);
  const anonymizedPlan = await request(
    pseudonymizer.pseudonymize(message),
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
