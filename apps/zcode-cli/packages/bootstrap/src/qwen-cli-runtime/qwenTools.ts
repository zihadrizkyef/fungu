/**
 * Pemetaan murni tool call ACP Qwen ke nama tool dan bentuk input yang sudah dirender UI Fungu
 * (`Read`, `Write`, `Edit`, `Bash`, ...; kolom "Tool Fungu" tabel Q8 di docs/fungu/qwen-cli-tasks.md).
 * Meniru struktur `opencode-acp-runtime/opencodeTools.ts`, tetapi identitas tool Qwen berasal dari
 * `_meta.toolName` (probe Q0 — bukan field `name` top-level seperti opencode) dengan fallback
 * `kind` (KIND_MAP read/execute/...), dan path di `rawInput` Qwen sudah absolut sehingga TIDAK
 * dinormalkan ulang terhadap cwd (beda dari opencode yang mengirim path relatif).
 *
 * Tool di luar tabel — termasuk MCP (`_meta.provenance:"mcp"`), namanya bebas dan tidak bentrok
 * dengan baris builtin — jatuh ke baris generik: nama dari `title` ACP, `rawInput` apa adanya,
 * readOnly `false`. `readOnly` ditentukan per baris tabel (bukan dari nama tool hasil pemetaan), jadi
 * baris generik yang kebetulan berjudul "Read..." tetap diperlakukan sebagai bukan read-only.
 */
import type { AcpToolInfo, AcpToolMapping } from "../acp-engine/index.js";
import { ASK_USER_QUESTION_TOOL_NAME } from "../external-engine/index.js";

type Raw = Record<string, unknown>;

/** Satu baris tabel Q8: nama tool Fungu, tingkat akses, dan transformasi input. */
interface QwenToolSpec {
  tool: string;
  readOnly: boolean;
  input(raw: Raw): Raw;
}

/** Mengambil kunci `rawInput` apa adanya, hanya bila benar-benar hadir. */
function copyKeys(raw: Raw, keys: readonly string[]): Raw {
  const out: Raw = {};
  for (const key of keys) {
    if (raw[key] !== undefined) out[key] = raw[key];
  }
  return out;
}

/** Mengganti nama satu kunci input Qwen ke nama yang dibaca baris tool Fungu. */
function renameKey(raw: Raw, from: string, to: string): Raw {
  return raw[from] !== undefined ? { [to]: raw[from] } : {};
}

/**
 * Tabel Q8, kunci = `_meta.toolName` (lowercase persis seperti dikirim qwen 0.29.8,
 * `packages/core/src/tools/tool-names.ts`).
 */
const QWEN_TOOL_SPECS: Readonly<Record<string, QwenToolSpec>> = {
  read_file: {
    tool: "Read",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["file_path", "offset", "limit"]),
  },
  write_file: {
    tool: "Write",
    readOnly: false,
    input: (raw) => copyKeys(raw, ["file_path", "content"]),
  },
  edit: {
    tool: "Edit",
    readOnly: false,
    input: (raw) => copyKeys(raw, ["file_path", "old_string", "new_string", "replace_all"]),
  },
  run_shell_command: {
    tool: "Bash",
    readOnly: false,
    // Baris Bash Fungu membaca `run_in_background`; Qwen mengirim `is_background`. `directory`
    // sengaja tidak dibawa: cwd perintah milik sesi Fungu, bukan per tool (tabel Q8).
    input: (raw) => ({
      ...copyKeys(raw, ["command", "description", "timeout"]),
      ...renameKey(raw, "is_background", "run_in_background"),
    }),
  },
  glob: {
    tool: "Glob",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["pattern", "path"]),
  },
  grep_search: {
    tool: "Grep",
    readOnly: true,
    // Baris Grep Fungu membaca `head_limit`; Qwen mengirim `limit`.
    input: (raw) => ({
      ...copyKeys(raw, ["pattern", "path", "glob"]),
      ...renameKey(raw, "limit", "head_limit"),
    }),
  },
  // `LS` mengikuti nama yang sudah dipakai `opencodeTools.ts` untuk tool setara (list);
  // `ignore` Qwen tidak punya padanan di baris LS Fungu.
  list_directory: {
    tool: "LS",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["path"]),
  },
  web_fetch: {
    tool: "WebFetch",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["url", "prompt"]),
  },
  web_search: {
    tool: "WebSearch",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["query"]),
  },
  // Item todo Qwen `{id, content, status: pending|in_progress|completed, priority}` sudah bisa
  // dibaca adapter plan UI (`shared/tool-plan-adapter.ts` membaca `content`+`status` dari
  // koleksi `todos`) — diteruskan apa adanya tanpa transformasi.
  todo_write: {
    tool: "TodoWrite",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["todos"]),
  },
  // Kartu subagent UI mengenali nama `Agent` (family "agent"); progres anak
  // (`_meta.subagentProgress`) disaring di `qwenStream.qwenToolInfo`, tidak pernah jadi tool baru.
  agent: {
    tool: "Agent",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["description", "prompt", "subagent_type", "model"]),
  },
  skill: {
    tool: "Skill",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["skill", "args"]),
  },
  exit_plan_mode: {
    tool: "ExitPlanMode",
    readOnly: true,
    input: (raw) => copyKeys(raw, ["plan"]),
  },
  // Kartu pertanyaan: izin `ask_user_question` tiba sebagai `session/request_permission` dengan
  // `_meta.qwenInteractionKind:"user_question"` + `rawInput.questions` (bentuk pertanyaan sama
  // dengan `AskUserQuestion` Fungu). Nama hasil pemetaan membuat proyeksi v4 menampilkan kartu
  // pertanyaan (ElicitationDialog), bukan kartu izin — docs/fungu/qwen-cli.md §Izin.
  ask_user_question: {
    tool: ASK_USER_QUESTION_TOOL_NAME,
    readOnly: true,
    input: (raw) => copyKeys(raw, ["questions"]),
  },
};

/**
 * Fallback bila `_meta.toolName` absen: `kind` ACP (KIND_MAP qwen: read/edit/execute/search/
 * fetch/...). Input diteruskan apa adanya karena bentuk pastinya per kind tidak dijamin;
 * kind di luar daftar ini (delete/move/think/other) jatuh ke baris generik.
 */
const KIND_FALLBACK: Readonly<Record<string, { tool: string; readOnly: boolean }>> = {
  read: { tool: "Read", readOnly: true },
  edit: { tool: "Edit", readOnly: false },
  execute: { tool: "Bash", readOnly: false },
  search: { tool: "Grep", readOnly: true },
  fetch: { tool: "WebFetch", readOnly: true },
};

/** Baris tool generik (tabel Q8 baris terakhir): nama dari `title` ACP, input apa adanya. */
function genericMapping(info: AcpToolInfo): AcpToolMapping {
  const tool =
    (info.title ?? "").trim() || (info.name ?? "").trim() || (info.kind ?? "").trim() || "tool";
  return { tool, input: { ...(info.rawInput ?? {}) }, readOnly: false };
}

/** Nama tool Fungu + input ternormalkan + readOnly untuk satu tool call ACP Qwen. */
export function normalizeQwenTool(info: AcpToolInfo): AcpToolMapping {
  const raw = info.rawInput ?? {};
  const name = (info.name ?? "").trim().toLowerCase();

  const spec = name !== "" ? QWEN_TOOL_SPECS[name] : undefined;
  if (spec) {
    return { tool: spec.tool, input: spec.input(raw), readOnly: spec.readOnly };
  }

  if (name === "") {
    const kind = (info.kind ?? "").trim().toLowerCase();
    const fallback = KIND_FALLBACK[kind];
    if (fallback) {
      return { tool: fallback.tool, input: { ...raw }, readOnly: fallback.readOnly };
    }
  }

  return genericMapping(info);
}
