import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "motion/react";

/**
 * Fungu: transisi masuk/keluar bersama (docs/fungu/animasi.md).
 *
 * - `fade`: hanya opacity.
 * - `rise`: opacity + naik 10px berpegas (banner, bar, panel).
 * - `pop`: opacity + skala 0.9 berpegas (chip, kartu kecil).
 * - `collapse`: opacity + tinggi, untuk area yang tidak boleh membuat layout melompat.
 */
export type PresenceVariant = "fade" | "rise" | "pop" | "collapse";

const EASE_OUT = [0.23, 1, 0.32, 1] as const;
/** Lentur: puncak lewat ~16% lalu diam dalam ~480ms; opacity dan tinggi tidak ikut memantul. */
const SPRING = { type: "spring", stiffness: 840, damping: 29 } as const;
const ENTER_TRANSITION = {
  default: { duration: 0.2, ease: EASE_OUT },
  height: { duration: 0.24, ease: EASE_OUT },
  transform: SPRING,
} as const;
const EXIT_SECONDS = 0.16;

const STATES: Record<PresenceVariant, { hidden: TargetAndTransition; shown: TargetAndTransition }> =
  {
    fade: { hidden: { opacity: 0 }, shown: { opacity: 1 } },
    rise: {
      hidden: { opacity: 0, transform: "translateY(10px)" },
      shown: { opacity: 1, transform: "translateY(0px)" },
    },
    pop: {
      hidden: { opacity: 0, transform: "scale(0.9)" },
      shown: { opacity: 1, transform: "scale(1)" },
    },
    collapse: {
      hidden: { opacity: 0, height: 0, overflow: "hidden" },
      // overflow dikembalikan setelah selesai supaya focus ring dan popover anak tidak terpotong.
      shown: { opacity: 1, height: "auto", transitionEnd: { overflow: "visible" } },
    },
  };

export interface PresenceProps {
  show: boolean;
  variant?: PresenceVariant;
  className?: string;
  /** Gerak keluar bila berbeda dari gerak masuk (mis. masuk `rise`, keluar `collapse`). */
  exitVariant?: PresenceVariant;
  /** Animasikan juga saat mount pertama (default: tidak, agar buka sesi tidak berkedip). */
  appear?: boolean;
  children: ReactNode;
}

/** Props motion satu varian; dipakai juga oleh elemen yang harus tetap `li`/elemen sendiri. */
export function usePresenceMotion(variant: PresenceVariant, exitVariant = variant) {
  const reduceMotion = useReducedMotion() === true;
  // Reduced motion: tetap ada fade (membantu pemahaman), tanpa gerak posisi atau tinggi.
  const { hidden, shown } = STATES[reduceMotion ? "fade" : variant];
  const exitState = STATES[reduceMotion ? "fade" : exitVariant].hidden;
  return {
    initial: hidden,
    animate: { ...shown, transition: ENTER_TRANSITION },
    exit: {
      ...exitState,
      // Elemen yang sedang keluar tidak boleh menerima klik.
      pointerEvents: "none" as const,
      transition: { duration: EXIT_SECONDS, ease: EASE_OUT },
    },
  };
}

/** Anak daftar ber-`key`; harus berada di dalam `PresenceList`. */
export function PresenceItem({
  variant = "pop",
  className,
  children,
}: {
  variant?: PresenceVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div className={className} {...usePresenceMotion(variant)}>
      {children}
    </motion.div>
  );
}

/** Daftar ber-`key`; isi yang sudah ada saat mount tidak dianimasikan. */
export function PresenceList({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>;
}

/**
 * Saat `show` menjadi false, anak terakhir dipertahankan AnimatePresence sampai animasi keluar
 * selesai, jadi pemanggil boleh memberi `children` null pada render yang sama.
 */
export function Presence({
  show,
  variant = "rise",
  exitVariant,
  className,
  appear,
  children,
}: PresenceProps) {
  const motionProps = usePresenceMotion(variant, exitVariant);
  return (
    <AnimatePresence initial={appear === true}>
      {show ? (
        <motion.div className={className} {...motionProps}>
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
