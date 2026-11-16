/**
 * Standard usage: feed stdout chunks from `claude -p --output-format stream-json`,
 * then handle each event by its `kind`.
 */
import { LineSplitter, parseLine, type ClaudeEvent } from "./index.js";

export function exampleParseChunk(splitter: LineSplitter, chunk: string): ClaudeEvent[] {
  const events: ClaudeEvent[] = [];
  for (const line of splitter.push(chunk)) {
    const result = parseLine(line);
    if (result.ok) events.push(result.event);
  }
  return events;
}
