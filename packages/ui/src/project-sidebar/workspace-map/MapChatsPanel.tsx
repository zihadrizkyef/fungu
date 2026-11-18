import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { ArchiveRestore, X } from "lucide-react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { formatTaskRelativeTime } from "@/lib/taskListItemPresentation.js";
import {
  MAP_CHAT_PAGE,
  MAP_CHAT_ROW_PILLED,
  MAP_CHAT_SEARCH_DEBOUNCE_MS,
  MAP_CHAT_TABS,
  chatsInTab,
  countChatTabs,
  pageChats,
  remainingChats,
  type MapChatTab,
} from "./chat-list.js";
import type { MapChatRow } from "./model.js";
import { STATUS_COLOR } from "./WorkspaceNodes.js";

/**
 * "Semua chat di proyek" panel (T-184), ported from the legacy `PanelDaftarChat.tsx`.
 *
 * The canvas draws at most `MAP_CHAT_LIMIT` chats per project and hides archived
 * ones, so this panel is the complete list: tab Aktif/Beres/Arsip, a name filter,
 * 30 rows per page and a "Pulihkan" button on archived chats. Paging is local —
 * the map already holds the tree, so no new upstream query is needed.
 */
export function MapChatsPanel({
  title,
  path,
  rows,
  initialTab,
  group = false,
  busyId,
  onOpen,
  onTabChange,
  onClose,
  onRestore,
}: {
  /** Already formatted: "Semua chat di Fungu". */
  title: string;
  /** Project folder shown under the title; the branch without a project has none. */
  path?: string;
  rows: readonly MapChatRow[];
  initialTab?: MapChatTab;
  /** The panel lists a group card: the filter says "grup" (legacy panel, T-246 P8). */
  group?: boolean;
  /** Chat currently being restored, so its button can wait. */
  busyId: string | null;
  onOpen(row: MapChatRow): void;
  /** Lets the owner remember the tab across the map unmounting (T-191). */
  onTabChange?(tab: MapChatTab): void;
  onClose(): void;
  onRestore(row: MapChatRow): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.panel.${id}` }, values);

  const [tab, setTab] = useState<MapChatTab>(initialTab ?? "active");
  // The owner can re-point the panel at another tab (e.g. the "✓ N" chip).
  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [loaded, setLoaded] = useState(MAP_CHAT_PAGE);

  // Typing is debounced before the list is recomputed, like the legacy panel.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), MAP_CHAT_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => setLoaded(MAP_CHAT_PAGE), [tab, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const counts = useMemo(() => countChatTabs(rows), [rows]);
  const list = useMemo(() => chatsInTab(rows, tab, query), [rows, tab, query]);
  const visible = pageChats(list, loaded);
  const rest = remainingChats(list.length, visible.length);

  return (
    <aside
      className="fungu-panel"
      data-testid="project-map-chats-panel"
      data-no-drag="true"
      aria-label={title}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => event.stopPropagation()}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <header className="fungu-panel-head">
        <div className="fungu-panel-title">
          <b className="truncate">{title}</b>
          <button
            type="button"
            className="fungu-panel-x"
            title={t("close")}
            aria-label={t("close")}
            onClick={onClose}
          >
            <X className="size-3.5" />
          </button>
        </div>
        {path ? (
          <div className="fungu-panel-path" title={path}>
            {path}
          </div>
        ) : null}
      </header>

      <div className="fungu-panel-tabs" role="tablist">
        {MAP_CHAT_TABS.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            data-testid={`project-map-chats-tab-${value}`}
            className={cn("fungu-panel-tab", tab === value && "fungu-panel-tab-on")}
            onClick={() => {
              setTab(value);
              onTabChange?.(value);
            }}
          >
            {t(`tab.${value}`)} · {counts[value]}
          </button>
        ))}
      </div>

      <input
        className="fungu-panel-search"
        placeholder={t(group ? "searchGroup" : "search")}
        aria-label={t(group ? "searchGroup" : "search")}
        autoComplete="off"
        value={typed}
        onChange={(event) => setTyped(event.target.value)}
        data-testid="project-map-chats-search"
      />

      <div className="fungu-panel-note">{t(`note.${tab}`)}</div>

      <div className="fungu-panel-list">
        {visible.map((row) => (
          <div key={row.id} className="fungu-panel-row">
            <button
              type="button"
              className="fungu-panel-row-main"
              title={t("openRow", { name: row.title })}
              data-testid="project-map-chats-row"
              onClick={() => onOpen(row)}
            >
              <span className="fungu-panel-row-name">
                <span
                  className="fungu-status-dot"
                  style={{ backgroundColor: STATUS_COLOR[row.status] }}
                  aria-hidden="true"
                />
                <span className="truncate">{row.title}</span>
                {MAP_CHAT_ROW_PILLED.includes(row.status) ? (
                  <span
                    className="fungu-pill"
                    style={{ "--c": STATUS_COLOR[row.status] } as CSSProperties}
                  >
                    {intl.formatMessage({ id: `map.status.${row.status}` })}
                  </span>
                ) : null}
              </span>
              <span className="fungu-panel-row-info">
                {row.archived
                  ? t("rowArchived")
                  : t(row.status === "done" ? "rowDone" : "rowActive", {
                      time: formatTaskRelativeTime(row.updatedAt, intl),
                    })}
              </span>
            </button>
            {row.archived ? (
              <button
                type="button"
                className="fungu-panel-restore"
                disabled={busyId === row.id}
                title={t("restoreHint")}
                data-testid="project-map-chats-restore"
                onClick={() => onRestore(row)}
              >
                <ArchiveRestore className="size-3" />
                {t("restore")}
              </button>
            ) : null}
          </div>
        ))}
        {!visible.length ? (
          <div className="fungu-panel-empty">{t("empty", { tab: t(`tab.${tab}`) })}</div>
        ) : null}
        {rest > 0 ? (
          <button
            type="button"
            className="fungu-panel-more"
            onClick={() => setLoaded((current) => current + MAP_CHAT_PAGE)}
            data-testid="project-map-chats-more"
          >
            {t("more", { count: Math.min(MAP_CHAT_PAGE, rest), rest })}
          </button>
        ) : null}
      </div>
    </aside>
  );
}
