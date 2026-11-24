// Step 5 (D-86): the DEMO file store. A PORT (`FileStore`) plus an adapter that reads files from a local folder, so the signed link of PD-6 leads to a real
// download in development. The real storage provider (step 9) implements the same port or replaces the whole route with its own signed URL.
//
// A storage key is data from the database, so it is never trusted as a path: the resolved path must stay INSIDE the store folder, and a key with a NUL byte,
// a backslash, a leading slash or a ".." part is refused. Reads only; this module never writes a file.
import { readFile, stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

/** A file bigger than this is refused rather than loaded into memory (demo store). */
export const MAX_DEV_FILE_BYTES = 25 * 1024 * 1024;

export interface FileStore {
  /** The file's bytes, or null when no such file exists (or the key is unsafe). Other failures throw. */
  read(storageKey: string): Promise<Buffer | null>;
}

/** True only for a key that is a plain relative path with no way out of the folder. */
export function isSafeStorageKey(key: string): boolean {
  if (key === "" || key.length > 255) return false;
  if (key.includes("\0") || key.includes("\\") || key.startsWith("/")) return false;
  return !key.split("/").some((part) => part === ".." || part === "." || part === "");
}

export function createLocalFileStore(opts: { root: string }): FileStore {
  const root = resolve(opts.root);
  return {
    async read(storageKey) {
      if (!isSafeStorageKey(storageKey)) return null;
      const path = resolve(join(root, storageKey));
      if (!path.startsWith(root + sep)) return null;
      try {
        const info = await stat(path);
        if (!info.isFile()) return null;
        if (info.size > MAX_DEV_FILE_BYTES) throw new Error("FILE_STORE: file is larger than the demo store allows");
        return await readFile(path);
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code;
        if (code === "ENOENT" || code === "ENOTDIR") return null;
        throw e;
      }
    },
  };
}

/** Settings for the demo store. Production refuses to start it: the storage provider's own signed URL replaces this route (step 9). */
export function loadLocalFileStore(env: Record<string, string | undefined>): FileStore {
  if (env.NODE_ENV === "production") throw new Error("FILE_STORE: the local demo store must not run in production; configure the storage provider");
  return createLocalFileStore({ root: env.DEV_FILE_STORE_DIR ?? join(process.cwd(), ".dev-files") });
}
