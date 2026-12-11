/**
 * Fungu: satu rumus scope kanvas = Host, dipakai tata letak kanvas dan catatan
 * (docs/fungu/catatan-kanvas.md §Penyimpanan). Dulu rumus ini ditulis inline di
 * `project-sidebar/index.tsx`; dipindah ke sini supaya pencarian catatan di palet perintah
 * memakai scope yang sama tanpa menduplikasi logika `host:`/`remoteHostIdFromWorkspaceIdentity`.
 */
import { remoteHostIdFromWorkspaceIdentity } from "@/project-sidebar/contract.js";

/** `host:<id>` untuk workspace remote, `host:<identity>` untuk lokal, `local` tanpa identitas. */
export function canvasStorageScopeKey(workspaceIdentity?: string): string {
  const identity = workspaceIdentity?.trim();
  if (!identity) return "local";
  return `host:${remoteHostIdFromWorkspaceIdentity(identity) ?? identity}`;
}
