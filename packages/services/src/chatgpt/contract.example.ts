/** chatgpt-service usage example: the renderer opens the URL, the Host keeps the tokens. */
import type { ChatGptStatus, IChatGptService } from "./contract.js";

export async function exampleLogin(
  service: IChatGptService,
  openExternal: (url: string) => void,
): Promise<ChatGptStatus> {
  const { loginId, url } = await service.beginLogin();
  openExternal(url);
  return service.waitForLogin(loginId);
}
