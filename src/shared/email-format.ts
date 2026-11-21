/**
 * A plausibility check for an e-mail address, not a full RFC 5322 parser: no whitespace, exactly one "@", a non-empty part before it,
 * and a dot inside the part after it (not first and not last). Accepts the same addresses as the earlier character-class pattern,
 * but written with plain string steps so there is no regular-expression backtracking on long or odd input.
 * The real proof that an address works is the message the person receives.
 */
export function isPlausibleEmail(value: string): boolean {
  const at = value.indexOf("@");
  if (at < 1 || at !== value.lastIndexOf("@")) return false;
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    // ASCII and Unicode whitespace (what the earlier pattern treated as whitespace)
    if (c <= 0x20 || c === 0xa0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200a) || c === 0x2028 || c === 0x2029 || c === 0x202f || c === 0x205f || c === 0x3000 || c === 0xfeff) return false;
  }
  const domain = value.slice(at + 1);
  for (let dot = domain.indexOf("."); dot !== -1; dot = domain.indexOf(".", dot + 1)) {
    if (dot >= 1 && dot <= domain.length - 2) return true;
  }
  return false;
}
