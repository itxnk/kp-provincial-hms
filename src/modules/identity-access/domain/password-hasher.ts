/** Stored in UserCredential.hashAlgorithm: Argon2id with this project's parameter set (library defaults, version 1). */
export const PASSWORD_HASH_ALGORITHM = "ARGON2ID_V1"; // NOSONAR: a label for the algorithm and parameter set, not a password or secret

export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /** Never throws: a malformed stored hash simply does not verify. */
  verify(storedHash: string, plain: string): Promise<boolean>;
}
