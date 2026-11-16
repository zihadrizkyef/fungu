import { describe, expect, it } from "vitest";
import { perintahClaudeKeSlashCommand } from "./claudeCliSlashCommands.js";

describe("perintahClaudeKeSlashCommand (T-215)", () => {
  it("membuat inputHint yang bisa disisipkan ke composer", () => {
    expect(
      perintahClaudeKeSlashCommand({
        nama: "review",
        deskripsi: "Tinjau perubahan",
        petunjuk: "[file]",
        grup: "perintah",
        asal: "bawaan",
      }),
    ).toEqual({
      name: "review",
      description: "Tinjau perubahan",
      inputHint: "/review [file]",
      source: "builtin",
    });
  });

  it("menandai skill dan plugin sebagai custom", () => {
    expect(
      perintahClaudeKeSlashCommand({
        nama: "plugin:lint",
        deskripsi: "",
        petunjuk: "",
        grup: "plugin",
        asal: "plugin",
      }),
    ).toMatchObject({ source: "custom", inputHint: "/plugin:lint" });
  });
});
