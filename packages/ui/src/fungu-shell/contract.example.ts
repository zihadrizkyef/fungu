/**
 * fungu-shell 标准调用示例：agent 靠模仿写代码，这里放的就是该模仿的那份。
 */
import { createElement, type ReactElement } from "react";
import { FunguTitleBar, type FunguTitleBarProps } from "./index.js";

export function exampleFunguShell(props: FunguTitleBarProps): ReactElement {
  // 壳只在桌面分支渲染一次；view 状态和动作全部由调用方提供。
  return createElement(FunguTitleBar, props);
}
