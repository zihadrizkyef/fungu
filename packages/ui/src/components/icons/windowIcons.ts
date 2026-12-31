import { createLucideIcon, type IconNode } from "lucide-react";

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

// 四种面板状态共用设计稿外框，颜色由 Lucide 的 currentColor 继承主题。
// 修复原因：path 写死线宽会覆盖组件传参；统一从外层 SVG 继承 Provider 默认值或调用方的线宽。
const PANEL_FRAME: IconNode[number] = [
  "path",
  {
    d: "M7 21H17C19.2091 21 21 19.2091 21 17V7C21 4.79086 19.2091 3 17 3H7C4.79086 3 3 4.79086 3 7V17C3 19.2091 4.79086 21 7 21Z",
    key: "frame",
  },
];

export const PanelLeftExpanded = createLucideIcon("PanelLeftExpanded", [
  PANEL_FRAME,
  ["path", { d: "M9 3V21", key: "divider" }],
]);

export const PanelLeftCollapsed = createLucideIcon("PanelLeftCollapsed", [
  PANEL_FRAME,
  ["path", { d: "M7 7V17", key: "divider" }],
]);

export const PanelRightExpanded = createLucideIcon("PanelRightExpanded", [
  PANEL_FRAME,
  ["path", { d: "M15 3V21", key: "divider" }],
]);

export const PanelRightCollapsed = createLucideIcon("PanelRightCollapsed", [
  PANEL_FRAME,
  ["path", { d: "M17 7V17", key: "divider" }],
]);

// 完整视图入口与退出使用相向的直角，保持用户提供的路径。
export const PanelFullViewEnter = createLucideIcon("PanelFullViewEnter", [
  ["path", { d: "M13 5H19V11", key: "top" }],
  ["path", { d: "M11 19H5V13", key: "bottom" }],
]);

export const PanelFullViewExit = createLucideIcon("PanelFullViewExit", [
  ["path", { d: "M20 10H14V4", key: "top" }],
  ["path", { d: "M4 14H10V20", key: "bottom" }],
]);
