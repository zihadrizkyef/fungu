import type { ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";
import { useZCodeStore } from "@/store/StoreProvider.js";
import { normalizeThemePreference, resolveTheme } from "@/useTheme.js";
import type { Theme } from "@/useTheme.js";

interface ThemeHeroPalette {
  panel: string;
  meshBase: string;
  meshLight: string;
  glowPrimary: string;
  glowSecondary: string;
  heading: string;
  description: string;
}

/* Fungu patch (T-180): warm hero palette instead of the upstream blue mesh.
   Values mirror docs/DESIGN-SYSTEM.md; kept as literals because these are
   Tailwind arbitrary values inside a hook, not component CSS. */
function getThemeHeroPalette(theme: Theme): ThemeHeroPalette {
  switch (theme) {
    case "light":
    case "zai-light":
      return {
        meshBase: "#faf7f2",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#faf7f2_0%,#fbf8f3_42%,#f4efe6_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_18%_20%,rgba(255,255,255,0.8),transparent_24%),radial-gradient(circle_at_82%_14%,rgba(229,154,46,0.14),transparent_26%),radial-gradient(circle_at_70%_84%,rgba(124,108,240,0.1),transparent_30%)]",
        glowPrimary: "bg-[#e59a2e]/20 mix-blend-multiply",
        glowSecondary: "bg-[#7c6cf0]/12 mix-blend-multiply",
        heading: "text-[#2b2620]",
        description: "text-[#7a7064]",
      };
    case "dark":
    case "zai-dark":
    case "system":
    default:
      return {
        meshBase: "#1e1e1e",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#1e1e1e_0%,#262626_42%,#2c2c2c_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_18%_18%,rgba(229,154,46,0.12),transparent_24%),radial-gradient(circle_at_82%_12%,rgba(124,108,240,0.12),transparent_26%),radial-gradient(circle_at_66%_84%,rgba(229,154,46,0.08),transparent_28%)]",
        glowPrimary: "bg-[#e59a2e]/12 mix-blend-screen",
        glowSecondary: "bg-[#7c6cf0]/10 mix-blend-screen",
        heading: "text-[#e2e0dc]",
        description: "text-[#a19d96]",
      };
  }
}

export function useResolvedThemeHeroPalette(): ThemeHeroPalette {
  const theme = useZCodeStore((state) => state.theme);
  // 主题存储可能是旧值 light/dark，但实际应用的是 Zai Light/Zai Dark；
  // 背景调色板必须跟实际主题一致，否则登录页会出现蓝色渐变与页面主题不匹配。
  const appliedTheme =
    theme === "system"
      ? resolveTheme(theme) === "dark"
        ? "zai-dark"
        : "zai-light"
      : normalizeThemePreference(theme);

  return getThemeHeroPalette(appliedTheme);
}

export function ThemeHeroVisual(props: {
  className?: string;
  contentClassName?: string;
  children?: ReactNode;
}) {
  const palette = useResolvedThemeHeroPalette();

  return (
    <div className={cn("relative overflow-hidden", palette.panel, props.className)}>
      <div
        className={cn(
          "pointer-events-none absolute left-[-12%] top-[18%] h-[42rem] w-[42rem] rounded-full blur-3xl",
          palette.glowPrimary,
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute right-[-18%] bottom-[-14%] h-[36rem] w-[36rem] rounded-full blur-3xl",
          palette.glowSecondary,
        )}
      />
      {props.children ? (
        <div className={cn("relative z-10", props.contentClassName)}>{props.children}</div>
      ) : null}
    </div>
  );
}
