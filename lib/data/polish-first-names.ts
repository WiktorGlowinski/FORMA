// Zbiór ok. 300 popularnych polskich imion męskich i żeńskich
// (znormalizowanych: małe litery, bez polskich znaków diakrytycznych).
export const POLISH_FIRST_NAMES: ReadonlySet<string> = new Set([
  // Męskie
  "adam", "adrian", "alan", "albert", "aleksander", "aleks", "alex", "alfred",
  "amadeusz", "andrzej", "antoni", "anton", "arek", "ariel", "arkadiusz", "arnold",
  "artur", "bartek", "bartlomiej", "bartosz", "beniamin", "bernard", "blazej",
  "bogdan", "bogumil", "boguslaw", "boleslaw", "borys", "brajan", "bronislaw",
  "bruno", "brunon", "cezary", "cyprian", "czeslaw", "damian", "daniel", "darek",
  "dariusz", "dawid", "denis", "dominik", "edward", "emil", "eryk", "eugeniusz",
  "fabian", "feliks", "filip", "florian", "franciszek", "fryderyk", "gabriel",
  "gracjan", "grzegorz", "gustaw", "henryk", "hubert", "ignacy", "igor", "irek",
  "ireneusz", "iwo", "iwon", "jacek", "jakub", "jan", "janek", "janusz", "jarek",
  "jaroslaw", "jedrzej", "jeremi", "jerzy", "joachim", "jozef", "julek", "julian",
  "juliusz", "kacper", "kajetan", "kamil", "karol", "kazimierz", "kevin", "kewin",
  "konrad", "kornel", "krystian", "krzysiek", "krzysztof", "ksawery", "kuba",
  "lech", "leon", "leonard", "leszek", "lucjan", "ludwik", "lukasz", "maciej",
  "maciek", "maks", "maksym", "maksymilian", "marcel", "marceli", "marcin",
  "marek", "marian", "mariusz", "mateusz", "maurycy", "michal", "mieczyslaw",
  "mieszko", "mikolaj", "milan", "milosz", "mirek", "miroslaw", "natan", "nataniel",
  "nikodem", "norbert", "olaf", "olek", "oliwier", "olivier", "oskar", "patryk",
  "pawel", "piotr", "piotrek", "przemek", "przemyslaw", "radek", "radoslaw",
  "rafal", "remigiusz", "robert", "roman", "romuald", "ryszard", "samuel",
  "sebastian", "sergiusz", "seweryn", "slawek", "slawomir", "stanislaw", "stefan",
  "sylwester", "szymon", "tadeusz", "tobiasz", "tomasz", "tomek", "tymoteusz",
  "tymon", "waclaw", "waldemar", "wiktor", "witold", "wladek", "wladyslaw",
  "wlodzimierz", "wojciech", "wojtek", "zbigniew", "zdzislaw", "zenon", "zygmunt",

  // Żeńskie
  "ada", "adela", "adrianna", "agata", "agnieszka", "aleksandra", "alicja",
  "amelia", "anastazja", "aneta", "angelika", "aniela", "anita", "anna", "ania",
  "antonina", "apollonia", "barbara", "basia", "beata", "berenika", "bianka",
  "blanka", "bogumila", "boguslawa", "bozena", "celina", "dagmara", "danuta",
  "daria", "dominika", "dorota", "edyta", "eliza", "elzbieta", "emilia", "eryka",
  "evelina", "ewelina", "ewa", "faustyna", "felicja", "gabriela", "gaja", "grazyna",
  "halina", "hanna", "hania", "helena", "idalia", "iga", "ilona", "inga", "irena",
  "iwona", "izabela", "izabella", "jadwiga", "jagoda", "janina", "joanna", "asia",
  "jola", "jolanta", "julia", "julita", "justyna", "kaja", "kalina", "kamila",
  "karina", "karolina", "kasia", "katarzyna", "kazimiera", "kinga", "klara",
  "klaudia", "kornelia", "krystyna", "laura", "lena", "lidia", "liliana", "lilianna",
  "lucja", "luiza", "magda", "magdalena", "maja", "malgorzata", "malwina", "marcela",
  "marcelina", "maria", "marianna", "mariola", "marlena", "marta", "martyna",
  "marzena", "matyld", "matylada", "matyldia", "matylda", "melania", "michalina",
  "milena", "miroslawa", "monika", "nadia", "natalia", "natasza", "nel", "nela",
  "nicola", "nikola", "nina", "ola", "olga", "oliwia", "otylia", "patrycja",
  "paula", "paulina", "pola", "renata", "roksana", "roza", "sabina", "sandra",
  "sara", "sonia", "stanislawa", "stefania", "sylwia", "tamara", "tatiana",
  "teresa", "urszula", "wanda", "weronika", "wieslawa", "wiktoria", "wiola",
  "wioletta", "zofia", "zosia", "zuzanna", "zuza", "zyta",
]);

export function isPolishFirstName(token: string): boolean {
  const normalized = token
    .trim()
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  return POLISH_FIRST_NAMES.has(normalized);
}
