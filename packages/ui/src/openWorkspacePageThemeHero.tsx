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

function getThemeHeroPalette(theme: Theme): ThemeHeroPalette {
  // Fungu: hero login/open workspace pakai palet hangat amber-krem dari ikon Fungu
  // (docs/fungu/tema-warna.md), menggantikan gradasi biru/sky milik ZCode.
  switch (theme) {
    case "light":
      return {
        meshBase: "#faf7f2",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#ffffff_0%,#faf7f2_34%,#f7ecd4_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_18%_18%,rgba(255,255,255,0.9),transparent_24%),radial-gradient(circle_at_82%_16%,rgba(229,154,46,0.35),transparent_26%),radial-gradient(circle_at_68%_80%,rgba(184,111,12,0.2),transparent_28%)]",
        glowPrimary: "bg-[#E59A2E]/30 mix-blend-multiply",
        glowSecondary: "bg-[#F7ECD4]/70 mix-blend-multiply",
        heading: "text-stone-900",
        description: "text-stone-700/80",
      };
    case "zai-light":
      return {
        meshBase: "#faf7f2",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#ffffff_0%,#faf7f2_42%,#f7ecd4_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_18%_20%,rgba(255,255,255,0.9),transparent_24%),radial-gradient(circle_at_82%_14%,rgba(229,154,46,0.24),transparent_26%),radial-gradient(circle_at_70%_84%,rgba(184,111,12,0.16),transparent_30%)]",
        glowPrimary: "bg-[#E59A2E]/30 mix-blend-multiply",
        glowSecondary: "bg-[#F7ECD4]/80 mix-blend-multiply",
        heading: "text-[#0D0D0D]",
        description: "text-[#5C5C5C]",
      };
    case "zai-dark":
      return {
        meshBase: "#2e2414",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#1e1a16_0%,#241f1a_42%,#2e2414_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_18%_18%,rgba(229,154,46,0.18),transparent_24%),radial-gradient(circle_at_82%_12%,rgba(229,154,46,0.16),transparent_26%),radial-gradient(circle_at_66%_84%,rgba(184,111,12,0.22),transparent_28%)]",
        glowPrimary: "bg-[#E59A2E]/22 mix-blend-screen",
        glowSecondary: "bg-[#B86F0C]/18 mix-blend-screen",
        heading: "text-[#FAF7F2]",
        description: "text-[#AFA69A]",
      };
    case "dark":
    case "system":
    default:
      return {
        meshBase: "#171310",
        meshLight: "#e59a2e",
        panel:
          "bg-[linear-gradient(180deg,#171310_0%,#1e1a16_38%,#241f1a_72%,#2e2414_100%)] before:absolute before:inset-0 before:content-[''] before:bg-[radial-gradient(circle_at_16%_20%,rgba(250,247,242,0.08),transparent_22%),radial-gradient(circle_at_82%_14%,rgba(229,154,46,0.18),transparent_24%),radial-gradient(circle_at_68%_84%,rgba(184,111,12,0.16),transparent_28%),linear-gradient(180deg,rgba(255,255,255,0.04),rgba(255,255,255,0))]",
        glowPrimary: "bg-[#E59A2E]/20 mix-blend-screen",
        glowSecondary: "bg-[#B86F0C]/18 mix-blend-screen",
        heading: "text-[#FAF7F2]",
        description: "text-[#D6D3D1]/72",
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
