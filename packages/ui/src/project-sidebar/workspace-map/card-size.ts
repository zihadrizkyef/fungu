// No import from `model.ts`: it imports this file, and the architecture check
// forbids the cycle. The shapes below are the parts of the model that matter here.
type CardStatus = "attention" | "running" | "failed" | "waiting" | "idle" | "done" | "draft";
type CardKind = "root" | "project" | "task" | "more";
interface CardTask {
  title: string;
  status: CardStatus;
  pinned: boolean;
}
interface CardProject {
  name: string;
  pinned: boolean;
  doneCount: number;
  tasks: readonly { status: CardStatus }[];
}

/**
 * Card geometry (T-192): default sizes and the content height of a card.
 *
 * Port of the legacy `tata-letak.ts` (`tinggiIsi`, `barisNama`, `ruangJudul`) and
 * `ukur-teks.ts`: a card is as tall as its content needs, so a long chat name wraps
 * onto more lines instead of being cut with an ellipsis. The numbers mirror the CSS
 * in `map-theme.css` (padding, line heights); when the card anatomy changes (T-193)
 * the constants here move with it.
 *
 * Pure apart from the optional canvas text measurer, which is absent in tests.
 */

/** Default card width, like the legacy `LEBAR_KARTU_BAWAAN`. */
export const MAP_CARD_WIDTH = 300;
/** Smallest width a card can be dragged to (`LEBAR_KARTU_MIN`). */
export const MIN_CARD_WIDTH = 190;
/** Smallest height a card can be dragged to (`TINGGI_KARTU_MIN`). */
export const MIN_CARD_HEIGHT = 70;
/** The `+N chat lainnya` card is a thin strip, so it keeps a lower floor. */
export const MORE_CARD_HEIGHT = 34;

/** 2×8 padding + 2×2 border. */
const FRAME_HEIGHT = 20;
/** Name font 13 px × 1.35 line height, rounded up. */
const NAME_LINE_HEIGHT = 18;
/** Gap + one detail/meta row under a chat name. */
const TASK_DETAIL_HEIGHT = 16;
/** Chip row at the bottom of a project card (`fungu-card-info`). */
const PROJECT_INFO_HEIGHT = 28;
/** Mini preview plus caption inside a folded project card. */
const PROJECT_PREVIEW_HEIGHT = 66;
/** Horizontal padding 2×12 + border 2×2. */
const FRAME_WIDTH = 28;
/** Gap between the items of the title row. */
const TITLE_GAP = 8;
/** Average width of one bold 13 px letter, used when no text measurer exists. */
const LETTER_WIDTH = 7.4;
/** Narrowest name column we ever plan for, however crowded the title row is. */
const MIN_NAME_SPACE = 40;

/** Rough label length of each status pill, in letters. */
const PILL_LETTERS: Partial<Record<CardStatus, number>> = {
  attention: 10,
  failed: 7,
  running: 10,
  waiting: 6,
  draft: 4,
};

let context: CanvasRenderingContext2D | null | undefined;

/** Width of `text` in the card name font, or null where no canvas exists (tests). */
export function measureName(text: string): number | null {
  if (context === undefined) {
    try {
      context =
        typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
      if (context) {
        const family = getComputedStyle(document.body).fontFamily || "sans-serif";
        context.font = `700 13px ${family}`;
      }
    } catch {
      context = null;
    }
  }
  return context ? context.measureText(text).width : null;
}

/** Number of lines `text` takes in `space` px: wrap at spaces, hard-break long words. */
export function countLines(text: string, space: number, measure: (text: string) => number): number {
  let lines = 1;
  let used = 0;
  const gap = measure(" ");
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let width = measure(word);
    // A word wider than a line breaks anywhere (`overflow-wrap: anywhere`).
    while (width > space) {
      if (used > 0) {
        lines++;
        used = 0;
      }
      width -= space;
      if (width > 0) lines++;
    }
    const needed = used === 0 ? width : used + gap + width;
    if (needed > space && used > 0) {
      lines++;
      used = width;
    } else used = needed;
  }
  return lines;
}

/** Lines `name` needs in a title column `space` px wide. */
export function nameLines(name: string, space: number): number {
  const room = Math.max(MIN_NAME_SPACE, space);
  if (measureName(name) !== null) return countLines(name, room, (text) => measureName(text) ?? 0);
  // No measurer (tests): per-letter estimate, 10 % extra for breaks at word edges.
  const perLine = Math.max(4, Math.floor(room / LETTER_WIDTH));
  return Math.max(1, Math.ceil((name.length * 1.1) / perLine));
}

/** Width the title row keeps for things next to a chat name (dot, pill, tokens, star, menu). */
function taskTitleReserve(task: CardTask, hasTokens: boolean): number {
  const letters = PILL_LETTERS[task.status] ?? 0;
  const pill = letters ? letters * 6.3 + 16 + TITLE_GAP : 0;
  const tokens = hasTokens ? 56 + TITLE_GAP : 0;
  const star = task.pinned ? 10 + TITLE_GAP : 0;
  const dot = 8 + TITLE_GAP;
  const menu = 20 + TITLE_GAP;
  return dot + pill + tokens + star + menu;
}

/** Width the title row keeps for a project name's neighbours (badges, chips, toggle, menu). */
function projectTitleReserve(project: CardProject): number {
  const badges = (["attention", "failed", "running"] as const).filter((status) =>
    project.tasks.some((task) => task.status === status),
  ).length;
  const star = project.pinned ? 10 + TITLE_GAP : 0;
  const done = project.doneCount > 0 ? 40 + TITLE_GAP : 0;
  return star + badges * (20 + 4) + done + (18 + TITLE_GAP) + (20 + TITLE_GAP);
}

export interface CardContent {
  kind: CardKind;
  project?: CardProject;
  task?: CardTask;
  /** Folded project: the mini preview adds height. */
  folded?: boolean;
  /** The token chip is shown next to the chat name and eats title width. */
  hasTokens?: boolean;
}

/** Smallest height that still holds all of a card's content at width `w`. */
export function cardContentHeight(card: CardContent, w: number): number {
  if (card.kind === "more") return MORE_CARD_HEIGHT;
  if (card.kind === "root") return MIN_CARD_HEIGHT;
  const room = w - FRAME_WIDTH;
  if (card.kind === "task" && card.task) {
    const lines = nameLines(card.task.title, room - taskTitleReserve(card.task, !!card.hasTokens));
    return Math.max(
      MIN_CARD_HEIGHT,
      Math.ceil(FRAME_HEIGHT + lines * NAME_LINE_HEIGHT + TASK_DETAIL_HEIGHT),
    );
  }
  if (card.project) {
    const name = card.project.name || "";
    const lines = nameLines(name, room - projectTitleReserve(card.project));
    const preview = card.folded && card.project.tasks.length ? PROJECT_PREVIEW_HEIGHT : 0;
    return Math.max(
      MIN_CARD_HEIGHT,
      FRAME_HEIGHT + lines * NAME_LINE_HEIGHT + PROJECT_INFO_HEIGHT + preview,
    );
  }
  return MIN_CARD_HEIGHT;
}

/** Floor for resizing a card by hand: thin `+N` cards keep their own low floor. */
export function cardMinHeight(kind: CardKind): number {
  return kind === "more" ? MORE_CARD_HEIGHT : MIN_CARD_HEIGHT;
}
