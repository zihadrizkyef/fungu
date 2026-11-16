import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useOptionalPlatform } from "@/hooks/usePlatform.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { getPathLeaf } from "@/lib/path.js";
import type {
  IProjectService,
  VirtualProject,
} from "@/project-sidebar/contract.js";
import {
  ProjectFolderTrustDialog,
  type ProjectFolderTrustRequest,
} from "@/project-sidebar/ProjectFolderTrustDialog.js";
import { formatProjectError } from "@/project-sidebar/view.js";

/**
 * Quick "new node" popover for a double click on the empty map (mockup
 * `design/acuan/Fungu Popup Node Baru.html`, option A).
 *
 * Local computer only: name + folder + Create. Anything that needs another device goes
 * through `onFull`, which opens the full upstream dialog. The folder trust prompt is the
 * upstream one, so the safety check is not skipped. Saving never opens a chat.
 */

const WIDTH = 300;
const GAP = 14;

export function MapNodePopover({
  anchor,
  service,
  onSaved,
  onClose,
  onFull,
}: {
  /** Screen point of the double click. */
  anchor: { x: number; y: number };
  service: IProjectService;
  onSaved(project: VirtualProject): Promise<void>;
  onClose(): void;
  /** Switch to the full dialog (other devices). */
  onFull(): void;
}) {
  const { intl } = useZCodeIntl();
  const platform = useOptionalPlatform();
  const [name, setName] = useState("");
  const [folder, setFolder] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [trust, setTrust] = useState<ProjectFolderTrustRequest | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: anchor.x + GAP, top: anchor.y - 24 });
  const msg = (id: string) => intl.formatMessage({ id: `project.${id}` });
  const mapMsg = (id: string) => intl.formatMessage({ id: `map.${id}` });

  // Keep the card inside the window: flip to the left of the click near the right edge.
  useLayoutEffect(() => {
    const height = ref.current?.offsetHeight ?? 220;
    const left =
      anchor.x + GAP + WIDTH > window.innerWidth - 8
        ? anchor.x - GAP - WIDTH
        : anchor.x + GAP;
    const top = Math.min(
      Math.max(anchor.y - 24, 52),
      window.innerHeight - height - 8,
    );
    setPos({ left: Math.max(8, left), top });
  }, [anchor.x, anchor.y]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !trust) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose, trust]);

  const browse = async () => {
    if (!platform?.selectDirectories) return onFull();
    setBusy(true);
    setError(null);
    try {
      const [picked] = await platform.selectDirectories();
      if (picked) setFolder(picked);
    } catch (cause) {
      setError(formatProjectError(cause, intl.formatMessage));
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (folder) {
        const accepted = await new Promise<boolean>((resolve) => {
          setTrust({
            roots: [folder],
            restoring: false,
            resolve: (value) => {
              setTrust(null);
              resolve(value);
            },
          });
        });
        if (!accepted) return;
      }
      const trimmed = name.trim();
      const saved = await service.saveProject({
        ...(trimmed ? { name: trimmed } : {}),
        defaultName: folder ? getPathLeaf(folder) : msg("new"),
        roots: folder ? [folder] : [],
        ...(folder ? { primaryRoot: folder } : {}),
      });
      await onSaved(saved);
      onClose();
    } catch (cause) {
      setError(formatProjectError(cause, intl.formatMessage));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-50" onPointerDown={onClose} aria-hidden />
      <div
        ref={ref}
        role="dialog"
        aria-label={mapMsg("newNode.title")}
        data-testid="map-node-popover"
        className="fungu-dialog-surface fungu-node-pop fixed z-50"
        style={{ left: pos.left, top: pos.top, width: WIDTH }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <input
          autoFocus
          className="fungu-node-pop-name"
          placeholder={mapMsg("newNode.namePlaceholder")}
          aria-label={mapMsg("newNode.namePlaceholder")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") void create();
          }}
        />
        <div className={`fungu-node-pop-row${folder ? "" : " is-empty"}`}>
          <span className="fungu-node-pop-path" title={folder || undefined}>
            {folder || mapMsg("newNode.pickFolder")}
          </span>
          <button type="button" disabled={busy} onClick={() => void browse()}>
            {folder ? mapMsg("newNode.change") : mapMsg("newNode.browse")}
          </button>
        </div>
        <div className="fungu-node-pop-meta">
          <span className="fungu-node-pop-dot" />
          {msg("thisComputer")}
          <button type="button" onClick={onFull}>
            {mapMsg("newNode.otherDevice")}
          </button>
        </div>
        {error ? <p className="fungu-node-pop-error">{error}</p> : null}
        <div className="fungu-node-pop-actions">
          <button type="button" className="is-cancel" onClick={onClose}>
            {mapMsg("newNode.cancel")}
          </button>
          <button
            type="button"
            className="is-primary"
            disabled={busy}
            data-testid="map-node-popover-create"
            onClick={() => void create()}
          >
            {mapMsg("newNode.create")}
          </button>
        </div>
      </div>
      {trust ? (
        <ProjectFolderTrustDialog request={trust} onClosed={() => undefined} />
      ) : null}
    </>,
    document.body,
  );
}
