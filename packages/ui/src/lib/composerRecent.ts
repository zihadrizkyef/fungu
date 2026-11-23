import { isHighspeedProviderId } from "@zcode/shared";
import { modelSelectionSchema, type ModelSelection } from "@zcode/shared/model-selection";
import { submissionModeSchema, type SubmissionMode } from "@zcode/shared/zcode-protocol-v4";
import type { ModelSelectionView } from "@zcode/services";
import { logger } from "@/logger.js";
import { composerScopeKey, type ComposerScope } from "@/v4/composer/composerDraftStore.js";

// 沿用旧 key，读取时兼容只保存 ModelSelection 的历史记录。
const COMPOSER_RECENT_KEY_PREFIX = "zcode-model-selection-recent-v1";

const COMPOSER_RECENT_SCOPE_PREFIX = "zcode-composer-recent:v2:";

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  /** 有这两个成员时，新草稿可以扫描各项目 scope，找到最新一条模型记录。 */
  readonly length?: number;
  key?(index: number): string | null;
}

interface ComposerRecent {
  readonly modelSelection?: ModelSelection;
  readonly mode?: SubmissionMode;
}

interface RecentScopeReceipt {
  scope: ComposerScope;
  order: number;
}

export interface FullAccessRecentReceipt extends RecentScopeReceipt {
  mode: "yolo" | "guarded";
}

export interface ComposerRecentReceipt extends RecentScopeReceipt {
  selection: { modelSelection: ModelSelection; mode: SubmissionMode };
}
let lastReceiptOrder = 0;
export function captureRecentOrder(): number {
  lastReceiptOrder = Math.max(Date.now() * 1000, lastReceiptOrder + 1);
  return lastReceiptOrder;
}

export function prepareComposerRecentReceipt(
  scope: ComposerScope,
  selection: ComposerRecentReceipt["selection"],
): ComposerRecentReceipt {
  return {
    scope: { ...scope },
    selection: JSON.parse(JSON.stringify(selection)),
    order: captureRecentOrder(),
  };
}
export function acceptComposerRecentReceipt(
  receipt: ComposerRecentReceipt | FullAccessRecentReceipt,
  storage: StorageLike | null = browserStorage(),
): boolean {
  if (!storage) return false;
  const submission = "selection" in receipt ? receipt.selection : undefined;
  const selection = modelSelectionSchema.safeParse(submission?.modelSelection);
  const mode = submissionModeSchema.safeParse("mode" in receipt ? receipt.mode : submission?.mode);
  if (
    !mode.success ||
    (submission && (!selection.success || isHighspeedProviderId(selection.data.providerId)))
  )
    return true;
  try {
    acceptComposerRecentRecord({
      key: resolveComposerRecentKey("", undefined, receipt.scope),
      includeMode: true,
      receipt,
      storage,
      submission,
      selection,
      mode,
    });
    // 项目 scope 各自独立：从节点新建的 chat 往往落在还没有历史的新 scope。只把模型镜像到
    // 根 scope，让下一条新 chat 仍能选中“模型 terakhir”；权限 mode 不跨项目借用。
    if (receipt.scope.projectId !== null)
      acceptComposerRecentRecord({
        key: resolveComposerRecentKey("", undefined, { ...receipt.scope, projectId: null }),
        includeMode: false,
        receipt,
        storage,
        submission,
        selection,
        mode,
      });
    return true;
  } catch (error) {
    logger.warn("[ComposerRecent] 接纳配置交接失败，保留命令恢复线索", error);
    return false;
  }
}

/** 按持久化顺序把一个回执合并进单个 Recent 记录；旧回执不能回滚新配置。 */
function acceptComposerRecentRecord(params: {
  key: string;
  includeMode: boolean;
  receipt: ComposerRecentReceipt | FullAccessRecentReceipt;
  storage: StorageLike;
  submission: ComposerRecentReceipt["selection"] | undefined;
  selection: ReturnType<typeof modelSelectionSchema.safeParse>;
  mode: ReturnType<typeof submissionModeSchema.safeParse>;
}): void {
  const { key, includeMode, receipt, storage, submission, selection, mode } = params;
  let previous: { order?: number; modeOrder?: number } | null = null;
  try {
    previous = JSON.parse(storage.getItem(key) ?? "null");
  } catch {
    /* 损坏偏好可被真实接纳替换。 */
  }
  // 回执/查询/快照可能重复到达；持久化顺序让刷新后的旧回执也不能回滚默认配置。
  if (typeof previous?.order === "number" && previous.order >= receipt.order) return;
  // 授权只推进权限顺序。较早提交的回执仍可补齐模型，但不能撤销较新的授权。
  const updateMode = includeMode && receipt.order > (previous?.modeOrder ?? previous?.order ?? -1);
  if (!submission && !updateMode) return;
  storage.setItem(
    key,
    JSON.stringify({
      ...previous,
      ...(submission && selection.success
        ? { modelSelection: selection.data, order: receipt.order }
        : {}),
      ...(updateMode && mode.success ? { mode: mode.data, modeOrder: receipt.order } : {}),
    }),
  );
}

let submissionSequence = 0;
const acceptedSequences = new WeakMap<StorageLike, Map<string, number>>();

function resolveComposerRecentKey(
  workspacePath: string,
  workspaceIdentity?: string,
  scope?: ComposerScope,
): string {
  if (scope) return `${COMPOSER_RECENT_SCOPE_PREFIX}${composerScopeKey(scope)}`;
  const workspaceKey = workspaceIdentity?.trim() || workspacePath;
  return `${COMPOSER_RECENT_KEY_PREFIX}:${workspaceKey}`;
}

export function readComposerRecent(
  workspacePath: string,
  workspaceIdentity?: string,
  storage: StorageLike | null = browserStorage(),
  scope?: ComposerScope,
): ComposerRecent | null {
  if (!storage) return null;
  const scoped = readComposerRecentRecord(
    storage,
    resolveComposerRecentKey(workspacePath, workspaceIdentity, scope),
  );
  if (!scope || scope.projectId === null) return scoped;
  if (scoped?.modelSelection) return scoped;
  // 新项目 scope 还没提交过任何任务时，用根 scope 的模型补齐；根 scope 也还没记录过
  // （升级前的提交全部按项目 scope 落盘）就取同一 Host 里最新的一条。权限各 scope 独立，
  // 不借用别人的 mode。
  const inherited =
    readComposerRecentRecord(
      storage,
      resolveComposerRecentKey(workspacePath, workspaceIdentity, { ...scope, projectId: null }),
    )?.modelSelection ?? readNewestProjectModelSelection(storage, scope);
  return inherited ? { ...scoped, modelSelection: inherited } : scoped;
}

/** 同一 clientNamespace/Host 下按顺序最新的一条项目 scope 模型记录。 */
function readNewestProjectModelSelection(
  storage: StorageLike,
  scope: ComposerScope,
): ModelSelection | undefined {
  if (typeof storage.length !== "number" || !storage.key) return undefined;
  let newest: { order: number; selection: ModelSelection } | null = null;
  for (let index = 0; index < storage.length; index += 1) {
    try {
      const key = storage.key(index);
      if (!key?.startsWith(COMPOSER_RECENT_SCOPE_PREFIX)) continue;
      const parsed: unknown = JSON.parse(key.slice(COMPOSER_RECENT_SCOPE_PREFIX.length));
      if (
        !Array.isArray(parsed) ||
        parsed[0] !== scope.clientNamespace ||
        parsed[1] !== scope.hostId ||
        parsed[2] === null ||
        typeof parsed[2] !== "string"
      )
        continue;
      const raw = storage.getItem(key);
      if (!raw) continue;
      const record: unknown = JSON.parse(raw);
      if (!record || typeof record !== "object" || Array.isArray(record)) continue;
      const order = (record as { order?: unknown }).order;
      if (typeof order !== "number" || (newest && order <= newest.order)) continue;
      const selection = modelSelectionSchema.safeParse(
        (record as { modelSelection?: unknown }).modelSelection,
      );
      if (!selection.success || isHighspeedProviderId(selection.data.providerId)) continue;
      newest = { order, selection: selection.data };
    } catch {
      /* 单条记录损坏不影响其他 scope。 */
    }
  }
  return newest?.selection;
}

function readComposerRecentRecord(storage: StorageLike, key: string): ComposerRecent | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const record: unknown = JSON.parse(raw);
    if (!record || typeof record !== "object" || Array.isArray(record)) return null;
    // 两个叶子独立校验：模型过期或坏数据不能连带丢掉合法权限，反之亦然。
    const selection = modelSelectionSchema.safeParse(
      "modelSelection" in record ? record.modelSelection : record,
    );
    const mode = submissionModeSchema.safeParse("mode" in record ? record.mode : undefined);
    // 自愈（spec §5.1）：存量 Recent 可能被加速轮覆盖写入隐藏加速 Provider，模型视图里它
    // 解析为 provider-not-found，会让新任务草稿的模型选择器卡在空态。按叶子丢弃模型、保留
    // mode，新草稿回落默认选择；与 readSessionModelSelection 丢弃加速常驻 entry 同口径。
    const healedSelection =
      selection.success && !isHighspeedProviderId(selection.data.providerId)
        ? selection.data
        : undefined;
    if (!healedSelection && !mode.success) return null;
    return {
      ...(healedSelection ? { modelSelection: healedSelection } : {}),
      ...(mode.success ? { mode: mode.data } : {}),
    };
  } catch {
    return null;
  }
}

/** 发起真实 Submission 时捕获；返回函数只在 accepted ACK 后调用。 */
export function captureComposerRecentSubmission(
  workspacePath: string,
  submission: { readonly modelSelection: ModelSelection; readonly mode: SubmissionMode },
  workspaceIdentity?: string,
  storage: StorageLike | null = browserStorage(),
  scope?: ComposerScope,
): () => void {
  if (!storage) return () => {};
  const key = resolveComposerRecentKey(workspacePath, workspaceIdentity, scope);
  const mode = submissionModeSchema.safeParse(submission.mode);
  const modelSelection = normalizeSparseModelSelection(submission.modelSelection);
  if (modelSelection && isHighspeedProviderId(modelSelection.providerId)) {
    // 兜底（spec §5.1）：加速 Provider 是单轮执行身份，不在任何模型目录里，写进 Recent 会让
    // 新任务草稿种子解析为空。正常链路由 SessionPane 在加速轮传入 Composer 原始选择，这里
    // 只拦截直接拿覆盖后 payload 调用的路径；跳过不推进序号，保留上一次合法记录。
    logger.warn("[ComposerRecent] 提交指向加速卡 Provider，跳过偏好记录", {
      workspacePath,
      workspaceIdentity,
    });
    return () => {};
  }
  if (!mode.success || !modelSelection) {
    // Recent 是发送后的附带偏好；输入异常时只放弃记录，不能阻断权威 command。
    logger.warn("[ComposerRecent] 最近提交配置格式无效，跳过偏好记录", {
      workspacePath,
      workspaceIdentity,
    });
    return () => {};
  }
  const sequence = ++submissionSequence;
  const recent = {
    modelSelection,
    mode: mode.data,
  };
  let accepted = acceptedSequences.get(storage);
  if (!accepted) {
    accepted = new Map();
    acceptedSequences.set(storage, accepted);
  }
  return () => {
    // 只保存模型会让首发迁移 Root 后丢失权限；两个字段必须一起保存。
    // 同一 Renderer 内按发起顺序取最近已接纳提交，防止跨 Pane 的迟到 ACK 回写旧偏好。
    // 未接纳候选不推进水位，也不改变草稿或 CLI 的输入队列。
    if (sequence <= (accepted.get(key) ?? 0)) return;
    accepted.set(key, sequence);
    try {
      storage.setItem(key, JSON.stringify(recent));
    } catch (error) {
      // 权威发送已经接纳，本地偏好写入失败不能把它报告成发送失败。
      logger.warn("[ComposerRecent] 保存最近提交配置失败", {
        workspacePath,
        workspaceIdentity,
        error,
      });
    }
  };
}

export function resolveDraftInitialModelSelection(
  view: ModelSelectionView | null,
  recent: ModelSelection | null,
): { readonly selection: ModelSelection | null; readonly invalidated: boolean } {
  // Registry 尚未到达时不能把已有草稿意图误判为失效；先原样保留，等同一 Hook
  // 收到 View 后再做语义校验。
  if (!view) return { selection: recent, invalidated: false };
  if (recent) {
    const model = findModel(view, recent);
    if (!model) return { selection: null, invalidated: true };
    const reasoning = recent.options?.reasoningLevel;
    if (
      reasoning === undefined ||
      !model.config.optionSpecs.reasoningLevel.values.includes(reasoning)
    ) {
      // 仍保留 Provider/Model 身份，但清空失效档位；Composer 不弹泛化通知，
      // 让空的 Reasoning 控件直接要求用户作出新的明确选择。
      return {
        selection: { providerId: recent.providerId, modelId: recent.modelId },
        invalidated: true,
      };
    }
    return { selection: recent, invalidated: false };
  }
  return {
    selection:
      view.preferredSelection && isSelectionInView(view, view.preferredSelection)
        ? view.preferredSelection
        : null,
    invalidated: recent !== null,
  };
}

export function isSelectionInView(view: ModelSelectionView, selection: ModelSelection): boolean {
  const model = findModel(view, selection);
  if (!model) return false;
  const reasoning = selection.options?.reasoningLevel;
  const reasoningSpec = model.config.optionSpecs.reasoningLevel;
  return reasoning !== undefined && reasoningSpec.values.includes(reasoning);
}

function findModel(view: ModelSelectionView, selection: ModelSelection) {
  return view.providers
    .find((provider) => provider.providerId === selection.providerId)
    ?.models.find((candidate) => candidate.modelId === selection.modelId);
}

function normalizeSparseModelSelection(selection: ModelSelection): ModelSelection | null {
  const candidate =
    selection && typeof selection === "object" && !Array.isArray(selection) ? selection : null;
  const options = candidate?.options;
  const normalizedOptions =
    options?.reasoningLevel !== undefined ? { reasoningLevel: options.reasoningLevel } : {};
  const parsed = modelSelectionSchema.safeParse({
    providerId: candidate?.providerId,
    modelId: candidate?.modelId,
    ...(Object.keys(normalizedOptions).length > 0 ? { options: normalizedOptions } : {}),
  });
  return parsed.success ? parsed.data : null;
}

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
