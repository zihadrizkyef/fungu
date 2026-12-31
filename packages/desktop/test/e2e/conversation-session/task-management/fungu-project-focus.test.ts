// Fungu：侧栏只显示聚焦列表（docs/project-focus.md 验收 1–7，含按分组视图）。
import { TID_TASK_ITEM, testId } from "@zcode/shared/test-ids";
import { ServiceChannels } from "@zcode/shared";
import { clearAppData, DEFAULT_WORKSPACE } from "#e2e/helpers/desktop-app";
import { installHandoffRpcProbe, callHandoffHost } from "#e2e/helpers/remote-project-handoff-probe";
import {
  getV4PaneSnapshot,
  loginWithApiKey,
  prepareV4ConversationE2E,
  sendV4Prompt,
  waitForV4Pane,
  waitForV4TimelineContaining,
} from "#e2e/helpers/v4-conversation";

const SEED_MARKER = "E2E_FUNGU_FOCUS_SEED";
const FOCUS_PROJECT = "E2E Fungu Focus Project";

async function reloadSidebar() {
  await browser.refresh();
  const login = $('[data-testid="login-use-api-key-button"]');
  await browser.waitUntil(
    async () =>
      (await login.isDisplayed()) || (await $('[data-testid="sidebar-view-menu"]').isDisplayed()),
    { timeout: 45_000 },
  );
  if (await login.isDisplayed()) await loginWithApiKey();
  await $('[data-testid="sidebar-view-menu"]').waitForDisplayed({
    timeout: 30_000,
  });
  await autoCloseCloudContentDialog();
}

/** 右键菜单有入场动画；等可点击后再点，避免点中相邻的“重命名”。 */
async function clickTaskDoneMenu() {
  const item = $('[data-testid="task-done-menu"]');
  await item.waitForClickable({ timeout: 15_000 });
  await browser.pause(300);
  await item.click();
  await item.waitForExist({ reverse: true, timeout: 15_000 });
}

// 测试后端的真实营销弹窗可能随时出现并盖住侧栏；出现就按用户操作关闭（同 occupation-onboarding 助手）。
async function closeCloudContentDialogIfPresent() {
  const cloud = $('[data-testid="cloud-content-dialog"]');
  if (!(await cloud.isDisplayed())) return;
  await cloud.$('[data-slot="dialog-close"]').click();
  await cloud.waitForExist({ reverse: true, timeout: 15_000 });
}

// 弹窗可能在准备阶段异步出现并挡住模型选择器；页面内观察到即按关闭按钮（用户同样操作）。
async function autoCloseCloudContentDialog() {
  await browser.execute(() => {
    const close = () =>
      document
        .querySelector<HTMLElement>(
          '[data-testid="cloud-content-dialog"] [data-slot="dialog-close"]',
        )
        ?.click();
    close();
    new MutationObserver(close).observe(document.body, {
      childList: true,
      subtree: true,
    });
  });
}

async function clickMenuItem(texts: string[]) {
  const xpath = `//*[@role="menuitem" and (${texts
    .map((text) => `normalize-space(.)="${text}"`)
    .join(" or ")})]`;
  const item = $(xpath);
  await item.waitForDisplayed({ timeout: 15_000 });
  await item.click();
  await item.waitForExist({ reverse: true, timeout: 15_000 });
}

/**
 * 悬停任务行并点击“完成”按钮。E2E 窗口在真实桌面前台，物理鼠标移动会让 WebDriver 的 hover
 * 立即 mouseleave；因此在同一次 execute 中派发 React 监听的 mouseover 并 DOM 点击按钮。
 */
async function hoverAndClickDone(rowSelector: string, sessionId: string) {
  await browser.waitUntil(
    () =>
      browser.execute(
        (selector, buttonTestId) => {
          const row = document.querySelector(selector);
          if (!row) return false;
          row.dispatchEvent(
            new MouseEvent("mouseover", {
              bubbles: true,
              relatedTarget: document.body,
            }),
          );
          const button = document.querySelector<HTMLButtonElement>(
            `[data-testid="${buttonTestId}"]`,
          );
          if (!button) return false;
          button.click();
          return true;
        },
        rowSelector,
        `task-done-${sessionId}`,
      ),
    {
      timeout: 20_000,
      interval: 300,
      timeoutMsg: `hover 后没有出现 ${rowSelector} 的完成按钮`,
    },
  );
}

async function switchSidebarView(view: "projects" | "grouped") {
  await closeCloudContentDialogIfPresent();
  await $('[data-testid="sidebar-view-menu"]').click();
  const item = $(`[data-testid="sidebar-view-${view}"]`);
  await item.waitForDisplayed({ timeout: 15_000 });
  await item.click();
  await item.waitForExist({ reverse: true, timeout: 15_000 });
}

async function refocusTask(taskRowId: string, dialogMarker: string) {
  await openFocusDialog();
  await showTaskInDialog(taskRowId, dialogMarker);
  await openTaskFromDialog(taskRowId);
}

// Fungu 历史记录对话框是两列（docs/fungu/history.md）：左列项目、右列会话。搜索跨项目列出目标会话；
// 标题来自 case-local fixture 固定的 "Fungu Focus"。
const DIALOG_MARKER = "Fungu Focus";
const UNASSIGNED_KEY = "unassigned";

async function showTaskInDialog(taskRowId: string, marker: string) {
  await $('[data-testid="focus-dialog-search"]').setValue(marker);
  const row = $(`[data-testid="${taskRowId}"]`);
  await row.waitForDisplayed({ timeout: 15_000 });
  return row;
}

function projectRow(name: string) {
  return $(`[data-project-name="${name}"] [data-testid="virtual-project-row"]`);
}

/** 打开“历史记录”对话框；关闭营销弹窗后再点，避免被遮挡。 */
async function openFocusDialog() {
  await closeCloudContentDialogIfPresent();
  await $('[data-testid="sidebar-focus-open"]').click();
  await $('[data-testid="focus-dialog"]').waitForDisplayed({ timeout: 15_000 });
}

/** 有搜索词时第一次 Esc 只清空搜索，第二次才关闭。 */
async function closeFocusDialog() {
  const search = $('[data-testid="focus-dialog-search"]');
  if ((await search.getValue()) !== "") {
    await browser.keys("Escape");
    await browser.waitUntil(async () => (await search.getValue()) === "", {
      timeout: 15_000,
      timeoutMsg: "第一次 Esc 没有清空搜索",
    });
  }
  await browser.keys("Escape");
  await $('[data-testid="focus-dialog"]').waitForExist({ reverse: true, timeout: 15_000 });
}

async function waitForRowState(testIdValue: string, state: "checked" | "unchecked") {
  await browser.waitUntil(
    async () => (await $(`[data-testid="${testIdValue}"]`).getAttribute("data-state")) === state,
    { timeout: 15_000, timeoutMsg: `${testIdValue} 没有变为 ${state}` },
  );
}

async function waitForDialogClosed() {
  await $('[data-testid="focus-dialog"]').waitForExist({ reverse: true, timeout: 15_000 });
}

/** 点击会话行即打开会话并关闭对话框。 */
async function openTaskFromDialog(taskRowId: string) {
  const row = $(`[data-testid="${taskRowId}"]`);
  await row.waitForDisplayed({ timeout: 15_000 });
  await row.click();
  await waitForDialogClosed();
}

/** 选中左列项目，再点右列标题旁的按钮隐藏或显示该项目。 */
async function setProjectShown(groupTestId: string, shown: boolean) {
  const group = $(`[data-testid='${groupTestId}']`);
  await group.waitForDisplayed({ timeout: 15_000 });
  await group.click();
  const state = shown ? "checked" : "unchecked";
  if ((await group.getAttribute("data-state")) !== state) {
    await $('[data-testid="focus-dialog-toggle-project"]').click();
  }
  await browser.waitUntil(async () => (await group.getAttribute("data-state")) === state, {
    timeout: 15_000,
    timeoutMsg: `${groupTestId} 没有变为 ${state}`,
  });
}

describe("Fungu：侧栏聚焦列表", () => {
  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("新会话自动聚焦；完成后消失；历史记录可重新打开并在重载后保留；新项目自动聚焦且可隐藏", async function () {
    this.timeout(180_000);
    await autoCloseCloudContentDialog();
    await prepareV4ConversationE2E();
    await sendV4Prompt(`${SEED_MARKER} 建立会话`);
    await waitForV4TimelineContaining("FUNGU_FOCUS_SEED_OK", 45_000);
    await waitForV4Pane(
      (s) => s.sessionId !== "draft" && s.sessionId !== null && !s.canStop,
      "会话没有建立",
      45_000,
    );
    const sessionId = (await getV4PaneSnapshot()).sessionId as string;
    const rowSelector = `[data-testid="${testId(TID_TASK_ITEM, sessionId)}"]`;
    const row = $(rowSelector);
    const unfocusedRow = $(`[data-task-unfocused="true"] ${rowSelector}`);

    // 1. 用户新建的会话自动进入聚焦列表（不是仅因“正在打开”而显示）。
    await row.waitForDisplayed({ timeout: 30_000 });
    await browser.waitUntil(async () => !(await unfocusedRow.isExisting()), {
      timeout: 15_000,
      timeoutMsg: "新会话没有自动聚焦",
    });

    // 2. hover「完成」：即使仍是当前会话，也从侧栏消失。
    await hoverAndClickDone(rowSelector, sessionId);
    await row.waitForExist({ reverse: true, timeout: 15_000 });

    // 3. 历史记录：会话不在画布上；点击后打开会话、关闭对话框并回到侧栏，重载后仍在。
    await openFocusDialog();
    const taskRowId = `focus-task-${sessionId}`;
    const dialogTaskRow = await showTaskInDialog(taskRowId, DIALOG_MARKER);
    const ownerKey = await dialogTaskRow.getAttribute("data-owner-key");
    const hasProject = Boolean(ownerKey) && ownerKey !== UNASSIGNED_KEY;
    expect(await dialogTaskRow.getAttribute("data-state")).toBe("unchecked");
    await openTaskFromDialog(taskRowId);
    await row.waitForDisplayed({ timeout: 15_000 });
    if (hasProject) {
      // 隐藏项目后会话不再算在画布上；重新显示项目后恢复。
      await openFocusDialog();
      await setProjectShown(`focus-group-${ownerKey}`, false);
      await waitForRowState(taskRowId, "unchecked");
      await setProjectShown(`focus-group-${ownerKey}`, true);
      await waitForRowState(taskRowId, "checked");
      await closeFocusDialog();
      await row.waitForDisplayed({ timeout: 15_000 });
    }
    await reloadSidebar();
    await $(rowSelector).waitForDisplayed({ timeout: 30_000 });
    expect(await $(`[data-task-unfocused="true"] ${rowSelector}`).isExisting()).toBe(false);

    // 4a. 按分组视图：hover「完成」与右键「完成」都让会话消失，历史记录中可重新打开。
    await switchSidebarView("grouped");
    await $('[data-testid="task-grouped-view"]').waitForDisplayed({ timeout: 15_000 });
    await $(rowSelector).waitForDisplayed({ timeout: 15_000 });
    await hoverAndClickDone(rowSelector, sessionId);
    await $(rowSelector).waitForExist({ reverse: true, timeout: 15_000 });
    await refocusTask(taskRowId, DIALOG_MARKER);
    await $(rowSelector).waitForDisplayed({ timeout: 15_000 });
    await closeCloudContentDialogIfPresent();
    await $(rowSelector).click({ button: "right" });
    await clickTaskDoneMenu();
    await $(rowSelector).waitForExist({ reverse: true, timeout: 15_000 });
    await refocusTask(taskRowId, DIALOG_MARKER);
    await switchSidebarView("projects");
    await $(rowSelector).waitForDisplayed({ timeout: 15_000 });

    // 4. 右键「完成」：再次消失。
    await closeCloudContentDialogIfPresent();
    await $(rowSelector).click({ button: "right" });
    await clickTaskDoneMenu();
    await $(rowSelector).waitForExist({ reverse: true, timeout: 15_000 });

    // 5. 用户新建的项目自动聚焦；从画布隐藏后消失；历史记录中点“显示”后恢复。
    await installHandoffRpcProbe();
    const project = await callHandoffHost<{ id: string }>(ServiceChannels.Project, "saveProject", [
      { name: FOCUS_PROJECT, roots: [DEFAULT_WORKSPACE], primaryRoot: DEFAULT_WORKSPACE },
    ]);
    await browser.execute(() => window.dispatchEvent(new Event("focus")));
    await projectRow(FOCUS_PROJECT).waitForDisplayed({ timeout: 30_000 });

    await closeCloudContentDialogIfPresent();
    await projectRow(FOCUS_PROJECT).click({ button: "right" });
    await clickMenuItem(["Hide from canvas", "从画布隐藏"]);
    await projectRow(FOCUS_PROJECT).waitForExist({ reverse: true, timeout: 15_000 });

    const projectGroupId = `focus-group-${JSON.stringify(["local", project.id])}`;
    await openFocusDialog();
    await setProjectShown(projectGroupId, true);
    await closeFocusDialog();
    await projectRow(FOCUS_PROJECT).waitForDisplayed({ timeout: 15_000 });

    // 6. 第一次 Esc 只清空搜索；Enter 打开高亮会话并关闭对话框。
    await openFocusDialog();
    await showTaskInDialog(taskRowId, DIALOG_MARKER);
    await browser.keys("Escape");
    const search = $('[data-testid="focus-dialog-search"]');
    await browser.waitUntil(async () => (await search.getValue()) === "", {
      timeout: 15_000,
      timeoutMsg: "Esc 没有清空搜索",
    });
    expect(await $('[data-testid="focus-dialog"]').isExisting()).toBe(true);
    await showTaskInDialog(taskRowId, DIALOG_MARKER);
    await browser.keys("Enter");
    await waitForDialogClosed();
    await $(rowSelector).waitForDisplayed({ timeout: 15_000 });

    // 7. 点项目名只切换右列，不改显示状态。
    await openFocusDialog();
    const picker = $(`[data-testid='${projectGroupId}']`);
    const shownBefore = await picker.getAttribute("data-state");
    await picker.click();
    await browser.waitUntil(async () => (await picker.getAttribute("aria-pressed")) === "true", {
      timeout: 15_000,
      timeoutMsg: "点击项目名后没有选中",
    });
    expect(await picker.getAttribute("data-state")).toBe(shownBefore);
    await closeFocusDialog();
  });
});
