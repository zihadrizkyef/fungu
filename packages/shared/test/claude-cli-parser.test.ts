// Parser stream-json Claude CLI (T-205). Fixture = output nyata `claude` 2.1.325 (sesuai sdk 0.3.325), nama pengguna dan ID lokal sudah diganti.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { StringDecoder } from "node:string_decoder";
import { describe, expect, it } from "vitest";
import { LineSplitter, parseLine } from "../src/claude-cli/parser.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixture = (name: string) => readFileSync(join(here, "fixtures", "claude-cli", name), "utf8");

/** Parse every line of a fixture and keep the event kinds, failing on any line that does not parse. */
function eventsOf(name: string) {
  const splitter = new LineSplitter();
  const lines = [...splitter.push(fixture(name)), splitter.rest()].filter(
    (line): line is string => line !== null,
  );
  return lines.map((line) => {
    const result = parseLine(line);
    if (!result.ok) throw new Error(`baris tidak terbaca: ${line.slice(0, 80)}`);
    return result.event;
  });
}

function kindsOf(name: string): string[] {
  return eventsOf(name).map((event) => event.kind);
}

describe("parseLine", () => {
  it("menolak baris kosong, bukan JSON, dan JSON yang bukan objek", () => {
    for (const line of ["", "   ", "{rusak", "[1,2]", "42", '"teks"', "null"]) {
      expect(parseLine(line).ok).toBe(false);
    }
  });

  it("menyimpan objek mentah apa adanya", () => {
    const result = parseLine('{"type":"rate_limit_event","x":1}');
    expect(result.ok && result.event.raw).toEqual({ type: "rate_limit_event", x: 1 });
  });

  it("system/init membawa model dan session_id", () => {
    const result = parseLine(
      '{"type":"system","subtype":"init","model":"claude-haiku-5-5","session_id":"s-1"}',
    );
    expect(result).toMatchObject({
      ok: true,
      event: { kind: "system", model: "claude-haiku-5-5", sessionId: "s-1", parentToolId: null },
    });
  });

  it("model hanya diambil dari system/init", () => {
    const result = parseLine('{"type":"system","subtype":"status","model":"x"}');
    expect(result.ok && result.event.model).toBeNull();
  });

  it("parent_tool_use_id dari subagent dibawa ke parentToolId", () => {
    const result = parseLine(
      '{"type":"stream_event","parent_tool_use_id":"toolu_1","event":{"type":"message_start"}}',
    );
    expect(result).toMatchObject({ ok: true, event: { kind: "stream", parentToolId: "toolu_1" } });
  });

  it("string kosong tidak dihitung sebagai id", () => {
    const result = parseLine('{"type":"system","session_id":"","parent_tool_use_id":""}');
    expect(result).toMatchObject({ ok: true, event: { sessionId: null, parentToolId: null } });
  });

  it("assistant: tool_use mengalahkan text, text mengalahkan thinking", () => {
    const kindOf = (type: string, content: unknown[]) => {
      const result = parseLine(JSON.stringify({ type, message: { content } }));
      return result.ok ? result.event.kind : "gagal";
    };
    expect(kindOf("assistant", [{ type: "thinking" }, { type: "tool_use" }])).toBe("tool_use");
    expect(kindOf("assistant", [{ type: "thinking" }, { type: "text" }])).toBe("text");
    expect(kindOf("assistant", [{ type: "redacted_thinking" }])).toBe("thinking");
    expect(kindOf("assistant", [])).toBe("text");
  });

  it("user: tool_result, injeksi CLI (blok isi), dan ketikan user (string)", () => {
    const kindOf = (content: unknown) => {
      const result = parseLine(JSON.stringify({ type: "user", message: { content } }));
      return result.ok ? result.event.kind : "gagal";
    };
    expect(kindOf([{ type: "tool_result", tool_use_id: "t" }])).toBe("tool_result");
    expect(kindOf([{ type: "text", text: "isi skill" }])).toBe("injected");
    expect(kindOf("halo")).toBe("user_message");
  });

  it("tipe yang belum dikenal jadi other, tidak dibuang", () => {
    const result = parseLine('{"type":"sesuatu_baru","payload":{"a":1}}');
    expect(result).toMatchObject({ ok: true, event: { kind: "other" } });
  });
});

describe("LineSplitter", () => {
  it("menahan potongan baris sampai \\n datang", () => {
    const s = new LineSplitter();
    expect(s.push('{"a":')).toEqual([]);
    expect(s.push('1}\n{"b"')).toEqual(['{"a":1}']);
    expect(s.push(":2}\n")).toEqual(['{"b":2}']);
    expect(s.rest()).toBeNull();
  });

  it("menerima \\r\\n dan membuang baris kosong", () => {
    const s = new LineSplitter();
    expect(s.push('{"a":1}\r\n\r\n   \n{"b":2}\r\n')).toEqual(['{"a":1}', '{"b":2}']);
  });

  it("rest() mengembalikan baris tanpa \\n di akhir aliran", () => {
    const s = new LineSplitter();
    s.push('{"a":1}\n{"sisa":true}');
    expect(s.rest()).toBe('{"sisa":true}');
    expect(s.rest()).toBeNull();
  });

  it("aman untuk karakter multi-byte yang terpotong antar potongan (dengan StringDecoder)", () => {
    const bytes = Buffer.from('{"teks":"kucing 🐱 halo"}\n', "utf8");
    const cut = bytes.indexOf(0xf0) + 2; // di tengah emoji 4-byte
    const decoder = new StringDecoder("utf8");
    const s = new LineSplitter();
    const lines = [
      ...s.push(decoder.write(bytes.subarray(0, cut))),
      ...s.push(decoder.write(bytes.subarray(cut))),
    ];
    expect(lines).toEqual(['{"teks":"kucing 🐱 halo"}']);
  });
});

describe("fixture nyata claude 2.1.325", () => {
  it("halo sederhana: init, stream teks, assistant, kuota, hasil", () => {
    const kinds = kindsOf("halo-sederhana.ndjson");
    expect(kinds).toContain("system");
    expect(kinds.filter((k) => k === "stream").length).toBeGreaterThan(0);
    expect(kinds).toContain("text");
    expect(kinds).toContain("quota");
    expect(kinds.at(-1)).toBe("result");
  });

  it("halo sederhana: model dan session_id dari init, hasil sukses", () => {
    const events = eventsOf("halo-sederhana.ndjson");
    const init = events.find((e) => e.kind === "system" && e.raw.subtype === "init");
    expect(init?.model).toBe("claude-haiku-5-5");
    expect(init?.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    const result = events.at(-1)!;
    expect(result.raw).toMatchObject({ type: "result", subtype: "success", is_error: false });
  });

  it("baca berkas dengan tool: thinking, tool_use, tool_result, teks akhir", () => {
    const kinds = kindsOf("baca-berkas-tool.ndjson");
    expect(kinds).toContain("thinking");
    expect(kinds.filter((k) => k === "tool_use")).toHaveLength(1);
    expect(kinds.filter((k) => k === "tool_result")).toHaveLength(1);
    expect(kinds).toContain("text");
    // Baris `system` (task_summary) masih muncul setelah `result`, jadi tidak diuji sebagai baris terakhir.
    expect(kinds).toContain("result");
  });

  it("semua baris fixture terbaca, dan tidak ada tipe yang jatuh ke other", () => {
    for (const name of ["halo-sederhana.ndjson", "baca-berkas-tool.ndjson"]) {
      const kinds = kindsOf(name);
      expect(kinds.length).toBeGreaterThan(10);
      expect(kinds).not.toContain("other");
      expect(kinds).not.toContain("error");
    }
  });
});
