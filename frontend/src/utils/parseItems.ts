/**
 * Parses free-form text into a list of items.
 *
 * Separators: newlines, commas and semicolons.
 * Leading bullets / numbering are stripped ("- ", "* ", "• ", "1. ", "1) ", …).
 * Empty tokens are dropped.
 * Duplicates are removed case-insensitively, keeping the first-seen casing/order.
 *
 * Checkbox markers: a leading "[x]"/"[X]" marks the item as checked;
 * "[]"/"[ ]" is stripped but leaves the item unchecked.
 * "[x]" comes before the item name, units and amount.
 *
 * Quantity + unit extraction: a line like "2 kg flour", "flour 2 kg" or
 * "50 dkg butter" yields per-item quantity and unit. Units are converted to
 * the app's unit set (see UNIT_ALIASES): dkg/dekagramm → g (×10),
 * dl/deciliter → L (×0.1), ml/milliliter → L (×0.001), ek/evőkanál → L (×0.015),
 * tk/teáskanál → L (×0.005), db/csomag/doboz/üveg/fej/gerezd/szál/csipet → pcs.
 * Unknown units stay in the item name.
 *
 * @param input Raw text pasted or typed into the add-item field.
 * @returns Ordered list of distinct item entries.
 */
export interface ParsedItemEntry {
  name: string;
  /** Parsed quantity, or null when the line contained no number. */
  quantity: number | null;
  /** App unit after conversion, or null when no recognized unit was found. */
  unit: string | null;
  /** True when the line started with "[x]". */
  isChecked: boolean;
}

interface UnitMapping {
  /** App unit this alias resolves to. */
  unit: string;
  /** Multiplier applied to the parsed quantity. */
  factor: number;
}

/** Unit aliases recognized in pasted text, mapped to app units. */
const UNIT_ALIASES: Record<string, UnitMapping> = {
  dkg: { unit: 'g', factor: 10 },
  dekagramm: { unit: 'g', factor: 10 },
  deka: { unit: 'g', factor: 10 },
  kg: { unit: 'kg', factor: 1 },
  kilogramm: { unit: 'kg', factor: 1 },
  g: { unit: 'g', factor: 1 },
  gramm: { unit: 'g', factor: 1 },
  ml: { unit: 'L', factor: 0.001 },
  milliliter: { unit: 'L', factor: 0.001 },
  dl: { unit: 'L', factor: 0.1 },
  deciliter: { unit: 'L', factor: 0.1 },
  liter: { unit: 'L', factor: 1 },
  litre: { unit: 'L', factor: 1 },
  l: { unit: 'L', factor: 1 },
  // Spoons: 1 evőkanál ≈ 15 ml, 1 teáskanál ≈ 5 ml.
  ek: { unit: 'L', factor: 0.015 },
  evőkanál: { unit: 'L', factor: 0.015 },
  tk: { unit: 'L', factor: 0.005 },
  teáskanál: { unit: 'L', factor: 0.005 },
  // Countable Hungarian package/portion units map to pcs.
  csomag: { unit: 'pcs', factor: 1 },
  doboz: { unit: 'pcs', factor: 1 },
  üveg: { unit: 'pcs', factor: 1 },
  fej: { unit: 'pcs', factor: 1 },
  gerezd: { unit: 'pcs', factor: 1 },
  szál: { unit: 'pcs', factor: 1 },
  csipet: { unit: 'pcs', factor: 1 },
  db: { unit: 'pcs', factor: 1 },
  pcs: { unit: 'pcs', factor: 1 },
  pieces: { unit: 'pcs', factor: 1 },
  piece: { unit: 'pcs', factor: 1 },
  méter: { unit: 'm', factor: 1 },
  meters: { unit: 'm', factor: 1 },
  meter: { unit: 'm', factor: 1 },
  m: { unit: 'm', factor: 1 },
};

const ALIAS_PATTERN =
  'dkg|dekagramm|deka|kg|kilogramm|ml|milliliter|dl|deciliter|liter|litre|' +
  'db|pieces|piece|pcs|doboz|csomag|csipet|gerezd|fej|üveg|szál|méter|' +
  'meters|meter|gramm|evőkanál|ek|teáskanál|tk|l|g|m';

// "2 kg", "50dkg", "0,5 l", "2.5 kg" — number (dot or comma decimal) + unit.
// The negative lookahead (not a letter/number, unicode-aware) rejects short
// aliases that are prefixes of real words ("3 méter" must match "méter",
// not "m"; "2 gerezd" must match "gerezd", not "g") while still matching
// "45 dkg." with trailing punctuation.
const QTY_UNIT_RE = new RegExp(
  `(\\d+(?:[.,]\\d+)?)\\s*(${ALIAS_PATTERN})(?![\\p{L}\\p{N}])`,
  'iu',
);

const BARE_NUMBER_RE = /^\d+(?:[.,]\d+)?$/;

/** Leading checkbox marker: "[x]"/"[X]" = checked, "[]"/"[ ]" = unchecked. */
const CHECKBOX_RE = /^\[([xX]|[ ])?\]\s*/;

function parseQuantity(raw: string): number {
  return parseFloat(raw.replace(',', '.'));
}

/** Avoid float noise from unit factors (e.g. 0.001): keep up to 4 decimals. */
function roundQuantity(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function cleanupName(name: string): string {
  return name
    .replace(/\s+/g, ' ')
    .trim()
    // "3 ek. kakaópor" leaves ". kakaópor" after extracting "3 ek".
    .replace(/^[.,;:·]+\s*/, '')
    .trim()
    .replace(/^of\s+/i, '');
}

function extractQuantityAndUnit(text: string, isChecked: boolean): ParsedItemEntry {
  const match = text.match(QTY_UNIT_RE);
  if (match) {
    const mapping = UNIT_ALIASES[match[2].toLowerCase()];
    const name = cleanupName(text.replace(match[0], ' '));
    return {
      name,
      // Callers clamp via clampQuantity (min 0.1): sub-0.1 L conversions
      // (3 ek = 0.045 L) display as the 0.1 minimum.
      quantity: roundQuantity(parseQuantity(match[1]) * mapping.factor),
      unit: mapping.unit,
      isChecked,
    };
  }

  // Bare number as a standalone leading token of a two-token line
  // (e.g. "3 apples" → qty 3, unit from the form default). Trailing and
  // mid-line numbers are never extracted: names like "Dupe Add 12345"
  // legitimately end in digits, so only the "number + one word" form is
  // unambiguous. Lines with an unrecognized unit ("2 bags flour") are also
  // left untouched.
  const tokens = text.split(/\s+/);
  if (tokens.length === 2 && BARE_NUMBER_RE.test(tokens[0])) {
    return {
      name: cleanupName(text.replace(tokens[0], ' ')),
      quantity: parseQuantity(tokens[0]),
      unit: null,
      isChecked,
    };
  }

  return { name: cleanupName(text), quantity: null, unit: null, isChecked };
}

export function parseItemEntries(input: string): ParsedItemEntry[] {
  if (!input) return [];

  // Split on newlines, semicolons, and commas — but only commas NOT followed
  // by a digit, so decimal commas survive ("0,5 l milk" stays one line,
  // "Apples, Bananas" still splits).
  const rawParts = input.split(/\r?\n|;|,(?!\d)/);

  const seen = new Set<string>();
  const entries: ParsedItemEntry[] = [];

  for (const part of rawParts) {
    let working = part.trim();
    let isChecked = false;

    // Strip leading decorations in either order: checkbox markers
    // ("[x] milk", "[] milk") and bullets/numbering ("1. [x] milk",
    // "- [x] milk").
    for (let pass = 0; pass < 2; pass++) {
      const checkbox = working.match(CHECKBOX_RE);
      if (checkbox) {
        if (checkbox[1]?.toLowerCase() === 'x') isChecked = true;
        working = working.replace(CHECKBOX_RE, '').trim();
      }
      working = working.replace(/^[-*•]\s+/, '').trim();
      working = working.replace(/^\d+[.)]\s+/, '').trim();
    }

    if (!working) continue;

    const key = working.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    entries.push(extractQuantityAndUnit(working, isChecked));
  }

  return entries;
}

/**
 * Name-only convenience wrapper around {@link parseItemEntries}.
 *
 * @param input Raw text pasted or typed into the add-item field.
 * @returns Ordered list of distinct item names.
 */
export function parseItemNames(input: string): string[] {
  return parseItemEntries(input).map((entry) => entry.name);
}
