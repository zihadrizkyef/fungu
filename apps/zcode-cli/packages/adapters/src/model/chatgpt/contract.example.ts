/** chatgpt-adapter usage example: wrap the network fetch used by the OpenAI Responses provider. */
import { createChatGptFetch } from "./contract.js";

export function exampleChatGptFetch(network: typeof globalThis.fetch): typeof globalThis.fetch {
  return createChatGptFetch(network);
}
