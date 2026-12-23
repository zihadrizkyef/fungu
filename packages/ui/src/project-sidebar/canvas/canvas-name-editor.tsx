/** Fungu: kotak teks nama di dalam node (kelompok dan chat). */
import { useRef } from "react";

/**
 * Enter atau blur menyimpan, Esc membatalkan (`null`). `byKey` menandai selesai lewat keyboard,
 * saat fokus perlu dikembalikan ke node.
 */
export function CanvasNameEditor({
  className,
  testId,
  initialValue,
  label,
  onCommit,
}: {
  className: string;
  testId: string;
  initialValue: string;
  /** Dipakai sebagai placeholder dan nama aksesibel. */
  label: string;
  onCommit(value: string | null, byKey: boolean): void;
}) {
  // Unmount input ikut memicu blur; tanpa penjaga ini nama tersimpan dua kali atau Esc tersimpan.
  const committedRef = useRef(false);
  const commit = (value: string | null, byKey: boolean) => {
    if (committedRef.current) return;
    committedRef.current = true;
    onCommit(value, byKey);
  };
  return (
    <input
      className={className}
      data-testid={testId}
      defaultValue={initialValue}
      placeholder={label}
      aria-label={label}
      autoFocus
      onPointerDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      // Klik kanan di kotak teks bukan menu node.
      onContextMenu={(event) => event.stopPropagation()}
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => commit(event.currentTarget.value, false)}
      onKeyDown={(event) => {
        // Semua tombol berhenti di sini: pintasan node, kanvas, dan Esc panel chat tidak ikut.
        event.stopPropagation();
        // Enter saat IME masih menyusun huruf hanya memilih kandidat, bukan menyimpan nama.
        if (event.nativeEvent.isComposing) return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        commit(event.key === "Enter" ? event.currentTarget.value : null, true);
      }}
    />
  );
}
