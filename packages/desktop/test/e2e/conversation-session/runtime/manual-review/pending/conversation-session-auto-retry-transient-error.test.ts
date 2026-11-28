import { clearAppData } from "#e2e/helpers/desktop-app";
import { countUpstreamRequests } from "#e2e/helpers/conversation-session-network";
import {
  getV4Messages,
  prepareV4ConversationE2E,
  sendV4Prompt,
  waitForV4Pane,
  waitForV4TimelineContaining,
} from "#e2e/helpers/v4-conversation";

// AR：Fungu auto retry giliran setelah error transient (docs/fungu/auto-retry-error.md).
// Provider mengembalikan concurrency limit (business code 3008) sekali, lalu sukses untuk input
// yang sama. Percobaan ulang memakai editUserQuery (rewind + resend input asli), jadi tidak boleh
// ada baris pesan user kedua dan prompt cache tetap terpakai.
const SEED_MARKER = "E2E_AUTO_RETRY_SEED";
const SEED_REPLY = "AUTO_RETRY_SEED_OK";
const MARKER = "E2E_AUTO_RETRY_TRANSIENT";
const RECOVERED = "AUTO_RETRY_RECOVERED_OK";
const CANCEL_MARKER = "E2E_AUTO_RETRY_CANCEL";

const ERROR_BANNER = '[data-testid="chat-error-banner"]';
const AUTO_RETRY_NOTICE = '[data-testid="chat-auto-retry-notice"]';
const AUTO_RETRY_CANCEL = '[data-testid="chat-auto-retry-cancel"]';
// Auto retry pertama dijadwalkan 5 detik setelah error; beri ruang untuk timer + dispatch.
const AUTO_RETRY_WINDOW_MS = 60_000;
const CANCEL_QUIET_WINDOW_MS = 8_000;

async function waitForIdle() {
  await waitForV4Pane(
    (pane) => !pane.canStop && pane.sessionId !== "draft" && pane.sessionId !== null,
    "giliran tidak kembali idle",
    45_000,
  );
}

async function waitForAutoRetryNotice(timeoutMsg: string) {
  await browser.waitUntil(async () => (await browser.$(AUTO_RETRY_NOTICE)).isExisting(), {
    timeout: 30_000,
    timeoutMsg,
  });
}

async function countTurnRequests(marker: string) {
  return countUpstreamRequests({ lastUserMessageIncludes: [marker] });
}

describe("Auto retry error transient", () => {
  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("AR-01：concurrency limit diulang otomatis dengan input yang sama dan tidak menduplikasi pesan", async function () {
    this.timeout(180_000);
    await prepareV4ConversationE2E();

    await sendV4Prompt(`${SEED_MARKER} reply briefly.`);
    await waitForV4TimelineContaining(SEED_REPLY, 45_000);
    await waitForIdle();

    await sendV4Prompt(`${MARKER} reply briefly.`);
    await browser.waitUntil(async () => (await browser.$(ERROR_BANNER)).isExisting(), {
      timeout: 30_000,
      timeoutMsg: "concurrency limit tidak menampilkan banner error",
    });
    await waitForAutoRetryNotice("auto retry tidak menampilkan hitung mundur");

    await waitForV4TimelineContaining(RECOVERED, AUTO_RETRY_WINDOW_MS);
    await waitForIdle();

    expect(await (await browser.$(AUTO_RETRY_NOTICE)).isExisting()).toBe(false);
    expect(await (await browser.$(ERROR_BANNER)).isExisting()).toBe(false);
    expect((await getV4Messages("user")).filter((row) => row.text.includes(MARKER))).toHaveLength(
      1,
    );
    // Satu percobaan gagal + satu percobaan ulang, keduanya untuk input yang sama.
    await browser.waitUntil(async () => (await countTurnRequests(MARKER)) === 2, {
      timeout: 15_000,
      timeoutMsg: "auto retry tidak mengirim tepat satu percobaan ulang",
    });
  });

  it("AR-02：Batalkan menghentikan percobaan ulang berikutnya", async function () {
    this.timeout(120_000);
    await sendV4Prompt(`${CANCEL_MARKER} reply briefly.`);
    await waitForAutoRetryNotice("auto retry tidak menampilkan hitung mundur");
    const before = await countTurnRequests(CANCEL_MARKER);

    await (await browser.$(AUTO_RETRY_CANCEL)).click();
    await browser.waitUntil(async () => !(await browser.$(AUTO_RETRY_NOTICE)).isExisting(), {
      timeout: 10_000,
      timeoutMsg: "hitung mundur tidak hilang setelah Batalkan",
    });

    await browser.pause(CANCEL_QUIET_WINDOW_MS);
    expect(await countTurnRequests(CANCEL_MARKER)).toBe(before);
    expect(await (await browser.$(ERROR_BANNER)).isExisting()).toBe(true);
  });
});
