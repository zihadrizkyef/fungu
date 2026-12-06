import { createLucideIcon } from "lucide-react";

/**
 * Lucide 图标默认线宽的唯一来源。
 * App 的 Root 与分享页独立入口都通过 LucideProvider 注入这个值，
 * 避免两个入口各写一份导致同一组件的图标粗细不一致。
 */
export const DEFAULT_LUCIDE_STROKE_WIDTH = 1.5;

// Fungu 2026-12-06 (redesign toolbar): keempat ikon caption memakai geometri Windows 11
// (kotak sudut lurus 10 px, garis 1 px pada render 12 px). Path ditulis dalam viewBox 24
// supaya tetap bisa dipakai `createLucideIcon`; DesktopWindowControls merender `size-3`
// (12 px) dengan strokeWidth 2, sehingga garis di layar tetap ±1 px.
export const WindowMaximizeIcon = createLucideIcon("WindowMaximize", [
  ["rect", { x: "2", y: "2", width: "20", height: "20", key: "frame" }],
]);

export const WindowRestoreIcon = createLucideIcon("WindowRestore", [
  ["path", { d: "M8 3h13v13", key: "back" }],
  ["rect", { x: "3", y: "8", width: "13", height: "13", key: "front" }],
]);

export const WindowMinimizeIcon = createLucideIcon("WindowMinimize", [
  ["path", { d: "M2 12h20", key: "line" }],
]);

export const WindowCloseIcon = createLucideIcon("WindowClose", [
  ["path", { d: "M2 2 22 22", key: "first" }],
  ["path", { d: "M22 2 2 22", key: "second" }],
]);
