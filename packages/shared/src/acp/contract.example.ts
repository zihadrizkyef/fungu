/**
 * acp usage example: drive `AcpClient` over an in-memory pipe (the same shape the bootstrap
 * fake-peer tests use) and send one `session/prompt` built by `acpPromptBlocks`.
 */
import { AcpClient, acpPromptBlocks } from "./index.js";

export function examplePromptLines(sessionId: string, text: string): string[] {
  const written: string[] = [];
  const client = new AcpClient({
    write: (line) => written.push(line),
    onNotification: () => {},
    onRequest: () => Promise.resolve(null),
  });
  void client.request("session/prompt", { sessionId, prompt: acpPromptBlocks(text) });
  return written;
}
