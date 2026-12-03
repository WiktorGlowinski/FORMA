// Moderacja treści Asystenta FORMA: wulgaryzmy i wiadomości bez sensu.
// Używana po stronie przeglądarki (szybka odpowiedź) i serwera (właściwa ochrona).

/** Małe litery, bez polskich znaków i interpunkcji. */
export function normalizeAssistantText(value: string) {
  return value
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Zamiana popularnych podmian znaków (k*rwa, ch@j, 5hit) przed sprawdzeniem.
function deobfuscate(value: string) {
  return value
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[3€]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/0/g, "o")
    .replace(/[5$]/g, "s")
    .replace(/(\p{L})[*._\-]+(?=\p{L})/gu, "$1");
}

// Rdzenie wulgaryzmów i obelg (PL + EN). Dopasowanie od początku słowa,
// żeby nie łapać niewinnych wyrazów zawierających podobne litery.
const PROFANITY_PATTERNS: RegExp[] = [
  /\b(s|po|za|wy|od|prze|roz|u|na)?kurw\w*/,
  /\b(s|za|wy|od|prze|roz|po|na)?pierd[oa]l\w*/,
  /\b(za|wy|od|prze|roz|po|na|u|z)?jeb\w*/,
  /\b(za|po|wy)?jebn\w*/,
  /\bchuj\w*/,
  /\bhuj\w*/,
  /\bpizd\w*/,
  /\bskurw\w*/,
  /\bcip(a|y|e|ie|o|sko)\b/,
  /\bdziwk\w*/,
  /\bszmat(a|o|y|e|ie)\b/,
  /\bsuk(a|o|i|ami)\b/,
  /\bfiut\w*/,
  /\bkutas\w*/,
  /\bgown\w*/,
  /\bdup(a|y|e|ie|ek|ku|sko)\b/,
  /\b(z|po)?debil\w*/,
  /\bkretyn\w*/,
  /\bidiot\w*/,
  /\bspadaj\b/,
  /\bspierd\w*/,
  /\bwypierd\w*/,
  /\bfuck\w*/,
  /\bshit\w*/,
  /\bbitch\w*/,
  /\bcunt\w*/,
  /\basshole\w*/,
  /\bmotherfuck\w*/,
];

// Wulgaryzmy z literą zastąpioną symbolem, np. „k*rwa”, „ch#j”, „f**k”.
const MASKED_PROFANITY: RegExp[] = [
  /k[*#@]+rw/,
  /ch[*#@]+j/,
  /\bh[*#@]+j/,
  /p[*#@]+zd/,
  /\b(za|wy|od|s|z|u)?j[*#@]+b/,
  /p[*#@]+erd/,
  /pi[*#@]+rd/,
  /f[*#@]+c?k/,
  /sh[*#@]+t/,
];

export function containsProfanity(value: string) {
  const raw = value.toLowerCase();
  if (MASKED_PROFANITY.some((pattern) => pattern.test(raw))) return true;
  const variants = [
    normalizeAssistantText(value),
    normalizeAssistantText(deobfuscate(value)),
  ];
  return variants.some((text) => PROFANITY_PATTERNS.some((pattern) => pattern.test(text)));
}

// Wiadomości bez sensu: same znaki, powtórzenia, „klawiszowe” ciągi.
const KEYBOARD_MASH = /(qwert|asdf|zxcv|hjkl|uiop|sdfg|dfgh|fghj|jkl)/;

export function isGibberish(value: string) {
  const text = normalizeAssistantText(value);
  if (!text) return true;
  const letters = text.replace(/[^a-z]/g, "");
  if (letters.length < 2 && !/\d/.test(text)) return true;
  if (/(.)\1{4,}/.test(letters)) return true; // aaaaa, !!!!!
  if (letters.length >= 5 && KEYBOARD_MASH.test(letters) && !/\s/.test(text)) return true;
  const words = text.split(" ");
  // Długie „słowa” bez samogłosek, np. „xdkfjgh”.
  // (Tylko litery: numery telefonów i roczniki są w porządku.)
  if (words.some((word) => /^[a-z]{7,}$/.test(word) && !/[aeiouy]/.test(word))) return true;
  return false;
}

export const PROFANITY_REPLY =
  "Rozmawiajmy kulturalnie, proszę. Nie odpowiadam na wiadomości z wulgaryzmami ani obraźliwymi słowami. Napisz pytanie jeszcze raz, a chętnie pomogę.";

export const GIBBERISH_REPLY =
  "Nie do końca rozumiem tę wiadomość. Napisz pytanie pełnym zdaniem albo wybierz jedną z sugestii pod rozmową.";

/** Ostatnia linia obrony: odpowiedź modelu z wulgaryzmem nie trafia do użytkownika. */
export function sanitizeAssistantReply(reply: string) {
  return containsProfanity(reply)
    ? "Przepraszam, nie mogę przygotować tej odpowiedzi. Zadaj proszę pytanie dotyczące klubu, treningów albo zawodników."
    : reply;
}
