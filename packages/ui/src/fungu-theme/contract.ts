/**
 * Contract of the Fungu theme module (K-73, T-182).
 *
 * The module owns design tokens only — no components, no state, no business
 * logic. Importing the public entrypoint (`index.ts`) loads `fungu-theme.css`
 * once per renderer. The map (T-173/T-183) reads `var(--fungu-*)`; T-180 maps
 * the same values onto upstream `--ui-font-size` / `--text-ui-*` so the rest
 * of the app follows.
 *
 * Light values live on `:root`; dark values on `:root.dark`. `useTheme.ts`
 * toggles `dark` from System/Light/Dark and the OS preference (K-45).
 */

/** CSS file that declares the tokens. Import the module entrypoint instead. */
export const FUNGU_THEME_CSS_IMPORT = "./fungu-theme.css" as const;

/** Resolved theme mode the tokens support. */
export type FunguThemeMode = "light" | "dark";

/** Semantic token names. Use these instead of raw hex values in the map. */
export type FunguThemeTokenName =
  | "--fungu-shell"
  | "--fungu-bg"
  | "--fungu-surface"
  | "--fungu-surface-soft"
  | "--fungu-surface-hover"
  | "--fungu-surface-active"
  | "--fungu-ink"
  | "--fungu-ink-soft"
  | "--fungu-ink-faint"
  | "--fungu-line"
  | "--fungu-line-soft"
  | "--fungu-line-strong"
  | "--fungu-dot"
  | "--fungu-wire"
  | "--fungu-accent"
  | "--fungu-accent-strong"
  | "--fungu-accent-ink"
  | "--fungu-accent-soft"
  | "--fungu-accent-line"
  | "--fungu-on-accent"
  | "--fungu-selection"
  | "--fungu-selection-line"
  | "--fungu-run"
  | "--fungu-run-soft"
  | "--fungu-ask"
  | "--fungu-ask-soft"
  | "--fungu-wait"
  | "--fungu-wait-soft"
  | "--fungu-done"
  | "--fungu-done-soft"
  | "--fungu-error"
  | "--fungu-error-soft"
  | "--fungu-draft"
  | "--fungu-draft-soft"
  | "--fungu-online"
  | "--fungu-offline"
  | "--fungu-shadow-1"
  | "--fungu-shadow-2"
  | "--fungu-shadow-3"
  | "--fungu-ring-active"
  | "--fungu-scrim"
  | "--fungu-font-ui"
  | "--fungu-font-display"
  | "--fungu-font-mono"
  | "--fungu-text-2xs"
  | "--fungu-text-xs"
  | "--fungu-text-sm"
  | "--fungu-text-base"
  | "--fungu-text-lg"
  | "--fungu-text-xl"
  | "--fungu-leading-tight"
  | "--fungu-leading-normal"
  | "--fungu-radius-xs"
  | "--fungu-radius-sm"
  | "--fungu-radius-md"
  | "--fungu-radius-lg"
  | "--fungu-radius-xl"
  | "--fungu-radius-pill"
  | "--fungu-space-1"
  | "--fungu-space-2"
  | "--fungu-space-3"
  | "--fungu-space-4"
  | "--fungu-space-5"
  | "--fungu-space-6"
  | "--fungu-space-8"
  | "--fungu-dot-gap"
  | "--fungu-dot-size"
  | "--fungu-motion-duration"
  | "--fungu-motion-fast"
  | "--fungu-motion-ease";
