/**
 * Process-wide registry of external engines keyed by `providerId`. The v4 handlers and
 * `input-facade` ask this registry instead of comparing against a specific provider id, so a
 * new engine is added by implementing `ExternalEngine` and calling `registerExternalEngine`.
 */
import type { SessionId } from "@zcode/contracts";
import type {
  ExternalEngine,
  ExternalEngineController,
  ExternalEngineControllerDeps,
  ExternalEngineInteractionAnswer,
  ExternalEngineSelection,
} from "./contract.js";

/** Per-session view over the controllers of every registered engine. */
export interface ExternalEngineHub {
  /** The engine + controller for this selection, `undefined` for ZCode-provider selections. */
  resolve(selection: { providerId?: string } | undefined):
    | {
        engine: ExternalEngine;
        controller: ExternalEngineController;
        selection: ExternalEngineSelection;
      }
    | undefined;
  /** Concatenated catch-up blocks of all engines for a prompt about to run on the ZCode runtime. */
  runtimeCatchUp(): Promise<string | undefined>;
  ownsPendingInput(pendingInputId: string): boolean;
  discardPendingInput(pendingInputId: string, reason?: string): Promise<boolean>;
  close(): Promise<void>;
}

const engines = new Map<string, ExternalEngine>();

/** Idempotent for the same engine object; a different engine under the same id is a bug. */
export function registerExternalEngine(engine: ExternalEngine): void {
  const existing = engines.get(engine.providerId);
  if (existing === engine) return;
  if (existing) {
    throw new Error(`External engine already registered for provider "${engine.providerId}"`);
  }
  engines.set(engine.providerId, engine);
}

export function getExternalEngine(providerId: string | undefined): ExternalEngine | undefined {
  return providerId === undefined ? undefined : engines.get(providerId);
}

export function isExternalEngineProvider(providerId: string | undefined): boolean {
  return getExternalEngine(providerId) !== undefined;
}

/** Engine yang menulis pesan dengan `info.agent` itu; `undefined` untuk agen ZCode biasa. */
export function externalEngineForAgent(agentName: string | undefined): ExternalEngine | undefined {
  if (agentName === undefined) return undefined;
  for (const engine of engines.values()) {
    if (engine.agentName === agentName) return engine;
  }
  return undefined;
}

/** Label tampilan engine untuk `info.agent` itu, mis. `Claude`; `undefined` bila bukan engine terdaftar. */
export function externalEngineLabelForAgent(agentName: string | undefined): string | undefined {
  return externalEngineForAgent(agentName)?.agentLabel;
}

/** v4 `resolveInteraction`: `true` when some engine owns the interaction and took the answer. */
export function resolveExternalEngineInteraction(
  interactionId: string,
  answer: ExternalEngineInteractionAnswer,
): boolean {
  for (const engine of engines.values()) {
    if (engine.resolveInteraction(interactionId, answer)) return true;
  }
  return false;
}

/** v4 `stop`: `true` when an engine owns the session's turn and was asked to stop. */
export function stopExternalEngineTurn(sessionId: SessionId): boolean {
  for (const engine of engines.values()) {
    if (engine.stopTurn(sessionId)) return true;
  }
  return false;
}

/** v4 `switchCollaborationMode`: `true` when an engine has a live process for the session. */
export function syncExternalEngineLivePermissionMode(sessionId: SessionId, mode: string): boolean {
  let synced = false;
  for (const engine of engines.values()) {
    if (engine.syncLivePermissionMode(sessionId, mode)) synced = true;
  }
  return synced;
}

/** One hub per session: builds a controller per registered engine. */
export function createExternalEngineHub(deps: ExternalEngineControllerDeps): ExternalEngineHub {
  const controllers = new Map(
    [...engines.values()].map((engine) => [engine.providerId, engine.createController(deps)] as const),
  );
  return {
    resolve: (selection) => {
      const engine = getExternalEngine(selection?.providerId);
      const controller = engine ? controllers.get(engine.providerId) : undefined;
      if (!engine || !controller || !controller.handles(selection)) return undefined;
      return { engine, controller, selection };
    },
    runtimeCatchUp: async () => {
      const blocks: string[] = [];
      for (const controller of controllers.values()) {
        const block = await controller.runtimeCatchUp();
        if (block) blocks.push(block);
      }
      return blocks.length > 0 ? blocks.join("") : undefined;
    },
    ownsPendingInput: (pendingInputId) =>
      [...controllers.values()].some((controller) => controller.ownsPendingInput(pendingInputId)),
    discardPendingInput: async (pendingInputId, reason) => {
      for (const controller of controllers.values()) {
        if (controller.ownsPendingInput(pendingInputId)) {
          return controller.discardPendingInput(pendingInputId, reason);
        }
      }
      return false;
    },
    close: async () => {
      for (const controller of controllers.values()) {
        await controller.close();
      }
    },
  };
}
