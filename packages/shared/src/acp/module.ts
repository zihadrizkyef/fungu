/**
 * acp module manifest (architecture-governance managed module).
 * Layer: adapters (hanya timer timeout request; tanpa proses/file/jaringan — owner yang
 * menyuplai `write` dan `push`). Keep `requires` in sync with architecture-policy.yaml.
 */
export const acpModule = {
  id: "acp",
  requires: [],
  provides: ["acp"],
  publicEntrypoints: ["index.ts", "contract.ts"],
} as const;
