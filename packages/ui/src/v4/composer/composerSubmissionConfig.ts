import { resolveExecutionState, type ModelSelection } from "@zcode/shared";
import { submissionModeSchema, type SubmissionMode } from "@zcode/shared/zcode-protocol-v4";
import type { ModelSelectionView } from "@zcode/services";
import { validateModelSelectionOptions } from "@zcode/provider";
import { CLAUDE_CLI_PROVIDER_ID } from "@/lib/modelSelectionGroups.js";

export interface ComposerSubmissionConfig {
  modelSelection: ModelSelection;
  mode: SubmissionMode;
  planEnabled: boolean;
}

/** 在点击提交的瞬间，把 Composer 意图冻结成本次 Submission 的执行配置。 */
export function createComposerSubmissionConfig(
  composer:
    | { mode?: string; planEnabled?: boolean; modelSelection?: ModelSelection }
    | null
    | undefined,
  view: ModelSelectionView | null,
): ComposerSubmissionConfig | null {
  // 只读子会话和未挂载 Composer 的 SessionPane 不提供草稿；这类场景没有可提交配置，
  // 不能因为渲染提交门禁而读取 undefined 并让整个会话区域崩溃。
  if (!composer) {
    return null;
  }
  const selection = composer.modelSelection;
  const mode = submissionModeSchema.safeParse(composer.mode);
  if (!mode.success || !selection) return null;
  // K-83/T-209: daftar model Claude berasal dari binary CLI, bukan registry provider.
  // Karena itu tidak ada entri di katalog untuk divalidasi — sama seperti custom provider
  // yang dipulihkan. Runtime Claude di zcode-cli yang memakai nilai ini.
  if (selection.providerId === CLAUDE_CLI_PROVIDER_ID && selection.modelId) {
    return Object.freeze({
      mode: mode.data === "plan" ? "build" : mode.data,
      planEnabled: resolveExecutionState(composer).planEnabled,
      modelSelection: Object.freeze({
        providerId: selection.providerId,
        modelId: selection.modelId,
        ...(selection.options?.reasoningLevel
          ? { options: { reasoningLevel: selection.options.reasoningLevel } }
          : {}),
      }),
    });
  }
  const model = view?.providers
    .find((provider) => provider.providerId === selection.providerId)
    ?.models.find((candidate) => candidate.modelId === selection.modelId);
  if (!model || !validateModelSelectionOptions(model, selection).ok) return null;
  // 不读取 Session 或显示别名；复制所有选择叶子，防止 await 后用户切模改变本次请求。
  return Object.freeze({
    mode: mode.data === "plan" ? "build" : mode.data,
    planEnabled: resolveExecutionState(composer).planEnabled,
    modelSelection: Object.freeze({
      providerId: selection.providerId,
      modelId: selection.modelId,
      options: Object.freeze({ reasoningLevel: selection.options!.reasoningLevel! }),
    }),
  });
}
