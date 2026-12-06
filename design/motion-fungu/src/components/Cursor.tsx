import React from 'react';
import {C} from '../theme';

/** Kursor panah untuk menunjukkan aksi (klik kiri/kanan). */
export const Cursor: React.FC<{x: number; y: number; opacity: number; click?: number}> = ({
  x,
  y,
  opacity,
  click = 0,
}) => (
  <div
    style={{
      position: 'absolute',
      left: x,
      top: y,
      opacity,
      transform: `scale(${1 - click * 0.14})`,
      filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.55))',
      zIndex: 9,
      pointerEvents: 'none',
    }}
  >
    <svg width="17" height="22" viewBox="0 0 17 22" fill="none">
      <path
        d="M1.5 1.2 15 12.1H8.6l-2.4 7L1.5 1.2Z"
        fill={C.cream}
        stroke="#14110d"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
    </svg>
    {click > 0.02 ? (
      <div
        style={{
          position: 'absolute',
          left: -10,
          top: -10,
          width: 24,
          height: 24,
          borderRadius: 99,
          border: `1.5px solid rgba(229,154,46,${0.75 * (1 - click)})`,
          transform: `scale(${0.4 + click * 1.1})`,
          opacity: 1 - click,
        }}
      />
    ) : null}
  </div>
);
