/**
 * Encrypted token file of chatgpt-service (docs/fungu/chatgpt-sebagai-model.md §2). Only this module
 * touches the file; every read-modify-write runs inside the file lock.
 */
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { CREDENTIAL_DECRYPT_ERROR_CODE } from "@zcode/shared";
import type { CredentialCipher } from "@zcode/shared/credential-security";
import { atomicWritePrivateTextFile, backupCorruptFile, withFileLock } from "@zcode/shared/node";
import { z } from "zod";

const LOCK_MAX_WAIT_MS = 30_000;

const tokensSchema = z.object({
  accessToken: z.string().min(1),
  /** Empty when the server granted no `offline_access`. */
  refreshToken: z.string(),
  idToken: z.string(),
  /** Unix seconds. */
  expiresAt: z.number(),
  earliestRefreshAt: z.number().optional(),
});

const accountSchema = z.object({
  clientId: z.string().min(1),
  issuer: z.string(),
  subject: z.string().min(1),
  email: z.string().optional(),
  name: z.string().optional(),
  scopes: z.array(z.string()),
  savedAt: z.string(),
  reauthRequired: z.boolean().optional(),
  tokens: tokensSchema.optional(),
});

const authFileSchema = z.object({
  version: z.literal(1),
  hostId: z.string().min(1),
  activeClientId: z.string().optional(),
  /** Replaced by every sign-out: a login begun earlier must not be saved. */
  signOutId: z.string().optional(),
  accounts: z.record(z.string(), accountSchema),
});

export type ChatGptTokens = z.infer<typeof tokensSchema>;
export type ChatGptAccountRecord = z.infer<typeof accountSchema>;
export type ChatGptAuthFile = z.infer<typeof authFileSchema>;

export type ChatGptAuthRead =
  | { kind: "missing" }
  /** Undecryptable or malformed: treated as signed out, backed up before it is replaced. */
  | { kind: "corrupt" }
  | { kind: "ok"; file: ChatGptAuthFile };

export function activeAccount(read: ChatGptAuthRead): ChatGptAccountRecord | undefined {
  if (read.kind !== "ok" || !read.file.activeClientId) return undefined;
  return read.file.accounts[read.file.activeClientId];
}

export function emptyAuthFile(): ChatGptAuthFile {
  return { version: 1, hostId: `urn:uuid:${randomUUID()}`, accounts: {} };
}

export function createChatGptAuthStore(options: {
  resolveFilePath: () => string;
  cipher: CredentialCipher;
}) {
  const { cipher, resolveFilePath } = options;

  async function readAt(filePath: string): Promise<ChatGptAuthRead> {
    let raw: string;
    try {
      raw = await readFile(filePath, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { kind: "missing" };
      throw error;
    }
    let plaintext: string;
    try {
      plaintext = await cipher.decrypt(raw.trim());
    } catch (error) {
      // 系统密钥库暂时不可用不等于文件损坏：此时必须抛出，否则下次登录会覆盖仍然有效的会话。
      if ((error as { code?: unknown }).code !== CREDENTIAL_DECRYPT_ERROR_CODE) throw error;
      return { kind: "corrupt" };
    }
    try {
      return { kind: "ok", file: authFileSchema.parse(JSON.parse(plaintext)) };
    } catch {
      return { kind: "corrupt" };
    }
  }

  return {
    read: (): Promise<ChatGptAuthRead> => readAt(resolveFilePath()),
    /** Runs `operation` under the cross-process lock with a fresh read and an atomic `write`. */
    async locked<T>(
      operation: (
        current: ChatGptAuthRead,
        write: (file: ChatGptAuthFile) => Promise<void>,
      ) => Promise<T>,
    ): Promise<T> {
      const filePath = resolveFilePath();
      return withFileLock(
        filePath,
        async () => {
          const current = await readAt(filePath);
          return operation(current, async (file) => {
            if (current.kind === "corrupt") await backupCorruptFile(filePath);
            const sealed = await cipher.encrypt(JSON.stringify(authFileSchema.parse(file)));
            await atomicWritePrivateTextFile(filePath, sealed);
          });
        },
        { lockMaxWaitMs: LOCK_MAX_WAIT_MS },
      );
    },
  };
}
