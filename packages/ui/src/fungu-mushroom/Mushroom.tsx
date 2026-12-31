import { useEffect, useId, useLayoutEffect, useRef, type Ref } from "react";
import {
  consumeDraftDeparture,
  isComposerWriting,
  rememberDraftDeparture,
  rememberWorkDeparture,
} from "./composerMushroom.js";
import { flyTo, hop } from "./mushroomMotion.js";

const CAP =
  "M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z";
const STEM =
  "M384 570H640C638 650 700 690 700 756C700 828 626 852 512 852S324 828 324 756C324 690 386 650 384 570Z";
const WORK_HOP_INTERVAL_MS = 1150;

/** Gambar yang sama dengan ikon aplikasi (design/ikon/ikon-kanvas/melompat.svg), tanpa kotaknya. */
function MushroomArt({ svgRef }: { svgRef: Ref<SVGSVGElement> }) {
  const id = useId().replace(/[^\w-]/g, "");
  return (
    <svg
      ref={svgRef}
      aria-hidden="true"
      viewBox="0 0 1024 1024"
      className="block size-full overflow-visible"
    >
      <defs>
        <radialGradient id={`${id}-cap`} cx=".35" cy="0" r="1.15">
          <stop stopColor="#ffe3a3" />
          <stop offset=".5" stopColor="#f7b740" />
          <stop offset="1" stopColor="#e8952a" />
        </radialGradient>
        <linearGradient id={`${id}-stem`} x2="0" y2="1">
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#fbe6c2" />
        </linearGradient>
        <clipPath id={`${id}-cap-clip`}>
          <path d={CAP} />
        </clipPath>
        <clipPath id={`${id}-stem-clip`}>
          <path d={STEM} />
        </clipPath>
      </defs>
      <ellipse
        data-mushroom-shadow=""
        className="fungu-mushroom-shadow"
        cx="512"
        cy="930"
        rx="190"
        ry="34"
      />
      <g data-mushroom-leap="" className="fungu-mushroom-leap">
        <g transform="translate(512 470) rotate(-13) scale(.94) translate(-512 -515)">
          <path d={STEM} fill="#d9a860" transform="translate(0 34)" />
          <path d={STEM} fill={`url(#${id}-stem)`} />
          <g clipPath={`url(#${id}-stem-clip)`}>
            <path d="M280 560H744V676C600 712 424 712 280 676Z" fill="#c98a3c" fillOpacity=".38" />
          </g>
          <path d={CAP} fill="#a8621a" transform="translate(0 40)" />
          <path d={CAP} fill={`url(#${id}-cap)`} />
          <g clipPath={`url(#${id}-cap-clip)`}>
            <g fill="#fffaf0" fillOpacity=".82">
              <circle cx="672" cy="336" r="96" />
              <circle cx="292" cy="424" r="68" />
              <circle cx="470" cy="222" r="46" />
              <circle cx="858" cy="512" r="50" />
              <circle cx="478" cy="548" r="38" />
            </g>
            <path
              d={CAP}
              fill="none"
              stroke="#fff"
              strokeOpacity=".5"
              strokeWidth="16"
              transform="translate(0 6)"
              style={{ clipPath: "inset(0 0 50% 0)" }}
            />
          </g>
        </g>
      </g>
    </svg>
  );
}

/** Jamur di atas sapaan draf. Mainan untuk mouse saja, jadi tidak masuk urutan Tab. */
export function DraftMushroom({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const taps = useRef({ count: 0, at: 0 });

  useEffect(() => {
    if (svgRef.current) hop(svgRef.current, { height: 150, spores: 5 });
  }, []);
  useLayoutEffect(() => {
    const svg = svgRef.current;
    // Cleanup layout berjalan sebelum node dilepas, jadi posisinya masih bisa diukur.
    return () => {
      if (svg) rememberDraftDeparture(svg);
    };
  }, []);

  const bounce = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const now = performance.now();
    const count = now - taps.current.at < 900 ? taps.current.count + 1 : 1;
    taps.current = { count, at: now };
    if (count % 3 === 0) hop(svg, { height: 430, spin: 360, duration: 980, spores: 9 });
    else hop(svg, { height: 170 + (count % 3) * 60, spores: 5 });
  };

  return (
    <button
      type="button"
      aria-hidden="true"
      tabIndex={-1}
      data-fungu-draft-mushroom=""
      className={className}
      // Fokus tetap di composer saat jamur diklik.
      onMouseDown={(event) => event.preventDefault()}
      onClick={bounce}
    >
      <MushroomArt svgRef={svgRef} />
    </button>
  );
}

/** Jamur di baris "Working": memantul selama agent bekerja, diam selama composer berisi teks. */
export function WorkingMushroom({ className }: { className?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const departure = consumeDraftDeparture();
    const stopFlight = departure ? flyTo(departure, svg) : undefined;
    const timer = window.setInterval(() => {
      if (document.hidden || svg.style.visibility === "hidden" || isComposerWriting(svg)) return;
      hop(svg, { height: 330 });
    }, WORK_HOP_INTERVAL_MS);
    return () => {
      window.clearInterval(timer);
      stopFlight?.();
      rememberWorkDeparture(svg);
    };
  }, []);

  return (
    <span aria-hidden="true" className={className}>
      <MushroomArt svgRef={svgRef} />
    </span>
  );
}
