import { useEffect, useMemo, useState } from "react";
import { Archive, CornerDownLeft, Folder, MessageSquare, Search } from "lucide-react";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command.js";
import { cn } from "@/components/lib/utils.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { useGlobalTaskList } from "@/hooks/useGlobalTaskList.js";
import { HighlightedMatchText } from "@/quickpick/HighlightedMatchText.js";
import type { WorkspaceTabState } from "@/store/tabStore.js";
import {
  MAP_SEARCH_CHAT_LIMIT,
  groupHits,
  remoteSearchHits,
  searchMapHits,
  type MapRemoteChatHit,
  type MapSearchChat,
  type MapSearchHit,
} from "./map-search.js";
import type { MapProject } from "./model.js";

/**
 * Ctrl+K palette of the project map (T-185, port of the legacy `palet-cari`).
 *
 * Two layers in one list:
 * - the tree the map already holds (projects, chats, archived chats by name);
 * - the upstream host-wide task search, which is the only way to match **inside** a
 *   conversation and to reach chats of another workspace.
 *
 * The app-level Command Center is suppressed while the map is the main view (see
 * `App.tsx`), so this palette owns Ctrl+K there; its last row hands over to the
 * Command Center for file and command search. Up/down/Enter/Esc are cmdk's job.
 */

const EMPTY_WORKSPACE_TABS: WorkspaceTabState[] = [];
const SEARCH_DEBOUNCE_MS = 250;

export function MapPalette({
  open,
  projects,
  chats,
  onClose,
  onEnterProject,
  onOpenChat,
  onOpenCommandCenter,
}: {
  open: boolean;
  projects: readonly MapProject[];
  chats: readonly MapSearchChat[];
  onClose(): void;
  onEnterProject(key: string): void;
  onOpenChat(chat: MapSearchHit): void;
  /** Hand over to the upstream Command Center (files + commands). */
  onOpenCommandCenter?(): void;
}) {
  const { intl } = useZCodeIntl();
  const t = (id: string, values?: Record<string, string | number>) =>
    intl.formatMessage({ id: `map.${id}` }, values);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");

  // Closing resets the field so the next open starts from "recent chats".
  useEffect(() => {
    if (open) return;
    setQuery("");
    setDebounced("");
  }, [open]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  const hasQuery = debounced.trim().length > 0;
  const remote = useGlobalTaskList({
    kind: "all",
    scope: "host",
    enabled: open && hasQuery,
    workspaceTabs: EMPTY_WORKSPACE_TABS,
    sortBy: "updated",
    searchQuery: debounced,
    expanded: false,
    collapsedLimit: MAP_SEARCH_CHAT_LIMIT,
  });

  const groups = useMemo(() => {
    const local = searchMapHits(projects, chats, debounced);
    const remoteHits = hasQuery
      ? remoteSearchHits(
          remote.items.map((item): MapRemoteChatHit => {
            const snippet = item.searchSnippets?.find(Boolean) ?? item.searchSnippet;
            return {
              taskId: item.taskId,
              title: item.title,
              ...(snippet ? { snippet } : {}),
              updatedAt: item.updatedAt,
              workspacePath: item.workspacePath,
              ...(item.workspaceIdentity ? { workspaceIdentity: item.workspaceIdentity } : {}),
            };
          }),
          local,
          debounced,
        )
      : [];
    return groupHits([...local, ...remoteHits]);
  }, [projects, chats, debounced, hasQuery, remote.items]);

  const total = groups.projects.length + groups.chats.length;

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t("search.title")}
      description={t("search.hint")}
      className="fungu-dialog-surface fungu-palette"
    >
      <Command shouldFilter={false} loop label={t("search.title")}>
        <CommandInput
          value={query}
          onValueChange={setQuery}
          placeholder={t("search.placeholder")}
          autoFocus
        />
        <CommandList className="fungu-palette-list">
          {total === 0 ? (
            <CommandEmpty className="fungu-palette-empty">
              {hasQuery ? t("search.empty") : t("search.emptyRecent")}
            </CommandEmpty>
          ) : null}

          {groups.projects.length ? (
            <CommandGroup heading={t("search.projects")}>
              {groups.projects.map((hit) => (
                <CommandItem
                  key={`project:${hit.id}`}
                  value={`project:${hit.id}`}
                  className="fungu-palette-item"
                  onSelect={() => {
                    onEnterProject(hit.id);
                    onClose();
                  }}
                >
                  <Folder className="size-4 shrink-0 text-[var(--fungu-soft)]" />
                  <span className="fungu-palette-text">
                    <HighlightedMatchText text={hit.title} query={debounced} />
                  </span>
                  <span className="fungu-palette-meta">{t("search.enter")}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {groups.chats.length ? (
            <CommandGroup heading={hasQuery ? t("search.chats") : t("search.recent")}>
              {groups.chats.map((hit) => (
                <CommandItem
                  key={`chat:${hit.id}`}
                  value={`chat:${hit.id}`}
                  className="fungu-palette-item"
                  onSelect={() => {
                    onOpenChat(hit);
                    onClose();
                  }}
                >
                  <MessageSquare className="size-4 shrink-0 text-[var(--fungu-soft)]" />
                  <span className="fungu-palette-text">
                    <span className="fungu-palette-title">
                      <HighlightedMatchText text={hit.title || t("untitled")} query={debounced} />
                    </span>
                    {hit.snippet ? (
                      <small className="fungu-palette-snippet">
                        <HighlightedMatchText text={hit.snippet} query={debounced} />
                      </small>
                    ) : hit.projectName ? (
                      <small className="fungu-palette-snippet">{hit.projectName}</small>
                    ) : null}
                  </span>
                  {hit.archived ? (
                    <span className="fungu-palette-badge" title={t("search.archived")}>
                      <Archive className="size-3" />
                      {t("search.archivedShort")}
                    </span>
                  ) : null}
                </CommandItem>
              ))}
            </CommandGroup>
          ) : null}

          {onOpenCommandCenter ? (
            <CommandGroup>
              <CommandItem
                value="command-center"
                className={cn("fungu-palette-item", "fungu-palette-action")}
                onSelect={() => {
                  onClose();
                  onOpenCommandCenter();
                }}
              >
                <Search className="size-4 shrink-0" />
                <span className="fungu-palette-text">{t("search.all")}</span>
              </CommandItem>
            </CommandGroup>
          ) : null}
        </CommandList>
        <div className="fungu-palette-foot">
          <span>{t("search.footer")}</span>
          <kbd>
            <CornerDownLeft className="size-3" />
          </kbd>
        </div>
      </Command>
    </CommandDialog>
  );
}
