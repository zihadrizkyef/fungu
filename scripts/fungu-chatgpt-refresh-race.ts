/**
 * Skenario runtime refresh token ChatGPT (docs/fungu/chatgpt-sebagai-model.md §7): beberapa proses
 * memakai modul `chatgpt` atas satu berkas sementara dan server token palsu. Tidak menyentuh akun,
 * jaringan, maupun data pengguna.
 *
 * Jalankan: node --import tsx scripts/fungu-chatgpt-refresh-race.ts [ulangan]
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createChatGptService } from "../packages/services/src/chatgpt/node.js";
import { withFileLock } from "../packages/shared/src/node.js";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
// 只为脚本可逆编码；真实 Host 使用系统凭据 cipher。
const cipher = {
  encrypt: (value: string) => `test:${Buffer.from(value).toString("base64")}`,
  decrypt: (value: string) => Buffer.from(value.slice(5), "base64").toString("utf8"),
};

interface Outcome {
  ok: boolean;
  fingerprint?: string;
  errorMessage?: string;
  transient?: boolean;
}

async function runChild(mode: string, filePath: string, origin: string, rejected?: string) {
  if (mode === "hold") {
    await withFileLock(filePath, async () => {
      process.send!("locked");
      await sleep(600_000);
    });
    return;
  }
  const { requestAuthResolver } = createChatGptService({
    resolveFilePath: () => filePath,
    cipher,
    fetch: (input, init) => fetch(String(input).replace("https://auth.openai.com", origin), init),
  });
  process.send!("ready");
  await new Promise((resolve) => process.once("message", resolve));
  let outcome: Outcome;
  try {
    const result = await requestAuthResolver.resolve({
      providerId: "chatgpt",
      ...(rejected ? { rejectedTokenFingerprint: rejected } : {}),
    });
    outcome = result.headersApplied
      ? { ok: true, fingerprint: sha256(result.requestAuth!.apiKey!) }
      : { ok: false, errorMessage: result.errorMessage };
  } catch (error) {
    outcome = {
      ok: false,
      errorMessage: (error as Error).message,
      transient: (error as { transient?: boolean }).transient,
    };
  }
  process.send!(outcome, () => process.exit(0));
}

function startChild(mode: string, filePath: string, origin: string, rejected = "") {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", fileURLToPath(import.meta.url), "child", mode, filePath, origin, rejected],
    { stdio: ["ignore", "ignore", "inherit", "ipc"] },
  );
  const first = new Promise<unknown>((resolve, reject) => {
    child.once("message", resolve);
    child.once("exit", (code) => reject(new Error(`child exited early (${code})`)));
  });
  return { child, ready: first };
}

async function resolveIn(children: { child: ChildProcess; ready: Promise<unknown> }[]) {
  await Promise.all(children.map((entry) => entry.ready));
  return Promise.all(
    children.map(({ child }) => {
      const outcome = new Promise<Outcome>((resolve) => child.once("message", resolve as never));
      child.send("go");
      return outcome;
    }),
  );
}

async function main(rounds: number): Promise<void> {
  let generation = 0;
  let refreshCalls = 0;
  let delayMs = 300;
  let failWith: { status: number; body: object } | undefined;
  let onRequest: (() => void) | undefined;
  const server = createServer((request, response) => {
    let form = "";
    request.on("data", (chunk) => (form += chunk));
    request.on("end", async () => {
      refreshCalls += 1;
      onRequest?.();
      await sleep(delayMs);
      const reply = (status: number, body: object) =>
        response
          .writeHead(status, { "content-type": "application/json" })
          .end(JSON.stringify(body));
      if (failWith) return reply(failWith.status, failWith.body);
      // 轮换：旧刷新令牌再次使用即失败，重复刷新会直接暴露。
      if (new URLSearchParams(form).get("refresh_token") !== `refresh-${generation}`) {
        return reply(400, { error: "invalid_grant", error_reason: "refresh_token_reused" });
      }
      generation += 1;
      reply(200, {
        access_token: `access-${generation}`,
        refresh_token: `refresh-${generation}`,
        id_token: "id",
        expires_in: 3600,
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const directory = await mkdtemp(join(tmpdir(), "fungu-chatgpt-race-"));
  const filePath = join(directory, "chatgpt-auth.json");

  const seed = async (expiresInSeconds: number) => {
    const file = {
      version: 1,
      hostId: "urn:uuid:test",
      activeClientId: "client",
      accounts: {
        client: {
          clientId: "client",
          issuer: "https://auth.openai.com",
          subject: "subject",
          scopes: ["chatgpt.tokens.use.direct"],
          savedAt: new Date().toISOString(),
          tokens: {
            accessToken: `access-${generation}`,
            refreshToken: `refresh-${generation}`,
            idToken: "id",
            expiresAt: Math.floor(Date.now() / 1000) + expiresInSeconds,
          },
        },
      },
    };
    await writeFile(filePath, cipher.encrypt(JSON.stringify(file)));
    refreshCalls = 0;
  };
  const stored = async () => JSON.parse(cipher.decrypt(await readFile(filePath, "utf8")));
  const pair = (rejected?: string) => [
    startChild("resolve", filePath, origin, rejected),
    startChild("resolve", filePath, origin, rejected),
  ];

  try {
    for (let round = 1; round <= rounds; round += 1) {
      await seed(60);
      const [a, b] = await resolveIn(pair());
      assert.equal(refreshCalls, 1, "satu panggilan refresh saat jatuh tempo");
      assert.ok(a!.ok && b!.ok);
      assert.equal(a!.fingerprint, sha256(`access-${generation}`));
      assert.equal(b!.fingerprint, a!.fingerprint);

      await seed(3600);
      const [c, d] = await resolveIn(pair(sha256(`access-${generation}`)));
      assert.equal(refreshCalls, 1, "token ditolak dua proses: tetap satu refresh");
      assert.equal(c!.fingerprint, sha256(`access-${generation}`));
      assert.equal(d!.fingerprint, c!.fingerprint);
      console.log(`ulangan ${round}: satu refresh, token sama (jatuh tempo dan 401)`);
    }

    // Kunci milik proses mati.
    await seed(60);
    const holder = startChild("hold", filePath, origin);
    await holder.ready;
    assert.ok(existsSync(`${filePath}.lock`));
    holder.child.kill("SIGKILL");
    await new Promise((resolve) => holder.child.once("exit", resolve));
    assert.ok(existsSync(`${filePath}.lock`), "kunci tertinggal setelah pemilik mati");
    const waiter = startChild("resolve", filePath, origin);
    await waiter.ready;
    const startedAt = Date.now();
    const [recovered] = await resolveIn([waiter]);
    const waitedMs = Date.now() - startedAt;
    assert.ok(recovered!.ok);
    assert.ok(waitedMs < 5_000, `kunci mati tidak direbut cepat: ${waitedMs} ms`);
    console.log(`kunci proses mati direbut; resolve selesai dalam ${waitedMs} ms`);

    // Pemilik mati di tengah panggilan refresh: berkas lama utuh, proses lain melanjutkan.
    await seed(60);
    delayMs = 60_000;
    const arrived = new Promise<void>((resolve) => (onRequest = resolve));
    const dying = startChild("resolve", filePath, origin);
    await dying.ready;
    dying.child.send("go");
    await arrived;
    dying.child.kill("SIGKILL");
    await new Promise((resolve) => dying.child.once("exit", resolve));
    onRequest = undefined;
    delayMs = 50;
    const [next] = await resolveIn([startChild("resolve", filePath, origin)]);
    assert.ok(next!.ok);
    console.log("pemilik mati saat refresh: proses berikutnya berhasil");

    // Gangguan server: token tidak dihapus.
    failWith = { status: 503, body: {} };
    await seed(-10);
    const [down] = await resolveIn([startChild("resolve", filePath, origin)]);
    assert.equal(down!.transient, true);
    assert.ok((await stored()).accounts.client.tokens);
    await seed(60);
    const [stale] = await resolveIn([startChild("resolve", filePath, origin)]);
    assert.ok(stale!.ok, "token lama yang masih berlaku dipakai");
    console.log("5xx: token disimpan; kedaluwarsa = galat sementara, masih berlaku = dipakai");

    // Galat terminal: token dihapus dan kedua proses mendapat sessionRevoked.
    failWith = { status: 400, body: { error: "invalid_grant" } };
    await seed(60);
    const revoked = await resolveIn(pair());
    assert.equal(refreshCalls, 1);
    for (const outcome of revoked) {
      assert.equal(outcome.errorMessage, "fungu.chatgpt.sessionRevoked");
    }
    const account = (await stored()).accounts.client;
    assert.equal(account.tokens, undefined);
    assert.equal(account.reauthRequired, true);
    console.log("invalid_grant: token dihapus, sessionRevoked, satu panggilan");
    console.log("LULUS");
  } finally {
    server.closeAllConnections();
    server.close();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[2] === "child") {
  const [mode, filePath, origin, rejected] = process.argv.slice(3);
  await runChild(mode!, filePath!, origin!, rejected);
} else {
  await main(Number(process.argv[2] ?? 3));
}
