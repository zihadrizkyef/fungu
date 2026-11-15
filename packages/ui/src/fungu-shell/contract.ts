import type { IPlatformService, UpdateStatePayload, UserInfo } from "@zcode/shared";
import type { WorkspaceMainView } from "@/app-shell/types.js";

/**
 * Contract of the Fungu shell module (K-72, T-179).
 *
 * One thing the rest of the app may rely on here: the window title bar that replaces
 * the left panel (navigation, settings, account and window buttons). It is a pure view
 * component. The project map lives in the `project-sidebar` module
 * (`project-sidebar/workspace-map/`), because it reads that module's project tree.
 */

/** Props of the window title bar: navigation plus window chrome. */
export interface FunguTitleBarProps {
  appLogoUrl: string;
  isMacDesktop?: boolean;
  isWindowsDesktop?: boolean;
  isLinuxDesktop?: boolean;
  isMacFullscreen?: boolean;
  macWindowControlsLeftPaddingPx?: number;
  user?: UserInfo | null;
  platform: IPlatformService;
  updateReadyVersion: string | null;
  updateState: UpdateStatePayload | null;
  /** Which main view is showing, so the matching nav item can be marked active. */
  workspaceMainView: WorkspaceMainView;
  /** The settings page is covering the workspace (T-199); marks "Pengaturan" active. */
  settingsOpen?: boolean;
  canTaskNavBack: boolean;
  canTaskNavForward: boolean;
  goBackShortcutLabel: string;
  goForwardShortcutLabel: string;
  newTaskShortcutLabel: string;
  newTaskDisabledReason?: string;
  onGoBack(): void;
  onGoForward(): void;
  onCreateTask(): void;
  onOpenMap(): void;
  onOpenAutomations(): void;
  onOpenPluginStore(): void;
  onOpenSettings(): void;
}
