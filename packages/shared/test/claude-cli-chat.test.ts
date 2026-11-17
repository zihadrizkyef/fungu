// Bagian murni runtime chat Claude (T-209): argumen, baris stdin, env, potongan teks, penanda giliran.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ambilPotonganChatClaude,
  bacaHasilGiliranChat,
  barisGalatKontrolClaude,
  barisHasilAlatClaude,
  barisInterruptChat,
  barisJawabanIzinClaude,
  barisJawabanElicitasiClaude,
  barisPesanUserChat,
  barisPesanUserDenganLampiran,
  bersihkanEnvChat,
  klasifikasiGalatChatClaude,
  parseLine,
  susunArgumenChatClaude,
} from "../src/claude-cli/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const baca = (nama: string): string[] =>
  readFileSync(join(here, "fixtures", "claude-cli", nama), "utf8")
    .split("\n")
    .filter((b) => b.trim() !== "");

const objekDari = (baris: string): Record<string, unknown> => {
  const hasil = parseLine(baris);
  if (!hasil.ok) throw new Error("fixture tidak terbaca");
  return hasil.event.raw;
};

describe("susunArgumenChatClaude", () => {
  it("memakai stream-json dua arah dan partial messages, tanpa --bare", () => {
    const args = susunArgumenChatClaude();
    expect(args).toEqual([
      "-p",
      "--output-format",
      "stream-json",
      "--input-format",
      "stream-json",
      "--verbose",
      "--include-partial-messages",
      "--forward-subagent-text",
      "--permission-prompt-tool",
      "stdio",
    ]);
    expect(args).not.toContain("--bare");
  });

  it("menambah --resume, --model, dan --effort bila diisi", () => {
    const args = susunArgumenChatClaude({
      lanjutDari: "sesi-abc",
      model: "opus",
      effort: "high",
    });
    expect(args.slice(-6)).toEqual(["--resume", "sesi-abc", "--model", "opus", "--effort", "high"]);
  });

  it("menambah --fork-session hanya bila chat hasil fork membawa id induk (T-234)", () => {
    const args = susunArgumenChatClaude({
      lanjutDari: "sesi-induk",
      forkDariInduk: true,
    });
    expect(args).toContain("--fork-session");
    expect(args.slice(-3)).toEqual(["--resume", "sesi-induk", "--fork-session"]);

    expect(susunArgumenChatClaude({ forkDariInduk: true })).not.toContain("--fork-session");
    expect(susunArgumenChatClaude({ lanjutDari: "sesi-abc" })).not.toContain("--fork-session");
  });

  it("menambah --permission-mode bila diisi", () => {
    expect(susunArgumenChatClaude({ permissionMode: "plan" })).toContain("--permission-mode");
    expect(susunArgumenChatClaude({ permissionMode: "plan" })).toContain("plan");
  });

  it("melewati opsi kosong", () => {
    expect(susunArgumenChatClaude({ model: null, effort: "", lanjutDari: null })).not.toContain(
      "--model",
    );
  });
});

describe("barisJawabanIzinClaude", () => {
  it("mengulang request_id dan mengizinkan alat", () => {
    const obj = JSON.parse(barisJawabanIzinClaude("req-1", { behavior: "allow" }));
    expect(obj).toEqual({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: "req-1",
        response: { behavior: "allow" },
      },
    });
  });

  it("menolak dengan pesan bawaan dan menyertakan saran izin", () => {
    const obj = JSON.parse(
      barisJawabanIzinClaude("req-2", {
        behavior: "deny",
        updatedPermissions: [{ type: "addRules" }],
      }),
    );
    expect(obj.response.response.behavior).toBe("deny");
    expect(obj.response.response.message).toContain("tidak mengizinkan");
    expect(obj.response.response.updatedPermissions).toEqual([{ type: "addRules" }]);
  });

  it("membuat balasan galat untuk permintaan kontrol yang tidak dikenal", () => {
    const obj = JSON.parse(barisGalatKontrolClaude("req-3", "tidak didukung"));
    expect(obj.response).toMatchObject({ subtype: "error", request_id: "req-3" });
  });
});

describe("barisPesanUserDenganLampiran", () => {
  it("mengirim gambar base64 sebagai blok image", () => {
    const obj = JSON.parse(
      barisPesanUserDenganLampiran("lihat ini", [
        { type: "image", mimeType: "image/png", content: "data:image/png;base64,QUJD" },
      ]),
    );
    expect(obj.message.content[0]).toEqual({ type: "text", text: "lihat ini" });
    expect(obj.message.content[1]).toEqual({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: "QUJD" },
    });
  });

  it("menjadi rujukan teks untuk berkas bukan gambar", () => {
    const obj = JSON.parse(
      barisPesanUserDenganLampiran("baca", [{ type: "file", filename: "catatan.txt" }]),
    );
    expect(obj.message.content[1]).toEqual({ type: "text", text: "[Lampiran: catatan.txt]" });
  });
});

describe("barisHasilAlatClaude", () => {
  it("mengirim jawaban user sebagai tool_result", () => {
    const obj = JSON.parse(barisHasilAlatClaude("toolu_1", "jawaban"));
    expect(obj).toEqual({
      type: "user",
      message: {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "toolu_1", content: "jawaban" }],
      },
    });
  });
});

describe("barisJawabanElicitasiClaude", () => {
  it("mengirim jawaban allow dengan content", () => {
    const obj = JSON.parse(barisJawabanElicitasiClaude("req-elisitasi", { nama: "Fungu" }));
    expect(obj.response).toMatchObject({
      subtype: "success",
      request_id: "req-elisitasi",
      response: { behavior: "allow", content: { nama: "Fungu" } },
    });
  });
});

describe("klasifikasiGalatChatClaude", () => {
  it("mengenali login kedaluwarsa", () => {
    const hasil = klasifikasiGalatChatClaude(
      "Failed to authenticate: OAuth session expired and could not be refreshed",
    );
    expect(hasil.kode).toBe("fungu.claude.loginExpired");
    expect(hasil.pesan).toContain("login ulang");
  });

  it("mengenali CLI tidak ditemukan", () => {
    expect(klasifikasiGalatChatClaude("spawn claude ENOENT").kode).toBe("fungu.claude.cliNotFound");
  });

  it("mengenali proses mati", () => {
    expect(klasifikasiGalatChatClaude("kode keluar 1").kode).toBe("fungu.claude.processDied");
  });

  it("memakai pesan asli untuk galat lain", () => {
    expect(klasifikasiGalatChatClaude("Ada masalah").kode).toBe("fungu.claude.generic");
    expect(klasifikasiGalatChatClaude("Ada masalah").pesan).toContain("Ada masalah");
  });
});

describe("barisPesanUserChat", () => {
  it("satu baris JSON yang bisa dibaca kembali, dengan teks utuh", () => {
    const isi = 'halo "dunia"\nbaris dua';
    const baris = barisPesanUserChat(isi);
    expect(baris.endsWith("\n")).toBe(true);
    expect(baris.split("\n").filter((b) => b !== "")).toHaveLength(1);
    const obj = JSON.parse(baris) as { type: string; message: { role: string; content: string } };
    expect(obj.type).toBe("user");
    expect(obj.message).toEqual({ role: "user", content: isi });
  });
});

describe("barisInterruptChat", () => {
  it("permintaan control interrupt dengan id yang diberikan", () => {
    const obj = JSON.parse(barisInterruptChat("id-1")) as Record<string, unknown>;
    expect(obj).toEqual({
      type: "control_request",
      request_id: "id-1",
      request: { subtype: "interrupt" },
    });
  });
});

describe("bersihkanEnvChat", () => {
  it("membuang CLAUDE_CODE_*, CLAUDECODE, dan kunci API; sisanya dibiarkan", () => {
    const bersih = bersihkanEnvChat({
      PATH: "C:\\bin",
      HOME: "C:\\Users\\x",
      CLAUDE_CODE_ENTRYPOINT: "desktop",
      claude_code_sse_port: "1",
      CLAUDECODE: "1",
      ANTHROPIC_API_KEY: "jangan-dipakai",
      ANTHROPIC_AUTH_TOKEN: "jangan-dipakai",
      ANTHROPIC_BASE_URL: "biarkan",
      KOSONG: undefined,
    });
    expect(bersih).toEqual({
      PATH: "C:\\bin",
      HOME: "C:\\Users\\x",
      ANTHROPIC_BASE_URL: "biarkan",
    });
  });
});

describe("ambilPotonganChatClaude", () => {
  it("teks dari text_delta (halo-sederhana)", () => {
    const potongan = baca("halo-sederhana.ndjson")
      .map((b) => ambilPotonganChatClaude(objekDari(b)))
      .filter((p) => p !== null);
    expect(potongan.length).toBeGreaterThan(0);
    expect(potongan.every((p) => p?.jenis === "teks")).toBe(true);
  });

  it("thinking dari thinking_delta, tapi signature_delta dan input_json_delta diabaikan (baca-berkas-tool)", () => {
    const potongan = baca("baca-berkas-tool.ndjson")
      .map((b) => ambilPotonganChatClaude(objekDari(b)))
      .filter((p) => p !== null);
    expect(potongan.some((p) => p?.jenis === "thinking")).toBe(true);
    expect(potongan.every((p) => p?.jenis === "teks" || p?.jenis === "thinking")).toBe(true);
  });

  it("baris non-stream dan delta tanpa teks mengembalikan null", () => {
    expect(ambilPotonganChatClaude({ type: "assistant" })).toBeNull();
    expect(
      ambilPotonganChatClaude({
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: "{" },
        },
      }),
    ).toBeNull();
  });
});

describe("bacaHasilGiliranChat", () => {
  it("result sukses dari fixture: sukses dan alasan berhenti end_turn", () => {
    const result = baca("halo-sederhana.ndjson")
      .map(objekDari)
      .find((o) => o.type === "result");
    const hasil = bacaHasilGiliranChat(result ?? {});
    expect(hasil).toMatchObject({
      sukses: true,
      subtype: "success",
      alasanBerhenti: "end_turn",
      galat: null,
    });
  });

  it("mengurai usage token dari result", () => {
    const hasil = bacaHasilGiliranChat({
      type: "result",
      subtype: "success",
      is_error: false,
      usage: {
        input_tokens: 120,
        output_tokens: 30,
        cache_read_input_tokens: 8,
        cache_creation_input_tokens: 2,
      },
    });
    expect(hasil?.usage).toEqual({
      inputTokens: 120,
      outputTokens: 30,
      cacheReadTokens: 8,
      cacheWriteTokens: 2,
    });
  });

  it("result dengan is_error: tidak sukses, galat dipotong 500 karakter", () => {
    const hasil = bacaHasilGiliranChat({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      result: "x".repeat(900),
    });
    expect(hasil?.sukses).toBe(false);
    expect(hasil?.galat).toHaveLength(500);
  });

  it("baris bukan result (termasuk system sesudahnya) tidak menutup giliran", () => {
    expect(bacaHasilGiliranChat({ type: "system", subtype: "post_turn_summary" })).toBeNull();
    expect(bacaHasilGiliranChat({ type: "assistant" })).toBeNull();
  });
});
