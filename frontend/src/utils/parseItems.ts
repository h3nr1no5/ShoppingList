/**
 * Parses free-form text into a list of unique item names.
 *
 * Separators: newlines, commas and semicolons.
 * Leading bullets / numbering are stripped ("- ", "* ", "• ", "1. ", "1) ", …).
 * Empty tokens are dropped.
 * Duplicates are removed case-insensitively, keeping the first-seen casing/order.
 *
 * @param input Raw text pasted or typed into the add-item field.
 * @returns Ordered list of distinct item names.
 */
export function parseItemNames(input: string): string[] {
  if (!input) return [];

  // Split on newlines, commas and semicolons (one or more).
  const rawParts = input.split(/[\r?\n;,]+/);

  const seen = new Set<string>();
  const items: string[] = [];

  for (const part of rawParts) {
    // Strip leading bullets / list numbering, then trim whitespace.
    const trimmed = part
      .trim()
      .replace(/^[-*•]\s+|^\d+[.)]\s+/, '')
      .trim();

    if (!trimmed) continue;

    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(trimmed);
  }

  return items;
}
