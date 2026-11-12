# fungu-theme

Design tokens for Fungu's own visual identity (K-73). Born with the project map
(T-182), promoted to the whole app by T-180.

This module is **tokens only**: no components, no state, no business logic. The
public entrypoint imports `fungu-theme.css` once per renderer; the map
(T-173/T-183) reads `var(--fungu-*)` and never writes raw hex values.

Invariants:

- **Light on `:root`, dark on `:root.dark`.** `useTheme.ts` toggles `dark` from
  System/Light/Dark and the OS preference (K-45). Do not add a theme toggle.
- **Upstream typography stays the pipe.** Components keep using `text-ui-*`;
  `--fungu-text-*` are the values T-180 maps onto `--ui-font-size` /
  `--text-ui-*`. Do not use raw `text-sm` / `text-xs` in Fungu components.
- **Motion is 400 ms for position/shape** (`--fungu-motion-duration`,
  `--fungu-motion-ease`). Drag and zoom must bypass transitions (K-09);
  `prefers-reduced-motion` is handled by the component.
- **No network assets.** Font stacks are system fonts; the dot grid is a CSS
  radial-gradient (`--fungu-dot`, `--fungu-dot-gap`, `--fungu-dot-size`).
- **The mockup is the reference:** `design/acuan/Fungu Peta Fungu.html` shows
  every token and component state. Change the token file and the mockup in the
  same change so the approval artifact never drifts.

Where other modules meet this one:

- `project-sidebar/workspace-map/` imports the public entrypoint and consumes
  the tokens. It does not redefine colours locally.
- T-180 imports the same CSS into the app theme layer and maps upstream
  semantic tokens to these values. Do not duplicate the palette there.
