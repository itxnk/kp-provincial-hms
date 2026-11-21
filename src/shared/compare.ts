/**
 * Orders two strings by UTF-16 code units. This is exactly what `Array.prototype.sort()` does when no comparator is given
 * ("a" < "b" < "a" with a capital letter first), written out so the intent is explicit and can never become locale-dependent.
 * Use it wherever the order is part of a hash, a stored value or a test expectation (never `localeCompare` there).
 */
export function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * Same order as the default `.sort()` for any value (it also compares the text form), with the intent written out.
 * For tests and mixed or nullable values; for strings in production code use `compareCodeUnits`.
 */
export function compareAsText(a: unknown, b: unknown): number {
  return compareCodeUnits(String(a), String(b));
}
