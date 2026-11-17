import type { ZCodeSlashCommand } from "@zcode/shared";
import type { PerintahClaudeCli } from "@zcode/shared/claude-cli";

/** T-215: entri `initialize.commands` → item menu `/` yang dipakai editor. */
export function perintahClaudeKeSlashCommand(perintah: PerintahClaudeCli): ZCodeSlashCommand {
  return {
    name: perintah.nama,
    description: perintah.deskripsi,
    inputHint: `/${perintah.nama}${perintah.petunjuk ? ` ${perintah.petunjuk}` : ""}`,
    source: perintah.grup === "perintah" ? "builtin" : "custom",
  };
}
