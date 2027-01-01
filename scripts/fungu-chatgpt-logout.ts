/**
 * Skenario runtime logout ChatGPT (docs/fungu/chatgpt-sebagai-model.md §3 dan §7): logout saat
 * penukaran kode masih berjalan, dan revoke di luar kunci berkas. Memakai berkas sementara dan server
 * OAuth palsu; tidak menyentuh akun, jaringan, maupun data pengguna.
 *
 * Jalankan: node --import tsx scripts/fungu-chatgpt-logout.ts
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createChatGptService } from "../packages/services/src/chatgpt/node.js";

// 只为脚本可逆编码；真实 Host 使用系统凭据 cipher。
const cipher = {
  encrypt: (value: string) => `test:${Buffer.from(value).toString("base64")}`,
  decrypt: (value: string) => Buffer.from(value.slice(5), "base64").toString("utf8"),
};

function createService(filePath: string, origin: string) {
  return createChatGptService({
    resolveFilePath: () => filePath,
    cipher,
    fetch: (input, init) => fetch(String(input).replace("https://auth.openai.com", origin), init),
  });
}

/** Logout dari proses lain (jendela lain) atas berkas token yang sama. */
async function logoutInOtherProcess(filePath: string, origin: string): Promise<void> {
  const child = spawn(
    process.execPath,
    ["--import", "tsx", fileURLToPath(import.meta.url), "logout", filePath, origin],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  const code = await new Promise((resolve) => child.once("exit", resolve));
  assert.equal(code, 0, "logout di proses lain gagal");
}

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => (resolve = done));
  return { promise, resolve };
}

async function main(): Promise<void> {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const idToken = (nonce: string) => {
    const body = `${encode({ alg: "RS256", kid: "k" })}.${encode({
      iss: "https://auth.openai.com",
      sub: "subject",
      aud: "client",
      exp: Math.floor(Date.now() / 1000) + 600,
      nonce,
    })}`;
    return `${body}.${sign("RSA-SHA256", Buffer.from(body), privateKey).toString("base64url")}`;
  };

  let issued = 0;
  const revoked: string[] = [];
  /** Gerbang: server menahan jawaban sampai skenario melepasnya. */
  let exchangeGate: { arrived: () => void; release: Promise<void> } | undefined;
  let revokeGate: { arrived: () => void; release: Promise<void> } | undefined;
  const json = (response: ServerResponse, body: object) =>
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));

  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", async () => {
      const form = new URLSearchParams(raw);
      if (request.url === "/.well-known/jwks.json") {
        return json(response, { keys: [{ ...publicKey.export({ format: "jwk" }), kid: "k" }] });
      }
      if (request.url === "/api/accounts/oauth/revoke") {
        revokeGate?.arrived();
        await revokeGate?.release;
        revoked.push(form.get("token")!);
        return json(response, {});
      }
      exchangeGate?.arrived();
      await exchangeGate?.release;
      issued += 1;
      // 脚本把 nonce 当作授权码传回，假服务器据此签发 ID token。
      return json(response, {
        access_token: `access-${issued}`,
        refresh_token: `refresh-${issued}`,
        id_token: idToken(form.get("code")!),
        expires_in: 3600,
        scope: "openid chatgpt.tokens.use.direct",
      });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const directory = await mkdtemp(join(tmpdir(), "fungu-chatgpt-logout-"));
  const filePath = join(directory, "chatgpt-auth.json");
  const stored = async () => JSON.parse(cipher.decrypt(await readFile(filePath, "utf8")));
  const tokenCount = async () =>
    Object.values((await stored()).accounts as Record<string, { tokens?: object }>).filter(
      (account) => account.tokens,
    ).length;

  /** beginLogin + callback browser; penukaran kode ditahan server sampai `release`. */
  const loginUpToExchange = async (service: ReturnType<typeof createService>["service"]) => {
    const arrived = deferred();
    const release = deferred();
    exchangeGate = { arrived: arrived.resolve, release: release.promise };
    const begun = await service.beginLogin();
    const url = new URL(begun.url);
    const callback = new URL(url.searchParams.get("redirect_uri")!);
    callback.search = new URLSearchParams({
      state: url.searchParams.get("state")!,
      code: url.searchParams.get("nonce")!,
      client_id: "client",
      iss: "https://auth.openai.com",
    }).toString();
    assert.equal((await fetch(callback)).status, 200);
    const done = service.waitForLogin(begun.loginId);
    await arrived.promise;
    return { done, release: release.resolve, loginId: begun.loginId };
  };

  try {
    const { service } = createService(filePath, origin);
    const otherWindow = async () => logoutInOtherProcess(filePath, origin);
    for (const [label, logout] of [
      ["jendela yang sama", async () => void (await service.logout())],
      ["proses lain", otherWindow],
    ] as const) {
      const login = await loginUpToExchange(service);
      await logout();
      login.release();
      assert.equal((await login.done).state, "signed-out", `${label}: login harus batal`);
      assert.equal(await tokenCount(), 0, `${label}: token tertulis lagi setelah logout`);
      assert.equal((await service.getStatus()).state, "signed-out");
      assert.deepEqual(revoked, [`refresh-${issued}`], `${label}: token terbit harus dicabut`);
      revoked.length = 0;
      console.log(`logout saat penukaran kode (${label}): tidak ditulis, token dicabut`);
    }

    // Batal setelah callback diterima: penukaran yang masih berjalan tidak boleh tersimpan.
    const cancelled = await loginUpToExchange(service);
    await service.cancelLogin(cancelled.loginId);
    cancelled.release();
    assert.equal((await cancelled.done).state, "signed-out", "batal: login harus batal");
    assert.equal(await tokenCount(), 0, "batal: token tertulis setelah dibatalkan");
    assert.deepEqual(revoked, [`refresh-${issued}`], "batal: token terbit harus dicabut");
    revoked.length = 0;
    console.log("batal saat penukaran kode: tidak ditulis, token dicabut");

    // Login setelah logout tetap normal.
    const login = await loginUpToExchange(service);
    login.release();
    assert.equal((await login.done).state, "ready");
    assert.equal(await tokenCount(), 1);
    console.log("login sesudah logout: tersimpan normal");

    // Tiga akun, revoke ditahan: kunci berkas harus bebas.
    const file = await stored();
    for (const id of ["second", "third"]) {
      file.accounts[id] = {
        ...file.accounts.client,
        clientId: id,
        tokens: { ...file.accounts.client.tokens, refreshToken: `refresh-${id}` },
      };
    }
    await writeFile(filePath, cipher.encrypt(JSON.stringify(file)));
    let arrivedCount = 0;
    const allArrived = deferred();
    const release = deferred();
    revokeGate = {
      arrived: () => void (++arrivedCount === 3 && allArrived.resolve()),
      release: release.promise,
    };
    const signingOut = service.logout();
    // 撤销请求挂起超过锁超时前就应能看到三个请求同时到达。
    const timeout = AbortSignal.timeout(5_000);
    await Promise.race([
      allArrived.promise,
      new Promise((_, reject) => timeout.addEventListener("abort", () => reject(timeout.reason))),
    ]);
    const startedAt = Date.now();
    const other = await createService(filePath, origin).requestAuthResolver.resolve({
      providerId: "chatgpt",
    });
    const waitedMs = Date.now() - startedAt;
    assert.equal(other.errorMessage, "fungu.chatgpt.loginRequired");
    assert.ok(waitedMs < 5_000, `kunci masih dipegang saat revoke: ${waitedMs} ms`);
    assert.equal(await tokenCount(), 0);
    release.resolve();
    assert.deepEqual(await signingOut, { remoteRevoked: true });
    assert.equal(revoked.length, 3);
    console.log(`revoke di luar kunci: 3 akun, request lain selesai dalam ${waitedMs} ms`);
    console.log("LULUS");
  } finally {
    server.closeAllConnections();
    server.close();
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[2] === "logout") {
  const [filePath, origin] = process.argv.slice(3);
  await createService(filePath!, origin!).service.logout();
  process.exit(0);
} else {
  await main();
}
