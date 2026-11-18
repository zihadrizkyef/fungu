import type { ReactNode } from "react";
// Fungu (T-254): shared list/header skin (MCP, Skills, Plugins, Hooks).
import "./fungu-provider-mcp-skin.css";

export function SettingsResourceGroupHeader({
  actions,
  count,
  title,
}: {
  actions?: ReactNode;
  count: number;
  title: string;
}) {
  const heading = (
    <h3
      className="flex h-7 items-center gap-1.5 text-ui-base font-medium text-foreground"
      data-fungu-resource-heading
    >
      {title}
      <span className="text-ui-sm font-normal text-foreground-subtle" data-fungu-resource-count>
        {count}
      </span>
    </h3>
  );
  return actions ? (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {heading}
      {actions}
    </div>
  ) : (
    heading
  );
}

export function SettingsResourceList<T>({
  getKey,
  items,
  renderItem,
}: {
  getKey: (item: T) => string;
  items: readonly T[];
  renderItem: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-xl bg-surface" data-fungu-resource-list>
      {items.map((item, index) => (
        <div key={getKey(item)}>
          {index > 0 ? (
            <div className="h-px bg-border/50" aria-hidden="true" data-fungu-resource-divider />
          ) : null}
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}
