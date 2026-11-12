/**
 * fungu-theme standard usage example: agents copy this shape.
 *
 * Components never write raw hex values for Fungu surfaces; they read the
 * semantic token so light/dark and T-180's global skin stay in sync.
 */
export const exampleFunguCardStyle = {
  background: "var(--fungu-surface)",
  borderColor: "var(--fungu-line)",
  borderRadius: "var(--fungu-radius-lg)",
  boxShadow: "var(--fungu-shadow-1)",
  color: "var(--fungu-ink)",
} as const;

export const exampleFunguCardMetaStyle = {
  color: "var(--fungu-ink-faint)",
  fontFamily: "var(--fungu-font-ui)",
} as const;
