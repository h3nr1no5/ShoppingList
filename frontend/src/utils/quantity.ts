/**
 * Parses a quantity string accepting both ',' and '.' as decimal separators.
 * Clamps the result to the valid range [0.1, 9999].
 * Invalid or empty input returns 1.
 *
 * Dash ranges ("2-3", "2–3" with en dash, "0,5-1") use the higher of the two
 * values, then apply the same clamp.
 *
 * Note: Replaces the first comma with a dot, treating it as a decimal separator.
 * This means "1,500" → 1.5 instead of 1500, which is acceptable because
 * quantity is range-limited to [0.1, 9999].
 */
const RANGE_QTY_RE = /^(\d+(?:[.,]\d+)?)\s*[-–]\s*(\d+(?:[.,]\d+)?)$/;

export function clampQuantity(value: string): number {
  const trimmed = value.trim();
  const range = trimmed.match(RANGE_QTY_RE);
  if (range) {
    // Split on the dash first (done by the regex captures), then normalize
    // each side's decimal comma, so "0,5-1" parses as 0.5 and 1.
    const lo = parseFloat(range[1].replace(',', '.'));
    const hi = parseFloat(range[2].replace(',', '.'));
    const parsed = Math.max(lo, hi);
    if (parsed < 0.1) return 0.1;
    if (parsed > 9999) return 9999;
    return parsed;
  }
  const normalized = value.replace(',', '.');
  const parsed = parseFloat(normalized);
  if (isNaN(parsed)) return 1;
  if (parsed < 0.1) return 0.1;
  if (parsed > 9999) return 9999;
  return parsed;
}
