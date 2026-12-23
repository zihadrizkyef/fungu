import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  ProjectTask,
  ProjectAvailability,
  ProjectSidebarView,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import { projectKey } from "@/project-sidebar/view.js";
import { taskFocusKey, type ProjectFocusState } from "@/project-sidebar/focus.js";
import { getSafeLocalStorage } from "@/lib/browserEnvironment.js";
import { readWorkspaceExpansionState } from "@/lib/workspaceExpansionPreference.js";

import { reconcileProjectOrder, moveProjectOrder } from "@/project-sidebar/projectOrder.js";

import { readProjectSidebarView } from "@/project-sidebar/view-preference.js";

const KEY = "zcode-project-sidebar-preferences";
const EMPTY_AVAILABILITY: ReadonlyMap<string, ProjectAvailability> = new Map();
interface Preferences {
  order: string[];
  view: ProjectSidebarView;
  expanded: Record<string, boolean>;
  // Fungu: fokus project dan chat selesai (docs/project-focus.md); hanya tampilan per perangkat.
  focusedProjects: string[];
  focusedTasks: string[];
  /** Fungu: chat "Nanti" di kanvas (tetap tampil, diredupkan); sibling focusedTasks, kunci sama. */
  laterTasks: string[];
  /**
   * Fungu: project "Nanti" di kanvas (tetap tampil, seluruh klasternya diredupkan);
   * sibling focusedProjects, kunci sama (projectKey). Lihat docs/fungu/chat-nanti.md.
   */
  laterProjects: string[];
  /** Project yang sudah pernah terlihat; project baru di luar daftar ini otomatis difokuskan. null = belum pernah dimuat. */
  seenProjects: string[] | null;
}
function readStringList(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((key): key is string => typeof key === "string"))]
    : [];
}
function toggleKey(list: string[], key: string, on: boolean): string[] {
  const rest = list.filter((item) => item !== key);
  return on ? [...rest, key] : rest;
}
function read(key: string): Record<string, unknown> {
  try {
    return JSON.parse(getSafeLocalStorage()?.getItem(key) ?? "{}") ?? {};
  } catch {
    return {};
  }
}
function write(key: string, value: unknown) {
  try {
    getSafeLocalStorage()?.setItem(key, JSON.stringify(value));
  } catch {
    /* 浏览器禁用存储时仍保持当前窗口偏好，不影响 Host 命令。 */
  }
}
export function useProjectSidebarPreferences(
  projects: VirtualProject[],
  loading: boolean,
  availability: ReadonlyMap<string, ProjectAvailability> = EMPTY_AVAILABILITY,
) {
  const upgradeKeys = useMemo(
    () =>
      new Map(
        [...availability].flatMap(([key, value]) =>
          value.upgradeEntryId ? [[`legacy:${value.upgradeEntryId}`, key] as const] : [],
        ),
      ),
    [availability],
  );
  const [legacyExpansion] = useState(readWorkspaceExpansionState);
  // Fungu: instalasi baru (belum ada preferensi sidebar sama sekali) memfokuskan project awal,
  // supaya sidebar tidak kosong di hari pertama; upgrade dari ZCode mulai dengan fokus kosong.
  const [freshInstall] = useState(() => Object.keys(read(KEY)).length === 0);
  const [preferences, setPreferences] = useState<Preferences>(() => {
    const saved = read(KEY);
    return {
      order: reconcileProjectOrder(
        Array.isArray(saved.order)
          ? saved.order.filter((key): key is string => typeof key === "string")
          : [],
        loading ? [] : projects.map(projectKey),
        upgradeKeys,
      ),
      // 视图兼容旧选择；项目/时间线沿用各自排序，分组使用 Host 的手动顺序。
      view: readProjectSidebarView(),
      expanded:
        saved.expanded && typeof saved.expanded === "object"
          ? Object.fromEntries(
              Object.entries(saved.expanded).filter(([, v]) => typeof v === "boolean"),
            )
          : {},
      focusedProjects: readStringList(saved.focusedProjects),
      focusedTasks: readStringList(saved.focusedTasks),
      laterTasks: readStringList(saved.laterTasks),
      laterProjects: readStringList(saved.laterProjects),
      seenProjects: Array.isArray(saved.seenProjects) ? readStringList(saved.seenProjects) : null,
    };
  });
  useEffect(() => {
    const receive = (event: StorageEvent) => {
      if (event.key !== KEY || !event.newValue) return;
      try {
        const value = JSON.parse(event.newValue) as Partial<Preferences>;
        if (!Array.isArray(value.order) || !value.order.every((key) => typeof key === "string"))
          return;
        // storage 事件来自同一控制端的其他窗口；接收时不回写，避免相互覆盖新顺序。
        setPreferences((previous) => ({
          ...previous,
          order: [...new Set(value.order)],
          view:
            value.view === "timeline" || value.view === "grouped" || value.view === "unread"
              ? value.view
              : "projects",
          expanded:
            value.expanded && typeof value.expanded === "object"
              ? Object.fromEntries(
                  Object.entries(value.expanded).filter(
                    ([, expanded]) => typeof expanded === "boolean",
                  ),
                )
              : previous.expanded,
          focusedProjects: readStringList(value.focusedProjects),
          focusedTasks: readStringList(value.focusedTasks),
          laterTasks: readStringList(value.laterTasks),
          laterProjects: readStringList(value.laterProjects),
          seenProjects: Array.isArray(value.seenProjects)
            ? readStringList(value.seenProjects)
            : previous.seenProjects,
        }));
      } catch {
        /* 损坏的偏好不影响当前项目目录。 */
      }
    };
    window.addEventListener("storage", receive);
    return () => window.removeEventListener("storage", receive);
  }, []);
  const currentKeys = JSON.stringify(projects.map(projectKey));
  useEffect(() => {
    if (loading) return;
    setPreferences((previous) => {
      const order = reconcileProjectOrder(
        previous.order,
        JSON.parse(currentKeys) as string[],
        upgradeKeys,
      );
      if (
        order.length === previous.order.length &&
        order.every((key, index) => key === previous.order[index])
      )
        return previous;
      const next = { ...previous, order };
      write(KEY, next);
      return next;
    });
  }, [currentKeys, loading, upgradeKeys]);
  // Fungu: project yang baru muncul (dibuat/ditambahkan user) otomatis masuk fokus.
  // Pemuatan pertama hanya mencatat project yang sudah ada tanpa memfokuskannya.
  useEffect(() => {
    if (loading) return;
    const keys = JSON.parse(currentKeys) as string[];
    setPreferences((previous) => {
      // Tree kosong sesaat (layanan belum siap) tidak boleh dijadikan dasar "sudah terlihat",
      // kalau tidak semua project yang muncul sesudahnya dianggap baru dan ikut difokuskan.
      if (!previous.seenProjects && !keys.length) return previous;
      const seen = new Set(previous.seenProjects ?? []);
      const fresh = keys.filter((key) => !seen.has(key));
      if (!fresh.length && previous.seenProjects) return previous;
      const next = {
        ...previous,
        seenProjects: [...seen, ...fresh],
        focusedProjects:
          previous.seenProjects || freshInstall
            ? [...new Set([...previous.focusedProjects, ...fresh])]
            : previous.focusedProjects,
      };
      write(KEY, next);
      return next;
    });
  }, [currentKeys, loading, freshInstall]);
  const changeOrder = useCallback(
    (change: (order: string[]) => string[]) => {
      setPreferences((previous) => {
        const next = {
          ...previous,
          order: change(reconcileProjectOrder(previous.order, [], upgradeKeys)),
        };
        write(KEY, next);
        return next;
      });
    },
    [upgradeKeys],
  );
  const update = useCallback(
    (patch: Partial<Preferences>) =>
      setPreferences((previous) => {
        const next = { ...previous, ...patch };
        write(KEY, next);
        return next;
      }),
    [],
  );
  const setView = useCallback((view: ProjectSidebarView) => update({ view }), [update]);
  // 原因：偏好变化时重建展开回调会穿透所有项目的 memo，阻塞折叠动画首帧。
  // 命令保持稳定，函数式更新读取最新偏好，连续切换和跨窗口更新不会覆盖其它项目。
  const setExpanded = useCallback((project: VirtualProject, expanded: boolean) => {
    setPreferences((previous) => {
      const next = {
        ...previous,
        expanded: { ...previous.expanded, [projectKey(project)]: expanded },
      };
      write(KEY, next);
      return next;
    });
  }, []);
  const setProjectFocused = useCallback(
    (project: VirtualProject, focused: boolean) =>
      setPreferences((previous) => {
        const key = projectKey(project);
        const next = {
          ...previous,
          focusedProjects: toggleKey(previous.focusedProjects, key, focused),
          // Unfocus (keluar dari daftar fokus) juga menghapus tanda Nanti project, sejajar
          // dengan setTaskFocused; Urungkan di kanvas mengembalikannya lewat setProjectLater.
          laterProjects: focused ? previous.laterProjects : toggleKey(previous.laterProjects, key, false),
        };
        write(KEY, next);
        return next;
      }),
    [],
  );
  const setProjectLater = useCallback(
    (project: VirtualProject, later: boolean) =>
      setPreferences((previous) => {
        const next = {
          ...previous,
          laterProjects: toggleKey(previous.laterProjects, projectKey(project), later),
        };
        write(KEY, next);
        return next;
      }),
    [],
  );
  const setTaskFocused = useCallback(
    (task: ProjectTask, focused: boolean) =>
      setPreferences((previous) => {
        const key = taskFocusKey(task);
        const next = {
          ...previous,
          focusedTasks: toggleKey(previous.focusedTasks, key, focused),
          // Selesai (keluar fokus) juga menghapus tanda Nanti; Urungkan di kanvas
          // mengembalikannya lewat setTaskLater, satu-satunya penulis laterTasks lainnya.
          laterTasks: focused ? previous.laterTasks : toggleKey(previous.laterTasks, key, false),
        };
        write(KEY, next);
        return next;
      }),
    [],
  );
  const setTaskLater = useCallback(
    (task: ProjectTask, later: boolean) =>
      setPreferences((previous) => {
        const next = {
          ...previous,
          laterTasks: toggleKey(previous.laterTasks, taskFocusKey(task), later),
        };
        write(KEY, next);
        return next;
      }),
    [],
  );
  const focus = useMemo<ProjectFocusState>(
    () => ({
      focusedProjects: preferences.focusedProjects,
      focusedTasks: preferences.focusedTasks,
    }),
    [preferences.focusedProjects, preferences.focusedTasks],
  );
  return useMemo(
    () => ({
      focus,
      setProjectFocused,
      setTaskFocused,
      laterTasks: preferences.laterTasks,
      setTaskLater,
      laterProjects: preferences.laterProjects,
      setProjectLater,
      order: preferences.order,
      prepend: (project: VirtualProject) =>
        changeOrder((order) => [
          projectKey(project),
          ...order.filter((key) => key !== projectKey(project)),
        ]),
      sort: (items: VirtualProject[]) => {
        // 删除只由权威目录移除行；提前清理排序键会把刷新前的旧行追加到末尾，造成跳动。
        const order = reconcileProjectOrder(preferences.order, items.map(projectKey), upgradeKeys);
        const positions = new Map(order.map((key, index) => [key, index]));
        return [...items].sort(
          (a, b) => positions.get(projectKey(a))! - positions.get(projectKey(b))!,
        );
      },
      reorder: (section: VirtualProject[], active: string, over: string) =>
        changeOrder((order) => moveProjectOrder(order, section.map(projectKey), active, over)),
      view: preferences.view,
      setView,
      isExpanded: (project: VirtualProject) =>
        preferences.expanded[projectKey(project)] ??
        // 重构不能丢掉旧单目录的收起偏好；远端与多 root 不以本机路径猜身份。
        (project.hostId === "local" && project.roots.length === 1
          ? legacyExpansion[project.roots[0]!.rootPath] !== false
          : true),
      setAllExpanded: (items: VirtualProject[], expanded: boolean) =>
        setPreferences((previous) => {
          // 批量操作仍写同一个偏好对象，避免逐项更新覆盖同批次中的其他项目。
          const next = {
            ...previous,
            expanded: {
              ...previous.expanded,
              ...Object.fromEntries(items.map((project) => [projectKey(project), expanded])),
            },
          };
          write(KEY, next);
          return next;
        }),
      setExpanded,
    }),
    [
      preferences,
      changeOrder,
      setView,
      setExpanded,
      legacyExpansion,
      upgradeKeys,
      focus,
      setProjectFocused,
      setTaskFocused,
      setTaskLater,
      setProjectLater,
    ],
  );
}
