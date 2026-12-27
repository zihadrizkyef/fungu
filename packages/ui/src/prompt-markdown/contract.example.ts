/** Contoh pemakaian: isi blok kode dirender apa adanya, sisanya boleh diolah lagi. */
import type { PromptBlock } from "./contract.js";

export function exampleLiteralText(blocks: readonly PromptBlock[]): string[] {
  return blocks.flatMap((block) => (block.type === "code" ? [block.content] : []));
}
