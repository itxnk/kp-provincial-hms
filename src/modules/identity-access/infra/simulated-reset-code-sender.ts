import type { ResetCodeSender } from "../domain/reset-rules";

/**
 * DEV ONLY sender: prints the code to the server log so a developer can finish the flow. It refuses to run in production,
 * where a missing real provider must stop recovery instead of silently logging a secret.
 */
export function createSimulatedResetCodeSender(log: (line: string) => void = (l) => console.log(l)): ResetCodeSender {
  return {
    async send(m) {
      if (process.env.NODE_ENV === "production") throw new Error("No reset-code delivery provider is configured for production");
      log(`[DEV reset] to ${m.email} code: ${m.code} (valid until ${m.expiresAt.toISOString()})`);
    },
  };
}
