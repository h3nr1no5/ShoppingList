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
 * dl/deciliter → L (×0.1), ml/milliliter → ml (×1),
 * ek/evőkanál → ml (×15), tk/teáskanál → ml (×5),
 * Slovak spoons pl/polievková lyžica → ml (×15) and čl/čajová lyžička → ml
 * (×5), countable Hungarian/Czech/Slovak units
 * (db/csomag/doboz/üveg/fej/gerezd/szál/csipet, strúčok/strúčky/strúčkov,
 * stroužek/stroužky/stroužků, kus/kusy/kusov/kusů, balenie/balení) → pcs.
 * Unknown units stay in the item name.
 *
 * Dash ranges: a leading quantity range ("750-800 g", "1-2 chillies",
 * plain "-" or en dash "–", spaces around the dash allowed, even multiple
 * members like "2-3-4") uses the HIGHER value as the quantity — both when
 * followed by a unit and as a bare range.
 *
 * Mid-name unit consumption: when a quantity was extracted but no unit was
 * found right after it ("1 közepes db paprika"), a stray countable unit word
 * (db, fej, gerezd, szelet, csomag, kus, … — the pcs class only) is removed
 * from the name and becomes the item's unit. Weight/length aliases
 * (g/kg/l/ml/m/dkg/dl/ek/tk/pl/čl/méter…) are never consumed mid-name.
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
  // Small volumes: ml is an app unit — keeping spoon conversions in ml
  // avoids sub-0.1 L values that clampQuantity/the backend (ge=0.1) would
  // inflate to 100 ml (5-7× error). 1 evőkanál ≈ 15 ml, 1 teáskanál ≈ 5 ml.
  ml: { unit: 'ml', factor: 1 },
  milliliter: { unit: 'ml', factor: 1 },
  dl: { unit: 'L', factor: 0.1 },
  deciliter: { unit: 'L', factor: 0.1 },
  liter: { unit: 'L', factor: 1 },
  litre: { unit: 'L', factor: 1 },
  l: { unit: 'L', factor: 1 },
  // Spoons (Hungarian): 1 evőkanál ≈ 15 ml, 1 teáskanál ≈ 5 ml.
  ek: { unit: 'ml', factor: 15 },
  evőkanál: { unit: 'ml', factor: 15 },
  tk: { unit: 'ml', factor: 5 },
  teáskanál: { unit: 'ml', factor: 5 },
  // Slovak spoons: 1 polievková lyžica ≈ 15 ml, 1 čajová lyžička ≈ 5 ml.
  pl: { unit: 'ml', factor: 15 },
  čl: { unit: 'ml', factor: 5 },
  lyžica: { unit: 'ml', factor: 15 },
  lyžice: { unit: 'ml', factor: 15 },
  lyžíc: { unit: 'ml', factor: 15 },
  lyzica: { unit: 'ml', factor: 15 },
  lyzice: { unit: 'ml', factor: 15 },
  lyzic: { unit: 'ml', factor: 15 },
  lyžička: { unit: 'ml', factor: 5 },
  lyžičky: { unit: 'ml', factor: 5 },
  lyžičiek: { unit: 'ml', factor: 5 },
  lyzicka: { unit: 'ml', factor: 5 },
  lyzicky: { unit: 'ml', factor: 5 },
  lyziciek: { unit: 'ml', factor: 5 },
  // Countable Hungarian/Czech/Slovak package/portion units map to pcs.
  csomag: { unit: 'pcs', factor: 1 },
  doboz: { unit: 'pcs', factor: 1 },
  üveg: { unit: 'pcs', factor: 1 },
  fej: { unit: 'pcs', factor: 1 },
  gerezd: { unit: 'pcs', factor: 1 },
  szelet: { unit: 'pcs', factor: 1 },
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
  'db|pieces|piece|pcs|doboz|csomag|csipet|gerezd|fej|szelet|üveg|szál|méter|' +
  'meters|meter|gramm|evőkanál|ek|teáskanál|tk|pl|čl|' +
  'lyžičiek|lyžičky|lyžička|lyžíc|lyžice|lyžica|' +
  'lyziciek|lyzicky|lyzicka|lyzic|lyzice|lyzica|' +
  'strúčok|strúčky|strúčkov|stroužek|stroužky|stroužků|' +
  'kus|kusy|kusov|kusů|balenie|balení|l|g|m';

// "2 kg", "50dkg", "0,5 l", "2.5 kg" — number (dot or comma decimal), an
// optional dash range ("750-800", "-" or en dash "–"), then a unit.
// The negative lookbehind (not a letter/number/dash before the number,
// unicode-aware) rejects mid-token matches: "-2 kg jablka" must extract
// nothing (the leading "-" is a stray character, not a quantity) and
// hyphenated names like "ab3-4" must not yield a quantity.
// The negative lookahead (not a letter/number, unicode-aware) rejects short
// aliases that are prefixes of real words ("3 méter" must match "méter",
// not "m"; "2 gerezd" must match "gerezd", not "g"; "2 plot"/"2 plus" must
// not match "pl") while still matching "45 dkg." with trailing punctuation.
const QTY_UNIT_RE = new RegExp(
  `(?<![\\p{L}\\p{N}\\-])(\\d+(?:[.,]\\d+)?)(?:\\s*[-–]\\s*(\\d+(?:[.,]\\d+)?))?\\s*(${ALIAS_PATTERN})(?![\\p{L}\\p{N}])`,
  'iu',
);

const BARE_NUMBER_RE = /^\d+(?:[.,]\d+)?$/;

/** Leading dash range, spaces allowed, one or more members: "1-2",
 * "1 - 2", "2-3-4", "750-800". Anchored to the start of the line; the
 * match includes the trailing whitespace so the rest is the name/unit. */
const LEADING_RANGE_RE = /^(\d+(?:[.,]\d+)?(?:\s*[-–]\s*\d+(?:[.,]\d+)?)+)\s*/;

/** Unit directly after a leading range ("750-800 g …"). */
const LEADING_UNIT_RE = new RegExp(
  `^(${ALIAS_PATTERN})(?![\\p{L}\\p{N}])`,
  'iu',
);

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

// Countable-unit aliases ("db", "fej", "gerezd", …) are the only class safe
// to consume from MID-NAME positions after a quantity was already extracted.
// Weight/length aliases (g, kg, l, ml, m, dkg, dl, ek, tk, pl, čl, méter…)
// stay untouched there — they collide with real words.
const PCS_ALIAS_RE = new RegExp(
  `^(?:${Object.entries(UNIT_ALIASES)
    .filter(([, m]) => m.unit === 'pcs')
    .map(([alias]) => alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')})$`,
  'iu',
);

/**
 * After a quantity was extracted but no unit was, consume a stray countable
 * unit word from the name ("1 közepes db paprika" → "közepes paprika",
 * unit pcs). Whole-token match only (trailing punctuation tolerated);
 * never strips when that would leave the name empty.
 */
function consumeStrayUnit(name: string): { name: string; unit: string | null } {
  const tokens = name.split(/\s+/);
  const idx = tokens.findIndex((t) => PCS_ALIAS_RE.test(t.replace(/[.,;:·]+$/, '')));
  if (idx === -1) return { name, unit: null };
  const stripped = tokens.filter((_, i) => i !== idx).join(' ').trim();
  if (!stripped) return { name, unit: null };
  return { name: cleanupName(stripped), unit: 'pcs' };
}

function extractQuantityAndUnit(text: string, isChecked: boolean): ParsedItemEntry {
  // Leading dash range, evaluated on the raw text BEFORE tokenization so
  // spaces around the dash work ("1 - 2 chillies") and multi-member ranges
  // don't leak dashes into the name ("2-3-4 kg flour"). The HIGHER value
  // wins; a directly following unit is consumed ("750-800 g …"), otherwise
  // the unit comes from the form default.
  const rangeMatch = text.match(LEADING_RANGE_RE);
  if (rangeMatch) {
    const members = rangeMatch[1].split(/\s*[-–]\s*/).map(parseQuantity);
    const value = Math.max(...members);
    const rest = text.slice(rangeMatch[0].length);
    const unitMatch = rest.match(LEADING_UNIT_RE);
    if (unitMatch) {
      const mapping = UNIT_ALIASES[unitMatch[1].toLowerCase()];
      return {
        name: cleanupName(text.replace(rangeMatch[0] + unitMatch[0], ' ')),
        quantity: roundQuantity(value * mapping.factor),
        unit: mapping.unit,
        isChecked,
      };
    }
    // A quantity without a unit ("1 közepes db paprika"): consume a stray
    // countable unit word from mid-name so "db"/"fej" don't stay in the name.
    const rangeConsumed = consumeStrayUnit(cleanupName(rest));
    return {
      name: rangeConsumed.name,
      quantity: value,
      unit: rangeConsumed.unit,
      isChecked,
    };
  }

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
    // No unit word directly after the number — consume a stray countable
    // unit from mid-name ("1 közepes db paprika" → "közepes paprika", pcs).
    const consumed = consumeStrayUnit(cleanupName(text.replace(tokens[0], ' ')));
    return {
      name: consumed.name,
      quantity: parseQuantity(tokens[0]),
      unit: consumed.unit,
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
