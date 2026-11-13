import type { ReactNode } from "react";
import { cn } from "@/components/lib/utils.js";

interface RootStartupLoadingProps {
  label: string;
  children?: ReactNode;
  busy?: boolean;
}

export function RootStartupLoading({ label, children, busy = true }: RootStartupLoadingProps) {
  return (
    <div
      // Web 端全局 html/body/#root 为 Electron 透明背景让路，React 接管后会替换 HTML 启动壳。
      // 这里必须由阻塞态自身承接主题背景，否则远控链接会在 Root 恢复期间继续露出浏览器白底。
      className="flex h-full min-h-dvh flex-col items-center justify-center gap-6 bg-background text-foreground"
      role="status"
      aria-busy={busy}
      aria-label={label}
      data-testid="root-startup-loading"
    >
      <ZCodeStartupLogoBadge />
      {children}
    </div>
  );
}

/** 初始化与引导共用品牌图标，保持底色、描边、圆角和标志比例一致。 */
export function ZCodeStartupLogoBadge({
  animated = true,
  size = "default",
}: {
  animated?: boolean;
  size?: "default" | "titlebar";
}) {
  return (
    <div
      data-desktop-logo-badge={size === "titlebar" ? "true" : undefined}
      className={cn(
        "relative flex items-center justify-center bg-[linear-gradient(180deg,#000000_0%,#151718_100%)] text-[#ffffff] before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:border before:border-[rgba(255,255,255,0.1)] before:content-['']",
        size === "titlebar"
          ? "size-5 rounded shadow-sm/20 before:border-white/20"
          : "size-24 rounded-3xl shadow-xl/20",
      )}
    >
      {/* Button 会给 SVG 默认尺寸；紧凑 Logo 显式恢复自动高度，保持标志原始比例。 */}
      <ZCodeStartupLogo
        className={size === "titlebar" ? "size-auto w-3.25" : "h-auto w-14"}
        animated={animated}
      />
    </div>
  );
}

export function ZCodeStartupLogo({
  className,
  animated = true,
}: {
  className?: string;
  animated?: boolean;
}) {
  // viewBox is tight to the mushroom box (x 160–864, y 220–830) so the icon renders whole.
  // The old 256×218 viewBox with scale(0.33) clipped the right side and the bottom.
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="704"
      height="610"
      fill="none"
      viewBox="160 220 704 610"
      className={cn("shrink-0 text-current", className)}
      aria-hidden="true"
      focusable="false"
    >
      {animated ? (
        <animate
          attributeName="opacity"
          begin="3s"
          dur="1.8s"
          repeatCount="indefinite"
          values="1;0.4;1"
        />
      ) : null}
      {/* Ikon Fungu: jamur amber dengan node tree di topinya (design/ikon/fungu-ikon.svg). */}
      <path
        d="M400 580H624C620 690 640 760 664 806Q674 830 644 830H380Q350 830 360 806C384 760 404 690 400 580Z"
        fill="#faf7f2"
      />
      <path
        d="M160 570C160 360 320 220 512 220C704 220 864 360 864 570Q864 612 822 612H202Q160 612 160 570Z"
        fill="#e59a2e"
      />
      <g stroke="#b86f0c" strokeWidth="20" strokeLinecap="round" fill="none">
        <path d="M512 372L352 492" />
        <path d="M512 372L690 470" />
      </g>
      <g fill="#faf7f2">
        <circle cx="512" cy="372" r="62" />
        <circle cx="352" cy="492" r="44" />
        <circle cx="690" cy="470" r="48" />
      </g>
    </svg>
  );
}
