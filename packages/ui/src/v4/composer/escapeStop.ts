// 这些角色代表一个会先消费 Esc 的临时浮层（菜单、下拉、提示），Esc 应只关闭它，不停止生成。
const ESCAPE_OWNING_ROLES = new Set([
  "dialog",
  "alertdialog",
  "menu",
  "listbox",
  "tooltip",
  "combobox",
]);
const ESCAPE_OWNING_SLOTS = new Set([
  "dialog-content",
  "popover-content",
  "dropdown-menu-content",
  "select-content",
  "tooltip-content",
]);

// composer parity：Esc → stop 的忽略判定（纯函数，无宿主依赖）。
export function shouldIgnoreEscapeForStopGeneration(event: KeyboardEvent): boolean {
  if (event.defaultPrevented) {
    return true;
  }
  // 输入法组字中的 Esc 是取消候选词，不是停止生成的意图。
  if (event.isComposing) {
    return true;
  }

  return isEscapeOwnedByEventPath(event);
}

/** Fungu: dipakai juga oleh Esc panel chat kanvas (docs/fungu/esc-panel-chat.md). */
export function isEscapeOwnedByEventPath(event: KeyboardEvent): boolean {
  const path = event.composedPath();
  return path.some((target) => {
    if (!target || typeof target !== "object") {
      return false;
    }

    const maybeElement = target as {
      dataset?: { slot?: string };
      getAttribute?: (name: string) => string | null;
    };
    // Cmd/Ctrl+P 文件选择弹窗用 Escape 关闭时，同一事件会继续冒泡到窗口；
    // 识别浮层事件路径并跳过停止任务，避免「关闭弹窗」误停生成。
    // 展开中的 combobox/下拉（aria-expanded="true"）同理：Esc 用于收起它。
    if (maybeElement.dataset?.slot && ESCAPE_OWNING_SLOTS.has(maybeElement.dataset.slot)) {
      return true;
    }
    const role = maybeElement.getAttribute?.("role");
    if (role && ESCAPE_OWNING_ROLES.has(role)) {
      return true;
    }
    return false;
  }) || isExpandedControlTarget(path[0]);
}

// 只看事件目标本身：父级容器展开中不代表 Esc 应该被浮层消费。
function isExpandedControlTarget(target: EventTarget | undefined): boolean {
  if (!target || typeof target !== "object") return false;
  const element = target as { getAttribute?: (name: string) => string | null };
  return element.getAttribute?.("aria-expanded") === "true";
}
