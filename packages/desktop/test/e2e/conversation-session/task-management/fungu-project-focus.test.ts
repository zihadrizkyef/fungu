// Fungu：侧栏只显示聚焦列表（docs/project-focus.md 验收 1–7，含按分组视图）。
import type { ChainablePromiseElement } from "webdriverio";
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
  const row = await showTaskInDialog(taskRowId, dialogMarker);
  await ensureTaskCheckable(row);
  await setFocusRow(taskRowId, true);
  await closeFocusDialog();
}

// Fungu 对话框是单列 accordion（docs/project-focus.md）：项目是分组头，会话是组内行。
// 用搜索把目标会话所在组带出来（搜索自动展开匹配组）；标题来自 case-local fixture 固定的
// "Fungu Focus"。
const DIALOG_MARKER = "Fungu Focus";
const UNASSIGNED_KEY = "unassigned";

async function showTaskInDialog(taskRowId: string, marker: string) {
  await $('[data-testid="focus-dialog-search"]').setValue(marker);
  const row = $(`[data-testid="${taskRowId}"]`);
  await row.waitForDisplayed({ timeout: 15_000 });
  return row;
}

/** master–chat 规则：会话所属项目未勾选时会话复选框禁用；先勾选项目再恢复。 */
async function ensureTaskCheckable(row: ChainablePromiseElement) {
  const ownerKey = await row.getAttribute("data-owner-key");
  if (!ownerKey || ownerKey === UNASSIGNED_KEY) return;
  const ownerProjectId = await row.getAttribute("data-owner-project-id");
  const projectRow = $(`[data-testid="focus-project-${ownerProjectId}"]`);
  if ((await projectRow.getAttribute("data-state")) !== "checked") {
    expect(await row.getAttribute("aria-disabled")).toBe("true");
    await projectRow.click();
    await browser.waitUntil(
      async () => (await row.getAttribute("aria-disabled")) === null,
      { timeout: 15_000, timeoutMsg: "勾选项目后会话复选框没有恢复可用" },
    );
  }
}

function projectRow(name: string) {
  return $(`[data-project-name="${name}"] [data-testid="virtual-project-row"]`);
}

/** 打开“聚焦”对话框；关闭营销弹窗后再点，避免被遮挡。 */
async function openFocusDialog() {
  await closeCloudContentDialogIfPresent();
  await $('[data-testid="sidebar-focus-open"]').click();
  await $('[data-testid="focus-dialog"]').waitForDisplayed({ timeout: 15_000 });
}

async function closeFocusDialog() {
  await browser.keys("Escape");
  await $('[data-testid="focus-dialog"]').waitForExist({ reverse: true, timeout: 15_000 });
}

/** 勾选/取消对话框中的一行（整行是 label），并等待状态落定。 */
async function setFocusRow(testIdValue: string, checked: boolean) {
  const row = $(`[data-testid="${testIdValue}"]`);
  await row.waitForDisplayed({ timeout: 15_000 });
  if (((await row.getAttribute("data-state")) === "checked") !== checked) await row.click();
  await browser.waitUntil(
    async () => ((await row.getAttribute("data-state")) === "checked") === checked,
    { timeout: 15_000, timeoutMsg: `${testIdValue} 没有变为 ${checked}` },
  );
}

describe("Fungu：侧栏聚焦列表", () => {
  after(async () => {
    await browser.electron.restoreAllMocks();
    await clearAppData();
  });

  it("新会话自动聚焦；完成后消失；对话框可重新聚焦并在重载后保留；新项目自动聚焦且可取消", async function () {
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

    // 3. 聚焦对话框：会话未勾选；勾选后回到侧栏，重载后仍在。
    await openFocusDialog();
    const taskRowId = `focus-task-${sessionId}`;
    const dialogTaskRow = await showTaskInDialog(taskRowId, DIALOG_MARKER);
    const ownerKey = await dialogTaskRow.getAttribute("data-owner-key");
    const ownerProjectId = await dialogTaskRow.getAttribute("data-owner-project-id");
    const hasProject = Boolean(ownerKey) && ownerKey !== UNASSIGNED_KEY;
    const dialogProjectRow = hasProject
      ? $(`[data-testid="focus-project-${ownerProjectId}"]`)
      : null;
    if (dialogProjectRow && (await dialogProjectRow.getAttribute("data-state")) !== "checked") {
      // master–chat 规则：项目未勾选 → 会话复选框禁用；勾选项目后恢复可用。
      expect(await dialogTaskRow.getAttribute("aria-disabled")).toBe("true");
      await dialogProjectRow.click();
      await browser.waitUntil(
        async () => (await dialogTaskRow.getAttribute("aria-disabled")) === null,
        { timeout: 15_000, timeoutMsg: "勾选项目后会话复选框没有恢复可用" },
      );
    }
    expect(await dialogTaskRow.getAttribute("data-state")).toBe("unchecked");
    await setFocusRow(taskRowId, true);
    if (dialogProjectRow) {
      // keep 语义：取消项目后，会话勾选保留但禁用（偏好不写）；重新勾选项目后恢复可用。
      await dialogProjectRow.click();
      await browser.waitUntil(
        async () => (await dialogTaskRow.getAttribute("aria-disabled")) === "true",
        { timeout: 15_000, timeoutMsg: "取消项目后会话复选框没有被禁用" },
      );
      expect(await dialogTaskRow.getAttribute("data-state")).toBe("checked");
      await dialogProjectRow.click();
      await browser.waitUntil(
        async () => (await dialogTaskRow.getAttribute("aria-disabled")) === null,
        { timeout: 15_000, timeoutMsg: "重新勾选项目后会话复选框没有恢复可用" },
      );
      expect(await dialogTaskRow.getAttribute("data-state")).toBe("checked");
    }
    await closeFocusDialog();
    await row.waitForDisplayed({ timeout: 15_000 });
    await reloadSidebar();
    await $(rowSelector).waitForDisplayed({ timeout: 30_000 });
    expect(await $(`[data-task-unfocused="true"] ${rowSelector}`).isExisting()).toBe(false);

    // 4a. 按分组视图：hover「完成」与右键「完成」都让会话消失，对话框可重新聚焦。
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

    // 5. 用户新建的项目自动聚焦；取消聚焦后消失；对话框中勾选后恢复。
    await installHandoffRpcProbe();
    const project = await callHandoffHost<{ id: string }>(ServiceChannels.Project, "saveProject", [
      { name: FOCUS_PROJECT, roots: [DEFAULT_WORKSPACE], primaryRoot: DEFAULT_WORKSPACE },
    ]);
    await browser.execute(() => window.dispatchEvent(new Event("focus")));
    await projectRow(FOCUS_PROJECT).waitForDisplayed({ timeout: 30_000 });

    await closeCloudContentDialogIfPresent();
    await projectRow(FOCUS_PROJECT).click({ button: "right" });
    await clickMenuItem(["Unfocus project", "取消聚焦项目"]);
    await projectRow(FOCUS_PROJECT).waitForExist({ reverse: true, timeout: 15_000 });

    await openFocusDialog();
    await setFocusRow(`focus-project-${project.id}`, true);
    await closeFocusDialog();
    await projectRow(FOCUS_PROJECT).waitForDisplayed({ timeout: 15_000 });

    // 6. Pilih semua/Lepas semua per level（docs/project-focus.md 验收 7）：chat 作用于打开的
    //    分组（搜索结果自动展开），project 作用于所有项目；标签随各自状态切换。
    await openFocusDialog();
    const selectAllChats = $('[data-testid="focus-dialog-select-all-chats"]');
    await selectAllChats.waitForDisplayed({ timeout: 15_000 });
    await showTaskInDialog(taskRowId, DIALOG_MARKER);
    await selectAllChats.click();
    expect(await $(`[data-testid="${taskRowId}"]`).getAttribute("data-state")).toBe("checked");
    await selectAllChats.click();
    expect(await $(`[data-testid="${taskRowId}"]`).getAttribute("data-state")).toBe("unchecked");
    const selectAllProjects = $('[data-testid="focus-dialog-select-all-projects"]');
    await selectAllProjects.click();
    if (hasProject && dialogProjectRow) {
      expect(await dialogProjectRow.getAttribute("data-state")).toBe("checked");
    }
    await selectAllProjects.click();
    if (hasProject && dialogProjectRow) {
      expect(await dialogProjectRow.getAttribute("data-state")).toBe("unchecked");
    }

    // 6b. Accordion：Buka/Tutup semua 作用于当前结果组；点分组头只折叠，不改项目勾选。
    const groupHeader = $('[data-testid^="focus-group-"]');
    await groupHeader.waitForDisplayed({ timeout: 15_000 });
    expect(await groupHeader.getAttribute("aria-expanded")).toBe("true");
    const projectCheckedBefore = dialogProjectRow
      ? await dialogProjectRow.getAttribute("data-state")
      : null;
    const toggleAll = $('[data-testid="focus-dialog-toggle-all"]');
    expect(await toggleAll.getAttribute("aria-expanded")).toBe("true");
    await toggleAll.click();
    await browser.waitUntil(
      async () => (await toggleAll.getAttribute("aria-expanded")) === "false",
      { timeout: 15_000, timeoutMsg: "点击“收起全部”后分组没有收起" },
    );
    expect(await groupHeader.getAttribute("aria-expanded")).toBe("false");
    await toggleAll.click();
    await browser.waitUntil(
      async () => (await groupHeader.getAttribute("aria-expanded")) === "true",
      { timeout: 15_000, timeoutMsg: "点击“展开全部”后分组没有展开" },
    );
    await groupHeader.click();
    await browser.waitUntil(
      async () => (await groupHeader.getAttribute("aria-expanded")) === "false",
      { timeout: 15_000, timeoutMsg: "点击分组头后分组没有收起" },
    );
    if (dialogProjectRow) {
      expect(await dialogProjectRow.getAttribute("data-state")).toBe(projectCheckedBefore);
    }
    await closeFocusDialog();
  });
});
