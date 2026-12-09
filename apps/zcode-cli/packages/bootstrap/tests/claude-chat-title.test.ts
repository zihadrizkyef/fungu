// Fungu: judul sesi dari mesin untuk chat Claude (docs/fungu/session-title-ai.md).
// CLI `claude` dimock sebagai ChildProcess tiruan, sama seperti tes admission. Judul diminta
// lewat control request `generate_session_title` ke proses chat yang hidup; balasannya
// `control_response {title}` dan penulisan lewat `persistGeneratedTitle` (core).
import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChildProcess } from "node:child_process";
import type { Logger, SessionId, SessionStorePort, TraceContext } from "@zcode/contracts";
import { createClaudeChatController } from "../src/claude-cli-runtime/controller.js";
import type { ClaudeModelSelection } from "../src/claude-cli-runtime/contract.js";

class FakeStdin extends EventEmitter {
  readonly lines: string[] = [];

  write(chunk: string): void {
    this.lines.push(chunk);
  }

  end(chunk?: string): void {
    if (typeof chunk === "string") this.lines.push(chunk);
  }
}

class FakeChild extends EventEmitter {
  readonly stdout = new EventEmitter();
  readonly stderr = new EventEmitter();
  readonly stdin = new FakeStdin();
  pid = 4242;
  exitCode = null as number | null;
  killed = false;

  kill(): boolean {
    this.killed = true;
    return true;
  }
}

const spawned: FakeChild[] = [];

function makeFakeChild(): FakeChild {
  const child = new FakeChild();
  (child.stdout as unknown as { setEncoding(): void }).setEncoding = () => undefined;
  (child.stderr as unknown as { setEncoding(): void }).setEncoding = () => undefined;
  return child;
}

vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: vi.fn(() => {
    const child = makeFakeChild();
    spawned.push(child);
    return child as unknown as ChildProcess;
  }),
}));

// Konektor claude.ai membaca konfigurasi MCP dan menunggu jawaban proses; tidak relevan di sini.
vi.mock("../src/claude-cli-runtime/claudeMcpConnectors.js", () => ({
  unauthenticatedClaudeAiConnectors: async () => [],
}));

const traceContext = { traceId: "trc_1" } as TraceContext;
const logger = {
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
} as unknown as Logger;

const selection: ClaudeModelSelection = { providerId: "claude-cli", modelId: "haiku" };

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 4));
  }
};

/** Proses chat sesi (spawn terakhir; konektor MCP sudah dimock). */
const chatChild = (): FakeChild => spawned[spawned.length - 1]!;

/** Satu baris control_request `generate_session_title` dari stdin sesi, bila ada. */
const titleRequestLines = (child: FakeChild): Array<Record<string, unknown>> =>
  child.stdin.lines
    .join("")
    .split("\n")
    .filter((line) => line.includes('"generate_session_title"'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

/** Balas control request judul terakhir seolah-olah dari CLI. */
const answerTitle = (child: FakeChild, title: string | null): void => {
  const request = titleRequestLines(child).at(-1);
  const requestId = typeof request?.request_id === "string" ? request.request_id : "";
  child.stdout.emit(
    "data",
    `${JSON.stringify({
      type: "control_response",
      response:
        title === null
          ? { subtype: "error", request_id: requestId, error: "unsupported" }
          : { subtype: "success", request_id: requestId, response: { title } },
    })}\n`,
  );
};

const storeWithTitleSource = (
  titleSource: string | undefined,
  extra: Record<string, unknown> = {},
): SessionStorePort =>
  ({
    getSession: async () => ({ titleSource, taskType: "interactive", ...extra }),
    messages: async () => [],
  }) as unknown as SessionStorePort;

describe("ClaudeChatController: judul sesi dari Claude CLI", () => {
  beforeEach(() => {
    spawned.length = 0;
  });

  const createController = (options: {
    store?: SessionStorePort;
    persist?: (title: string) => Promise<void>;
  }) =>
    createClaudeChatController({
      sessionId: "ses_1" as SessionId,
      workingDirectory: ".",
      traceContext,
      appendEvent: async () => undefined,
      readProjection: async () => ({}) as never,
      logger,
      ...(options.store ? { sessionStore: options.store } : {}),
      ...(options.persist ? { persistGeneratedTitle: options.persist } : {}),
    });

  it("meminta judul ke proses chat dan menuliskannya lewat persist", async () => {
    const persisted: string[] = [];
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      persist: async (title) => {
        persisted.push(title);
      },
    });

    const receipt = await controller.admit(
      "buatkan fitur makan online di room berdagang saat user sedang jalan ke market",
      selection,
      undefined,
      { traceContext },
    );
    expect(receipt.kind).toBe("started");
    await settle();

    const requests = titleRequestLines(chatChild());
    expect(requests).toHaveLength(1);
    expect(requests[0].request).toEqual({
      subtype: "generate_session_title",
      description:
        "buatkan fitur makan online di room berdagang saat user sedang jalan ke market",
      persist: true,
    });

    answerTitle(chatChild(), "Pembuatan Fitur Makan Online");
    await settle();
    expect(persisted).toEqual(["Pembuatan Fitur Makan Online"]);
  });

  it("mention skill dibaca sebagai label, bukan link mentah", async () => {
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      persist: async () => undefined,
    });

    await controller.admit(
      String.raw`[$mulai-sesi](C:\\skills\\mulai-sesi\\SKILL.md) buat halaman login`,
      selection,
      undefined,
      { traceContext },
    );
    await settle();
    expect(titleRequestLines(chatChild())[0]?.request).toMatchObject({
      description: "Mulai Sesi buat halaman login",
    });
  });

  it("tidak mencoba lagi untuk pesan berikutnya", async () => {
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      persist: async () => undefined,
    });

    await controller.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    answerTitle(chatChild(), "Judul Sekali");
    chatChild().emit("close", 0);
    await controller.admit("pesan kedua juga cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    expect(titleRequestLines(chatChild()).length).toBeLessThanOrEqual(1);
  });

  it("judul custom tidak ditimpa dan input pendek tidak memicu permintaan", async () => {
    const custom = createController({
      store: storeWithTitleSource("custom"),
      persist: async () => undefined,
    });
    await custom.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    expect(titleRequestLines(chatChild())).toHaveLength(0);

    spawned.length = 0;
    const short = createController({
      store: storeWithTitleSource("first_input"),
      persist: async () => undefined,
    });
    await short.admit("hi", selection, undefined, { traceContext });
    await settle();
    expect(titleRequestLines(chatChild())).toHaveLength(0);
  });

  it("tanpa persistGeneratedTitle tidak ada permintaan judul", async () => {
    const controller = createController({ store: storeWithTitleSource("first_input") });
    await controller.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    expect(titleRequestLines(chatChild())).toHaveLength(0);
  });

  it("balasan error tidak menulis judul", async () => {
    const persisted: string[] = [];
    const controller = createController({
      store: storeWithTitleSource("first_input"),
      persist: async (title) => {
        persisted.push(title);
      },
    });
    await controller.admit("pesan pertama yang cukup panjang", selection, undefined, {
      traceContext,
    });
    await settle();
    answerTitle(chatChild(), null);
    await settle();
    expect(persisted).toEqual([]);
  });
});
