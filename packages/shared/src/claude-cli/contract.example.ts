/**
 * claude-cli usage example: read one stream-json line and react to deltas and the turn end.
 */
import { parseClaudeLine, readClaudeStreamDelta, readClaudeTurnResult } from "./index.js";

export function exampleReadClaudeLine(line: string): string | null {
  const parsed = parseClaudeLine(line);
  if (!parsed.ok) return null;
  const delta = readClaudeStreamDelta(parsed.event.raw);
  if (delta) return delta.text;
  const result = readClaudeTurnResult(parsed.event.raw);
  return result ? `turn ended: ${result.subtype}` : null;
}
