// Fungu：项目聚焦与会话“完成”标记（docs/project-focus.md 验收 1–5）。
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
const OTHER_PROJECT = "E2E Fungu Focus Other";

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

async function setShowHidden(checked: boolean) {
  await closeCloudContentDialogIfPresent();
  const dialog = $('[role="dialog"]');
  if (await dialog.isExisting())
    throw new Error(`打开筛选菜单前存在对话框：${(await dialog.getText()).slice(0, 300)}`);
  await $('[data-testid="sidebar-view-menu"]').click();
  const item = $('[data-testid="sidebar-show-hidden"]');
  await item.waitForDisplayed({ timeout: 15_000 });
  const current = (await item.getAttribute("data-state")) === "checked";
  if (current !== checked) await item.click();
  else await browser.keys("Escape");
  await item.waitForExist({ reverse: true, timeout: 15_000 });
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

function projectRow(name: string) {
  return $(`[data-project-name="${name}"] [data-testid="virtual-project-row"]`);
}

describe("Fungu：项目聚焦与会话完成标记", () => {
  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("完成标记隐藏会话、可显示/撤销并在重载后保留；项目聚焦只显示所选项目", async function () {
    this.timeout(180_000);
    await autoCloseCloudContentDialog();
    await prepareV4ConversationE2E();
    await browser.execute(() => localStorage.removeItem("zcode-project-sidebar-preferences"));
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
    const badge = $('[data-testid="sidebar-focus-badge"]');

    // 1. 没有任何标记：会话行可见，无“聚焦”标签。
    await row.waitForDisplayed({ timeout: 30_000 });
    expect(await badge.isExisting()).toBe(false);

    // 2. hover 按钮“完成”：行消失，出现标签。
    await hoverAndClickDone(rowSelector, sessionId);
    await row.waitForExist({ reverse: true, timeout: 15_000 });
    await badge.waitForDisplayed({ timeout: 15_000 });

    // 3. 显示隐藏项：行变暗出现；按钮撤销后关闭显示，行仍在、标签消失。
    await setShowHidden(true);
    await row.waitForDisplayed({ timeout: 15_000 });
    expect(await $(`[data-task-done="true"] ${rowSelector}`).isExisting()).toBe(true);
    await hoverAndClickDone(rowSelector, sessionId);
    await browser.waitUntil(
      async () => !(await $(`[data-task-done="true"] ${rowSelector}`).isExisting()),
      { timeout: 15_000, timeoutMsg: "撤销完成后行仍是变暗状态" },
    );
    await setShowHidden(false);
    await row.waitForDisplayed({ timeout: 15_000 });
    expect(await badge.isExisting()).toBe(false);

    // 4. 右键“标记为已完成”：行消失，重载后仍隐藏。
    await closeCloudContentDialogIfPresent();
    await row.click({ button: "right" });
    await clickTaskDoneMenu();
    await row.waitForExist({ reverse: true, timeout: 15_000 });
    await reloadSidebar();
    await badge.waitForDisplayed({ timeout: 30_000 });
    expect(await $(rowSelector).isExisting()).toBe(false);
    await setShowHidden(true);
    await $(rowSelector).waitForDisplayed({ timeout: 30_000 });
    await closeCloudContentDialogIfPresent();
    await $(rowSelector).click({ button: "right" });
    await clickTaskDoneMenu();
    await setShowHidden(false);
    await $(rowSelector).waitForDisplayed({ timeout: 15_000 });

    // 5. 聚焦另一个项目：当前会话所属项目隐藏；取消聚焦后恢复。
    // 种子会话默认未归类；按 fork 用例的做法建立所属项目并移入，再建另一个项目用于聚焦。
    await installHandoffRpcProbe();
    const ownerName = "E2E Fungu Focus Owner";
    const owner = await callHandoffHost<{ id: string }>(ServiceChannels.Project, "saveProject", [
      { name: ownerName, roots: [DEFAULT_WORKSPACE], primaryRoot: DEFAULT_WORKSPACE },
    ]);
    await callHandoffHost(ServiceChannels.Project, "moveTask", [
      { task: { workspacePath: DEFAULT_WORKSPACE, taskId: sessionId }, projectId: owner.id },
    ]);
    await callHandoffHost(ServiceChannels.Project, "saveProject", [{ name: OTHER_PROJECT }]);
    await browser.execute(() => window.dispatchEvent(new Event("focus")));
    await projectRow(OTHER_PROJECT).waitForDisplayed({ timeout: 30_000 });
    await projectRow(ownerName).waitForDisplayed({ timeout: 15_000 });

    await closeCloudContentDialogIfPresent();
    await projectRow(OTHER_PROJECT).click({ button: "right" });
    await clickMenuItem(["Focus project", "聚焦项目"]);
    await projectRow(ownerName).waitForExist({
      reverse: true,
      timeout: 15_000,
    });
    await projectRow(OTHER_PROJECT).waitForDisplayed({ timeout: 15_000 });
    await badge.waitForDisplayed({ timeout: 15_000 });

    await closeCloudContentDialogIfPresent();
    await projectRow(OTHER_PROJECT).click({ button: "right" });
    await clickMenuItem(["Unfocus project", "取消聚焦项目"]);
    await projectRow(ownerName).waitForDisplayed({ timeout: 15_000 });
    expect(await badge.isExisting()).toBe(false);
  });
});
