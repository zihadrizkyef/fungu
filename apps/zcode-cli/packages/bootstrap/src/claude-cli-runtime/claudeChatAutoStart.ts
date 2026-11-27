/**
 * Steer delivery tracking for CLI auto-started turns (docs/claude-subscription.md §7).
 *
 * A steered stdin write is either merged into the running turn (the CLI echoes it mid-turn)
 * or starts a new turn after the current one ends. The queue drain waits for `quiesced` so
 * the drained prompt's stdin write can never race a CLI auto-started steer turn.
 */
import { SessionEventType, type Logger, type MessageId } from "@zcode/contracts";
import type { ClaudeEventKind } from "@zcode/shared/claude-cli";
import { CLAUDE_CLI_PROVIDER_ID } from "@zcode/shared/claude-cli";
import type { ActiveTurn, SteeredWrite } from "./claudeChatTurn.js";

export const LOG_MODULE = "bootstrap.claude_cli_runtime";

/** How long to keep waiting for delivery after a turn ended before assuming "merged". */
export const STEER_DELIVERY_GRACE_MS = 1_500;

export interface AutoStartPort {
  turnActive(): boolean;
  turnNumber(): number;
  model(): string | null;
  effort(): string | null;
  readonly logger?: Logger;
  emit(turn: ActiveTurn, type: SessionEventType, payload: unknown): void;
  /** Creates and registers a tracked turn; the session owns turn bookkeeping. */
  beginTurn(userMessageId: MessageId | null): ActiveTurn;
  /** Called whenever the steer queue or the turn state changed. */
  onSteerStateChanged(): void;
}

export class SteerDeliveryBook {
  private readonly writes: SteeredWrite[] = [];

  constructor(private readonly port: AutoStartPort) {}

  get pendingCount(): number {
    return this.writes.length;
  }

  get writesBeforeEnd(): number {
    return this.writes.length;
  }

  push(write: SteeredWrite): void {
    this.writes.push(write);
    this.port.onSteerStateChanged();
  }

  /** Drops steers written before the turn ended (they merged into it). */
  dropMerged(count: number): void {
    this.writes.splice(0, count);
  }

  clear(): void {
    this.writes.length = 0;
  }

  /**
   * Typed-user echo: the CLI confirms reading one steered write. Mid-turn it was merged into
   * the running turn; with no turn it anchors a new one.
   */
  consumeEcho(): void {
    const steer = this.writes.shift();
    if (!steer) return;
    if (this.port.turnActive()) {
      this.port.onSteerStateChanged();
      return;
    }
    this.anchorSteeredTurn(steer);
    this.port.onSteerStateChanged();
  }

  /**
   * Model output with no tracked turn: the CLI auto-started a turn for a steered write
   * (anchor it) or we lost the anchor — synthesize so the output is not dropped.
   */
  anchorFromStream(): ActiveTurn {
    const steer = this.writes.shift();
    const turn = steer ? this.anchorSteeredTurn(steer) : this.anchorFallbackTurn();
    this.port.onSteerStateChanged();
    return turn;
  }

  /** Kinds that only the main model loop produce; they imply a CLI-started turn. */
  isModelOutputKind(kind: ClaudeEventKind): boolean {
    return kind === "stream" || kind === "tool_use" || kind === "text" || kind === "thinking";
  }

  /** The CLI started a new turn for a steered write; anchor the projection at that message. */
  private anchorSteeredTurn(steer: SteeredWrite): ActiveTurn {
    const turn = this.port.beginTurn(steer.messageId);
    if (this.port.model()) {
      this.port.emit(turn, SessionEventType.ModelSelected, {
        modelSelection: {
          providerId: CLAUDE_CLI_PROVIDER_ID,
          modelId: this.port.model(),
          ...(this.port.effort() ? { options: { reasoningLevel: this.port.effort() } } : {}),
        },
      });
    }
    this.port.emit(turn, SessionEventType.TurnStarted, {
      input: steer.text,
      messageId: turn.userMessageId,
      turnNumber: this.port.turnNumber(),
      inputOrigin: "desktop",
    });
    this.port.logger?.info("Claude CLI auto-started turn anchored", {
      module: LOG_MODULE,
      turnId: turn.turnId,
    });
    return turn;
  }

  /** Rare fallback: model output with no anchor at all — track it as a model-only turn. */
  private anchorFallbackTurn(): ActiveTurn {
    const turn = this.port.beginTurn(null);
    this.port.emit(turn, SessionEventType.TurnStarted, {
      input: "",
      turnNumber: this.port.turnNumber(),
      inputOrigin: "desktop",
    });
    this.port.logger?.warn("Claude turn started without a tracked anchor", {
      module: LOG_MODULE,
      turnId: turn.turnId,
    });
    return turn;
  }
}

export function steeredWrite(messageId: MessageId, text: string): SteeredWrite {
  return { messageId, text };
}
