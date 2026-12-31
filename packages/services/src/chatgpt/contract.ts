/**
 * Public contract of chatgpt-service (docs/fungu/chatgpt-sebagai-model.md): Sign in with ChatGPT,
 * token ownership and model list on the desktop local Host.
 */
import { ServiceChannels } from "@zcode/shared";
import type { IChatGptService as ChatGptServiceContract } from "@zcode/shared/chatgpt";
import { createServiceDescriptor } from "#src/descriptors.js";

export type { ChatGptModel, ChatGptStatus } from "@zcode/shared/chatgpt";

export type IChatGptService = ChatGptServiceContract;

export const IChatGptService = createServiceDescriptor<IChatGptService>(ServiceChannels.ChatGpt);
