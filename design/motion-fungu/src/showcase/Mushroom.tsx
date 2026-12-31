import React, {useId} from 'react';

const CAP =
  'M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z';
const STEM =
  'M384 570H640C638 650 700 690 700 756C700 828 626 852 512 852S324 828 324 756C324 690 386 650 384 570Z';

/** Gambar yang sama dengan packages/ui/src/fungu-mushroom/Mushroom.tsx. `y` dalam satuan viewBox (1024). */
export const Mushroom: React.FC<{size: number; y?: number; sx?: number; sy?: number; rot?: number}> = ({
  size,
  y = 0,
  sx = 1,
  sy = 1,
  rot = 0,
}) => {
  const id = useId().replace(/[^\w-]/g, '');
  const air = Math.min(1, Math.abs(y) / 500);
  return (
    <svg viewBox="0 0 1024 1024" width={size} height={size} style={{display: 'block', overflow: 'visible'}}>
      <defs>
        <radialGradient id={`${id}t`} cx=".35" cy="0" r="1.15">
          <stop stopColor="#ffe3a3" />
          <stop offset=".5" stopColor="#f7b740" />
          <stop offset="1" stopColor="#e8952a" />
        </radialGradient>
        <linearGradient id={`${id}b`} x2="0" y2="1">
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#fbe6c2" />
        </linearGradient>
        <clipPath id={`${id}ct`}>
          <path d={CAP} />
        </clipPath>
        <clipPath id={`${id}cb`}>
          <path d={STEM} />
        </clipPath>
      </defs>
      <ellipse cx="512" cy="930" rx={190 * (1 - air * 0.45)} ry={34 * (1 - air * 0.45)} fill="#000" opacity={0.34 - air * 0.2} />
      <g transform={`translate(0 ${y}) translate(512 860) scale(${sx} ${sy}) translate(-512 -860) rotate(${rot} 512 510)`}>
        <g transform="translate(512 470) rotate(-13) scale(.94) translate(-512 -515)">
          <path d={STEM} fill="#d9a860" transform="translate(0 34)" />
          <path d={STEM} fill={`url(#${id}b)`} />
          <g clipPath={`url(#${id}cb)`}>
            <path d="M280 560H744V676C600 712 424 712 280 676Z" fill="#c98a3c" fillOpacity=".38" />
          </g>
          <path d={CAP} fill="#a8621a" transform="translate(0 40)" />
          <path d={CAP} fill={`url(#${id}t)`} />
          <g clipPath={`url(#${id}ct)`}>
            <g fill="#fffaf0" fillOpacity=".82">
              <circle cx="672" cy="336" r="96" />
              <circle cx="292" cy="424" r="68" />
              <circle cx="470" cy="222" r="46" />
              <circle cx="858" cy="512" r="50" />
              <circle cx="478" cy="548" r="38" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
};
