import type { PasswordHasher } from "../domain/password-hasher";

/**
 * Argon2id via @node-rs/argon2 (prebuilt binaries). Loaded lazily so importing the M01 index
 * never loads the native module. Library default cost parameters are used; no cost values are invented here.
 */
export function createArgon2Hasher(): PasswordHasher {
  return {
    async hash(plain) {
      const { hash } = await import("@node-rs/argon2");
      const out = await hash(plain);
      if (!out.startsWith("$argon2id$")) throw new Error("Password hasher did not produce an Argon2id hash");
      return out;
    },
    async verify(storedHash, plain) {
      try {
        const { verify } = await import("@node-rs/argon2");
        return await verify(storedHash, plain);
      } catch {
        return false;
      }
    },
  };
}
