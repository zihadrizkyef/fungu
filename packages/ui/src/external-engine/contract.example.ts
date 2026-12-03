/**
 * external-engine usage example: look up an engine's capabilities before showing a control.
 */
import { externalEngineHas, isExternalEngineProvider } from "./index.js";

export function exampleShowEffortControl(providerId: string): boolean {
  return isExternalEngineProvider(providerId) && externalEngineHas(providerId, "effort");
}
