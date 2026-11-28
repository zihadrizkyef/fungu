/**
 * auto-retry usage example: classify a failed turn and drive the retry controller.
 */
import { AUTO_RETRY_MAX_ATTEMPTS, isAutoRetryableError } from "./index.js";
import type { AutoRetryFailedTurnInput } from "./index.js";

export function exampleAutoRetryInput(): AutoRetryFailedTurnInput {
  const error = { code: "3008", message: "user concurrency limit exceeded" };
  return {
    sessionId: "sess_example",
    error,
    enabled: isAutoRetryableError(error),
    phase: "error",
    canStop: false,
    apiRetryPending: false,
    queueLength: 0,
    turnRetryable: true,
    retry: async () => AUTO_RETRY_MAX_ATTEMPTS > 0,
  };
}
