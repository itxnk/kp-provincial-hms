import { ValidationError } from "@/shared/errors";

export const HOSPITAL_TIERS = ["TERTIARY", "DHQ", "THQ"] as const;
export type HospitalTier = (typeof HOSPITAL_TIERS)[number];

export const normalizeSlug = (v: string): string => v.trim().toLowerCase();

/** URL-safe tenant slug: lowercase letters/digits/hyphens, starts with a letter, 3-80 chars (matches Hospital.slug VARCHAR(80)). */
export function validateSlug(slug: string): string {
  const s = normalizeSlug(slug);
  if (!/^[a-z][a-z0-9-]{2,79}$/.test(s) || s.endsWith("-") || s.includes("--"))
    throw new ValidationError("slug must be 3-80 chars of lowercase letters, digits and single hyphens, starting with a letter", { field: "slug" });
  return s;
}

/** Official hospital codes are an open decision (spec): only sanity checks here, no format is assumed. */
export function validateHospitalCode(code: string): string {
  const c = code.trim();
  if (c.length < 1 || c.length > 40 || /\s/.test(c))
    throw new ValidationError("hospitalCode must be 1-40 characters without spaces", { field: "hospitalCode" });
  return c;
}

export function validateName(name: string): string {
  const n = name.trim();
  if (n.length < 1 || n.length > 200) throw new ValidationError("name must be 1-200 characters", { field: "name" });
  return n;
}

export function validateTier(tier: string): HospitalTier {
  if (!HOSPITAL_TIERS.includes(tier as HospitalTier)) throw new ValidationError(`tier must be one of ${HOSPITAL_TIERS.join(", ")}`, { field: "tier" });
  return tier as HospitalTier;
}

export function validateAddress(address: unknown): Record<string, unknown> | null {
  if (address === null || address === undefined) return null;
  if (typeof address !== "object" || Array.isArray(address)) throw new ValidationError("address must be an object", { field: "address" });
  return address as Record<string, unknown>;
}
