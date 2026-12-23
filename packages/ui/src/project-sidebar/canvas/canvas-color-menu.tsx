/** Fungu: baris bulatan warna di menu catatan dan menu kelompok. */
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { CANVAS_COLORS, type CanvasColor } from "@/project-sidebar/canvas/canvas-color.js";
import type { RecordCanvasUndo } from "@/project-sidebar/canvas/canvas-history.js";

const LABEL_IDS = {
  red: "project.canvasColorRed",
  orange: "project.canvasColorOrange",
  green: "project.canvasColorGreen",
  blue: "project.canvasColorBlue",
  purple: "project.canvasColorPurple",
} as const;

export function CanvasColorMenuRow({
  kind,
  value,
  onChange,
  record,
  closeMenu,
}: {
  /** Menentukan rupa bulatan bawaan: kertas catatan atau blok kelompok. */
  kind: "note" | "group";
  value: CanvasColor | undefined;
  /** Hanya menulis warna, jadi Urungkan tidak menimpa teks, posisi, atau nama. */
  onChange(color: CanvasColor | undefined): void;
  record: RecordCanvasUndo;
  closeMenu(): void;
}) {
  const { intl } = useZCodeIntl();
  const pick = (color: CanvasColor | undefined) => {
    closeMenu();
    if (color === value) return;
    onChange(color);
    record(() => onChange(value));
  };
  return (
    <div
      className="fungu-canvas-colors"
      data-kind={kind}
      role="group"
      aria-label={intl.formatMessage({ id: "project.canvasColor" })}
    >
      {[undefined, ...CANVAS_COLORS].map((color) => {
        const label = intl.formatMessage({
          id: color ? LABEL_IDS[color] : "project.canvasColorDefault",
        });
        return (
          <button
            key={color ?? "default"}
            type="button"
            data-color={color}
            data-testid={`fungu-canvas-menu-color-${color ?? "default"}`}
            aria-label={label}
            aria-pressed={color === value}
            title={label}
            onClick={() => pick(color)}
          />
        );
      })}
    </div>
  );
}
