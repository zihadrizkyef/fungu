import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { PERINTAH_BAWAAN_BOLEH, uraiBarisPerintahClaude } from "../src/claude-cli/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const inisialisasi = readFileSync(
  join(here, "fixtures", "claude-cli", "initialize-2.1.325.ndjson"),
  "utf8",
)
  .split("\n")
  .find((baris) => baris.trim() !== "")!;

describe("uraiBarisPerintahClaude (T-215)", () => {
  it("mengurai commands dari fixture initialize nyata", () => {
    const hasil = uraiBarisPerintahClaude(inisialisasi);
    expect(hasil).not.toBeNull();
    expect(hasil!.some((p) => p.nama === "claude-design")).toBe(true);
    expect(hasil!.find((p) => p.nama === "create-icon")).toMatchObject({ grup: "skill" });
  });

  it("menolak perintah bawaan yang tidak aman di mode -p", () => {
    const baris = JSON.stringify({
      type: "control_response",
      response: {
        request_id: "fungu-daftar-model",
        response: {
          commands: [
            { name: "compact", builtin: true, description: "Aman" },
            { name: "login", builtin: true, description: "Butuh layar interaktif" },
            { name: "plugin:review", description: "Plugin" },
          ],
        },
      },
    });
    const hasil = uraiBarisPerintahClaude(baris)!;
    expect(hasil.map((p) => p.nama)).toEqual(["compact", "plugin:review"]);
    expect(hasil[1]).toMatchObject({ grup: "plugin", asal: "plugin" });
    expect(PERINTAH_BAWAAN_BOLEH).toContain("compact");
    expect(PERINTAH_BAWAAN_BOLEH).not.toContain("login");
  });

  it("mengabaikan id permintaan lain dan baris bukan initialize", () => {
    expect(
      uraiBarisPerintahClaude(
        JSON.stringify({
          type: "control_response",
          response: { request_id: "lain", response: { commands: [] } },
        }),
      ),
    ).toBeNull();
    expect(uraiBarisPerintahClaude('{"type":"assistant"}')).toBeNull();
  });
});
