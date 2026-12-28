import { useLayoutEffect, useRef, type RefObject } from "react";

const GLIDE_TIMING = { duration: 280, easing: "cubic-bezier(0.23, 1, 0.32, 1)" };

/**
 * 首发后 composer 从居中草稿位置滑到底部（FLIP）。居中期间持续记录输入区位置，
 * 布局切换提交后、绘制前从旧位置过渡到新位置；composer 本身不重挂。
 */
export function useComposerDockGlide(
  dockRef: RefObject<HTMLDivElement | null>,
  centered: boolean,
  shouldGlide: (() => boolean) | undefined,
): void {
  const centeredRectRef = useRef<{ bottom: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const dock = dockRef.current;
    const content = dock?.firstElementChild;
    if (!dock || !(content instanceof HTMLElement)) return;

    if (centered) {
      const record = () => {
        const { bottom, width } = content.getBoundingClientRect();
        centeredRectRef.current = { bottom, width };
      };
      record();
      if (typeof ResizeObserver === "undefined") return;
      // 打字撑高与窗口缩放不一定触发本组件重渲染，单独观察尺寸。
      const observer = new ResizeObserver(record);
      observer.observe(content);
      if (dock.parentElement) observer.observe(dock.parentElement);
      return () => observer.disconnect();
    }

    const from = centeredRectRef.current;
    centeredRectRef.current = null;
    if (!from || !shouldGlide?.() || typeof content.animate !== "function") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = content.getBoundingClientRect();
    dock.animate(
      [{ transform: `translateY(${from.bottom - to.bottom}px)` }, { transform: "none" }],
      GLIDE_TIMING,
    );
    content.animate(
      [
        { width: `${from.width}px`, maxWidth: `${from.width}px` },
        { width: `${to.width}px`, maxWidth: `${to.width}px` },
      ],
      GLIDE_TIMING,
    );
  });
}
