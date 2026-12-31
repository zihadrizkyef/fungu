import { useId, type ReactNode } from "react";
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
        "relative flex items-center justify-center bg-[linear-gradient(#5a9c70,#2a5c41)] text-[#ffffff] before:pointer-events-none before:absolute before:inset-0 before:rounded-[inherit] before:border before:border-[rgba(255,255,255,0.1)] before:content-['']",
        size === "titlebar"
          ? "size-5 rounded shadow-sm/20 before:border-white/20"
          : "size-24 rounded-3xl shadow-xl/20",
      )}
    >
      {/* Button 会给 SVG 默认尺寸；紧凑 Logo 显式恢复自动高度，保持标志原始比例。 */}
      <ZCodeStartupLogo
        className={size === "titlebar" ? "size-auto w-3.75" : "h-auto w-18"}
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
  // Logo bisa tampil beberapa kali sekaligus; id gradien harus unik per instance.
  const id = useId();
  const capId = `${id}-cap`;
  const stemId = `${id}-stem`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="786"
      height="716"
      fill="none"
      viewBox="120 112 786 716"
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
      <defs>
        <radialGradient id={capId} cx=".35" cy="0" r="1.15">
          <stop stopColor="#ffe3a3" />
          <stop offset=".5" stopColor="#f7b740" />
          <stop offset="1" stopColor="#e8952a" />
        </radialGradient>
        <linearGradient id={stemId} x2="0" y2="1">
          <stop stopColor="#fffaf0" />
          <stop offset="1" stopColor="#fbe6c2" />
        </linearGradient>
      </defs>
      <g transform="translate(512 470) rotate(-13) scale(.94) translate(-512 -515)">
        <path
          d="M384 570H640C638 650 700 690 700 756C700 828 626 852 512 852S324 828 324 756C324 690 386 650 384 570Z"
          fill="#d9a860"
          transform="translate(0 34)"
        />
        <path
          d="M384 570H640C638 650 700 690 700 756C700 828 626 852 512 852S324 828 324 756C324 690 386 650 384 570Z"
          fill={`url(#${stemId})`}
        />
        <path
          d="M384 570C385.2 618 363.4 651.6 345.7 685.1C430 712 594 712 678.3 685.1C660.6 651.6 638.8 618 640 570Z"
          fill="#c98a3c"
          opacity=".38"
        />
        <path
          d="M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z"
          fill="#a8621a"
          transform="translate(0 40)"
        />
        <path
          d="M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z"
          fill={`url(#${capId})`}
        />
        <g fill="#fffaf0" opacity=".82">
          <circle cx="672" cy="336" r="96" />
          <circle cx="292" cy="424" r="68" />
          <circle cx="470" cy="222" r="46" />
          <circle cx="858" cy="512" r="50" />
          <circle cx="478" cy="548" r="38" />
        </g>
      </g>
    </svg>
  );
}
