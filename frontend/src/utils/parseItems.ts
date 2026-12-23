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
 * tk/teáskanál → L (×0.005), Slovak spoons pl/polievková lyžica → L (×0.015)
 * and čl/čajová lyžička → L (×0.005), countable Hungarian/Czech/Slovak units
 * (db/csomag/doboz/üveg/fej/gerezd/szál/csipet, strúčok/strúčky/strúčkov,
 * stroužek/stroužky/stroužků, kus/kusy/kusov/kusů, balenie/balení) → pcs.
 * Unknown units stay in the item name.
 *
 * Dash ranges: a leading quantity range ("750-800 g", "1-2 chillies",
 * plain "-" or en dash "–") uses the HIGHER value as the quantity — both
 * when followed by a unit and as a bare range.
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
  // Slovak spoons: 1 polievková lyžica ≈ 15 ml, 1 čajová lyžička ≈ 5 ml.
  pl: { unit: 'L', factor: 0.015 },
  čl: { unit: 'L', factor: 0.005 },
  // Countable Hungarian/Czech/Slovak package/portion units map to pcs.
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
  strúčok: { unit: 'pcs', factor: 1 },
  strúčky: { unit: 'pcs', factor: 1 },
  strúčkov: { unit: 'pcs', factor: 1 },
  stroužek: { unit: 'pcs', factor: 1 },
  stroužky: { unit: 'pcs', factor: 1 },
  stroužků: { unit: 'pcs', factor: 1 },
  kus: { unit: 'pcs', factor: 1 },
  kusy: { unit: 'pcs', factor: 1 },
  kusov: { unit: 'pcs', factor: 1 },
  kusů: { unit: 'pcs', factor: 1 },
  balenie: { unit: 'pcs', factor: 1 },
  balení: { unit: 'pcs', factor: 1 },
  méter: { unit: 'm', factor: 1 },
  meters: { unit: 'm', factor: 1 },
  meter: { unit: 'm', factor: 1 },
  m: { unit: 'm', factor: 1 },
};

const ALIAS_PATTERN =
  'dkg|dekagramm|deka|kg|kilogramm|ml|milliliter|dl|deciliter|liter|litre|' +
  'db|pieces|piece|pcs|doboz|csomag|csipet|gerezd|fej|üveg|szál|méter|' +
  'meters|meter|gramm|evőkanál|ek|teáskanál|tk|pl|čl|' +
  'strúčok|strúčky|strúčkov|stroužek|stroužky|stroužků|' +
  'kus|kusy|kusov|kusů|balenie|balení|l|g|m';

// "2 kg", "50dkg", "0,5 l", "2.5 kg" — number (dot or comma decimal), an
// optional dash range ("750-800", "-" or en dash "–"), then a unit.
// The negative lookahead (not a letter/number, unicode-aware) rejects short
// aliases that are prefixes of real words ("3 méter" must match "méter",
// not "m"; "2 gerezd" must match "gerezd", not "g"; "2 plot"/"2 plus" must
// not match "pl") while still matching "45 dkg." with trailing punctuation.
const QTY_UNIT_RE = new RegExp(
  `(\\d+(?:[.,]\\d+)?)(?:\\s*[-–]\\s*(\\d+(?:[.,]\\d+)?))?\\s*(${ALIAS_PATTERN})(?![\\p{L}\\p{N}])`,
  'iu',
);

const BARE_NUMBER_RE = /^\d+(?:[.,]\d+)?$/;

/** Leading dash range as a standalone token: "1-2", "0,5-1", "2–3" (en dash). */
const RANGE_NUMBER_RE = /^\d+(?:[.,]\d+)?[-–]\d+(?:[.,]\d+)?$/;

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
    // "3 ek. kakaópor" leaves ". kakaópor" after extracting "3 ek";
    // "Salt,500g" leaves "Salt," after extracting "500g".
    .replace(/^[.,;:·]+\s*/, '')
    .replace(/\s*[.,;:·]+$/, '')
    .trim()
    .replace(/^of\s+/i, '');
}

function extractQuantityAndUnit(text: string, isChecked: boolean): ParsedItemEntry {
  const match = text.match(QTY_UNIT_RE);
  if (match) {
    const mapping = UNIT_ALIASES[match[3].toLowerCase()];
    const name = cleanupName(text.replace(match[0], ' '));
    // match[1] = first number, match[2] = optional range end ("750-800 g").
    // Ranges use the higher value; a single number is its own max.
    const first = parseQuantity(match[1]);
    const last = match[2] !== undefined ? parseQuantity(match[2]) : first;
    return {
      name,
      // Callers clamp via clampQuantity (min 0.1): sub-0.1 L conversions
      // (3 ek = 0.045 L) display as the 0.1 minimum.
      quantity: roundQuantity(Math.max(first, last) * mapping.factor),
      unit: mapping.unit,
      isChecked,
    };
  }

  // Bare number as a standalone leading token (e.g. "3 apples", "1 veľká
  // cibuľa" → qty 3 / qty 1, unit from the form default, name = the rest).
  // Any number of following words is fine — a leading number reads as a
  // quantity. Trailing and mid-line numbers are never extracted: names like
  // "Dupe Add 12345" legitimately end in digits and "cheese 2 kinds mix"
  // carries a mid-line count, so only a LEADING number is unambiguous.
  const tokens = text.split(/\s+/);
  if (tokens.length >= 2 && BARE_NUMBER_RE.test(tokens[0])) {
    return {
      name: cleanupName(text.replace(tokens[0], ' ')),
      quantity: parseQuantity(tokens[0]),
      unit: null,
      isChecked,
    };
  }

  // Dash range as a standalone leading token ("1-2 zelené chilli papričky",
  // "4-5 trojuholníkov taveného syra"): the higher value wins, unit comes
  // from the form default. Not limited to two tokens so multi-word names
  // still get a quantity.
  if (tokens.length >= 2 && RANGE_NUMBER_RE.test(tokens[0])) {
    const [lo, hi] = tokens[0].split(/[-–]/);
    return {
      name: cleanupName(text.replace(tokens[0], ' ')),
      quantity: Math.max(parseQuantity(lo), parseQuantity(hi)),
      unit: null,
      isChecked,
    };
  }

  return { name: cleanupName(text), quantity: null, unit: null, isChecked };
}

export function parseItemEntries(input: string): ParsedItemEntry[] {
  if (!input) return [];

  // Split on any newline style (LF, CRLF, bare CR — the old Mac style some
  // apps still emit — and Unicode U+2028/U+2029 line/paragraph separators),
  // semicolons, and commas — but only commas NOT followed by a digit, so
  // decimal commas survive ("0,5 l milk" stays one line, "Apples, Bananas"
  // still splits).
  const rawParts = input.split(/[\r\n\u2028\u2029]|;|,(?!\d)/);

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
