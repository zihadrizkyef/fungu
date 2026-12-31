/** Model catalog of the user's ChatGPT plan (`GET /v1/models`). */
import {
  CHATGPT_API_BASE_URL,
  CHATGPT_EFFORTS,
  type ChatGptEffort,
  type ChatGptModel,
} from "@zcode/shared/chatgpt";
import { z } from "zod";
import type { FetchLike } from "./oauth.js";

const catalogSchema = z.object({
  models: z.array(
    z.object({
      slug: z.string().min(1),
      display_name: z.string().optional(),
      description: z.string().nullish(),
      context_window: z.number().int().positive(),
      supported_reasoning_levels: z.array(z.object({ effort: z.string() })).nullish(),
      input_modalities: z.array(z.string()).nullish(),
      visibility: z.string(),
    }),
  ),
});

const isEffort = (value: string): value is ChatGptEffort =>
  (CHATGPT_EFFORTS as readonly string[]).includes(value);

export async function fetchChatGptModels(
  fetchImpl: FetchLike,
  accessToken: string,
): Promise<ChatGptModel[]> {
  const response = await fetchImpl(`${CHATGPT_API_BASE_URL}/models`, {
    headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`ChatGPT model list failed with HTTP ${response.status}`);
  return catalogSchema
    .parse(await response.json())
    .models.filter((model) => model.visibility === "list")
    .map((model) => ({
      id: model.slug,
      displayName: model.display_name ?? model.slug,
      ...(model.description ? { description: model.description } : {}),
      contextWindow: model.context_window,
      efforts: (model.supported_reasoning_levels ?? [])
        .map((level) => level.effort)
        .filter(isEffort),
      supportsImage: model.input_modalities?.includes("image") ?? false,
    }));
}
