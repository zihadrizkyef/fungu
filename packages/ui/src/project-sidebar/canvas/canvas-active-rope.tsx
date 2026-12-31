import { useLayoutEffect, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import type {
  CanvasModel,
  CanvasNode,
  CanvasTaskNode,
} from "@/project-sidebar/canvas/canvas-model.js";
import { readCanvasReservedRightPx } from "@/project-sidebar/canvas/canvas-fit.js";
import type { CanvasCamera } from "@/project-sidebar/canvas/canvas-storage.js";

interface CardRect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: string;
}

/** Kotak kartu chat dalam koordinat kanvas, di posisi akhirnya walau kartu masih bergeser masuk. */
function readCardRect(container: HTMLElement): CardRect | null {
  if (readCanvasReservedRightPx(container) <= 0) return null;
  const panel = document.getElementById("content");
  const card = document.getElementById("conversation-column");
  if (!panel || !card) return null;
  const origin = container.getBoundingClientRect();
  const rect = card.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const slideX = new DOMMatrixReadOnly(getComputedStyle(panel).transform).m41;
  return {
    left: rect.left - slideX - origin.left,
    top: rect.top - origin.top,
    width: rect.width,
    height: rect.height,
    // Bingkai membulat ada di pembungkus isi panel, bukan di elemen panelnya.
    radius: getComputedStyle(card.firstElementChild ?? card).borderRadius,
  };
}

function ropePath(node: CanvasNode, camera: CanvasCamera, card: CardRect): string {
  const x2 = card.left;
  // Colokan di tengah vertikal kartu, bukan sejajar judul (dipilih user 2026-12-29).
  const y2 = card.top + card.height / 2;
  // Node yang tertutup kartu: tali mulai dari tepi kartu supaya tidak melingkar balik.
  const x1 = Math.min(camera.x + (node.x + node.width) * camera.k, x2);
  const y1 = camera.y + (node.y + node.height / 2) * camera.k;
  const bend = Math.max(40, (x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
}

/**
 * Fungu: tali dari chat (atau draf) yang terbuka ke kartunya, beserta cincin dan cahaya kartu
 * (docs/fungu/gaya-racikan.md §Chat aktif). Digambar di koordinat layar, di bawah node dan di bawah
 * kartu chat, jadi hanya bagian di luar kartu yang terlihat.
 */
export function CanvasActiveRope({
  containerRef,
  model,
  camera,
  isTaskActive,
  activeDraftKey,
}: {
  containerRef: RefObject<HTMLDivElement | null>;
  model: CanvasModel;
  camera: CanvasCamera;
  isTaskActive(task: CanvasTaskNode["task"]): boolean;
  activeDraftKey: string | null;
}) {
  const node = model.nodes.find((candidate) =>
    candidate.kind === "task" ? isTaskActive(candidate.task) : candidate.key === activeDraftKey,
  );
  const shown = node !== undefined;
  const [card, setCard] = useState<CardRect | null>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!shown || !container) return;
    const measure = () => setCard(readCardRect(container));
    measure();
    // Lebar kartu berubah lewat handel, side pane, dan ukuran jendela; semuanya mengubah salah satu ini.
    // Bug: saat tepi panel diseret, lebarnya ditulis langsung ke CSS, sedangkan setState dari observer
    // baru dirender sesudah frame itu dilukis, jadi tali tertinggal dan bergerak patah-patah.
    // Callback ResizeObserver berjalan sebelum paint; flushSync membuat tali ikut di frame yang sama.
    const observer = new ResizeObserver(() => flushSync(measure));
    observer.observe(container);
    for (const id of ["content", "conversation-column"]) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, [containerRef, shown]);

  if (!node || !card) return null;
  const path = ropePath(node, camera, card);
  const { radius, ...box } = card;
  return (
    <div className="fungu-canvas-rope" data-testid="fungu-canvas-rope" aria-hidden="true">
      <svg>
        {/* Kunci per chat dan cabang: berpindah chat memudarkan tali baru, bukan melompat. */}
        <g key={`${model.branch ?? ""}:${node.key}`}>
          <path className="is-glow-far" d={path} />
          <path className="is-glow" d={path} />
          <path className="is-glow-near" d={path} />
          <path d={path} />
        </g>
        <circle cx={card.left} cy={card.top + card.height / 2} r={8} />
      </svg>
      <div className="fungu-canvas-rope-card" style={{ ...box, borderRadius: radius }} />
    </div>
  );
}
