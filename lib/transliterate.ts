// Writes Gujarati, Hindi (Devanagari) and Tamil in plain English letters,
// the way names are usually spelled in English ("દિવાળી" → "divali",
// "नवरात्रि" → "navratri", "பொங்கல்" → "pongal"), so an event named in a
// mandir's own script can be matched with the same event named in English
// (lib/duplicates.ts). Rough, but the same each time: it's for comparing
// names, not for showing them.
//
// The three scripts are laid out alike in Unicode (each letter sits at the
// same place in its block), so one table serves all three.

const BLOCKS = [
  { start: 0x0900, script: "devanagari" },
  { start: 0x0a80, script: "gujarati" },
  { start: 0x0b80, script: "tamil" },
] as const;

type Script = (typeof BLOCKS)[number]["script"];

// Letters by their place in the block.
const VOWELS: Record<number, string> = {
  0x05: "a",
  0x06: "a",
  0x07: "i",
  0x08: "i",
  0x09: "u",
  0x0a: "u",
  0x0b: "ri",
  0x0c: "li",
  0x0d: "e",
  0x0e: "e",
  0x0f: "e",
  0x10: "ai",
  0x11: "o",
  0x12: "o",
  0x13: "o",
  0x14: "au",
};

const CONSONANTS: Record<number, string> = {
  0x15: "k",
  0x16: "kh",
  0x17: "g",
  0x18: "gh",
  0x19: "ng",
  0x1a: "ch",
  0x1b: "chh",
  0x1c: "j",
  0x1d: "jh",
  0x1e: "ny",
  0x1f: "t",
  0x20: "th",
  0x21: "d",
  0x22: "dh",
  0x23: "n",
  0x24: "t",
  0x25: "th",
  0x26: "d",
  0x27: "dh",
  0x28: "n",
  0x29: "n",
  0x2a: "p",
  0x2b: "ph",
  0x2c: "b",
  0x2d: "bh",
  0x2e: "m",
  0x2f: "y",
  0x30: "r",
  0x31: "r",
  0x32: "l",
  0x33: "l",
  0x34: "l",
  0x35: "v",
  0x36: "sh",
  0x37: "sh",
  0x38: "s",
  0x39: "h",
};

// Vowel signs written on a consonant.
const SIGNS: Record<number, string> = {
  0x3e: "a",
  0x3f: "i",
  0x40: "i",
  0x41: "u",
  0x42: "u",
  0x43: "ri",
  0x44: "ri",
  0x45: "e",
  0x46: "e",
  0x47: "e",
  0x48: "ai",
  0x49: "o",
  0x4a: "o",
  0x4b: "o",
  0x4c: "au",
};

const VIRAMA = 0x4d;
// Nasal marks and the breath mark.
const MARKS: Record<number, string> = { 0x01: "n", 0x02: "n", 0x03: "h" };

// A letter as Toran reads it: a vowel, a consonant (with its vowel, if
// written), or something else.
type Part =
  | { kind: "vowel"; text: string; short: boolean }
  | {
      kind: "consonant";
      text: string;
      // Its vowel: null for its own "a", "" for none.
      vowel: string | null;
      short: boolean;
    }
  | { kind: "mark"; text: string }
  | { kind: "other"; text: string };

function blockOf(code: number) {
  return BLOCKS.find((b) => code >= b.start && code < b.start + 0x80);
}

// Short vowels: a consonant's own "a", i and u. The rest are long.
const SHORT = new Set([0x05, 0x07, 0x09, 0x3f, 0x41]);

// In Hindi and Gujarati a consonant's own "a" is mostly not said at the
// end of a word, nor after a short vowel and before a consonant with a
// vowel ("na-va-ra-tri" is said "navratri", "dee-paa-va-lee" keeps its
// "a"). Tamil marks a silent one, so its "a"s are all said.
function sayVowels(parts: Part[], script: Script): void {
  const isShortVowel = (p: Part | undefined) =>
    (p?.kind === "vowel" && p.short) ||
    (p?.kind === "consonant" && p.vowel !== "" && p.short);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (p.kind !== "consonant" || p.vowel !== null) continue;
    const next = parts[i + 1];
    const atEnd = !next || next.kind === "other";
    const beforeSyllable = next?.kind === "consonant" && next.vowel !== "";
    const prev = parts[i - 1];
    p.vowel =
      script !== "tamil" &&
      i > 0 &&
      (atEnd || (beforeSyllable && isShortVowel(prev)))
        ? ""
        : "a";
  }
  for (const p of parts) {
    if (p.kind === "consonant" && p.vowel === null) p.vowel = "a";
  }
}

// Tamil writes k, t, p and ch for both the hard and soft sounds: soft
// after n or m, and k and ch between vowels ("murukan" is said "murugan").
function soften(parts: Part[]): void {
  const SOFT: Record<string, string> = {
    k: "g",
    t: "d",
    th: "d",
    p: "b",
    ch: "j",
  };
  for (let i = 1; i < parts.length; i++) {
    const p = parts[i];
    const prev = parts[i - 1];
    if (p.kind !== "consonant" || !(p.text in SOFT)) continue;
    const afterNasal =
      prev.kind === "consonant" &&
      prev.vowel === "" &&
      /^(n|ng|ny|m)$/.test(prev.text);
    const betweenVowels =
      (prev.kind === "vowel" ||
        (prev.kind === "consonant" && prev.vowel !== "")) &&
      (p.text === "k" || p.text === "ch");
    // After "ng", a k is already said in it ("pongal").
    if (afterNasal && prev.text === "ng" && p.text === "k") p.text = "";
    else if (afterNasal) p.text = SOFT[p.text];
    else if (betweenVowels) p.text = p.text === "k" ? "g" : "s";
  }
  // "ch" starting a word is said "s" ("saraswathi").
  const first = parts[0];
  if (first?.kind === "consonant" && first.text === "ch") first.text = "s";
}

function word(text: string): string {
  const parts: Part[] = [];
  let script: Script | null = null;
  for (const char of text) {
    const code = char.codePointAt(0)!;
    const block = blockOf(code);
    if (!block) {
      parts.push({ kind: "other", text: char });
      continue;
    }
    script ??= block.script;
    const at = code - block.start;
    const last = parts.at(-1);
    if (at >= 0x66 && at <= 0x6f) {
      parts.push({ kind: "other", text: String(at - 0x66) });
    } else if (VOWELS[at]) {
      parts.push({ kind: "vowel", text: VOWELS[at], short: SHORT.has(at) });
    } else if (CONSONANTS[at]) {
      parts.push({
        kind: "consonant",
        text: CONSONANTS[at],
        vowel: null,
        short: true,
      });
    } else if (SIGNS[at] && last?.kind === "consonant") {
      last.vowel = SIGNS[at];
      last.short = SHORT.has(at);
    } else if (at === VIRAMA && last?.kind === "consonant") {
      last.vowel = "";
    } else if (MARKS[at]) {
      parts.push({ kind: "mark", text: MARKS[at] });
    }
    // Anything else (the nukta dot, signs and stops) says nothing.
  }
  if (!script) return text;
  sayVowels(parts, script);
  if (script === "tamil") soften(parts);
  return parts
    .map((p) => (p.kind === "consonant" ? p.text + (p.vowel ?? "") : p.text))
    .join("");
}

export function transliterate(text: string): string {
  if (!/[\u0900-\u097f\u0a80-\u0aff\u0b80-\u0bff]/.test(text)) return text;
  // Word by word, so a word's end is known.
  return text.replace(/[\u0900-\u097f\u0a80-\u0aff\u0b80-\u0bff]+/g, word);
}
