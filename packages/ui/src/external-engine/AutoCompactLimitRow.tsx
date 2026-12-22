/**
 * Fungu: baris "Auto-compact at" di panel Context (docs/fungu/batas-auto-compact.md).
 * Nilainya setelan yang sama dengan halaman Pengaturan; komponen ini tidak menyimpan apa pun.
 */
import {
  DEFAULT_EXTERNAL_ENGINE_AUTO_COMPACT_TOKENS as AUTO_TOKENS,
  EXTERNAL_ENGINE_AUTO_COMPACT_TOKEN_OPTIONS,
} from "@zcode/shared";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.js";
import type { useZCodeIntl } from "@/i18n/IntlProvider.js";

export function formatAutoCompactTokens(tokens: number): string {
  return tokens >= 1_000_000 ? `${tokens / 1_000_000}M` : `${tokens / 1_000}K`;
}

/** "Auto" (default) di atas, lalu dari yang terbesar; "ikuti mesin" (0) paling bawah. */
const MENU_OPTIONS = [
  AUTO_TOKENS,
  ...EXTERNAL_ENGINE_AUTO_COMPACT_TOKEN_OPTIONS.filter((t) => t > 0 && t !== AUTO_TOKENS).sort(
    (a, b) => b - a,
  ),
  0,
];

export function AutoCompactLimitRow({
  value,
  used,
  intl,
  onChange,
  onMenuOpenChange,
}: {
  value: number;
  /** Token konteks terpakai sekarang; `null` = belum diketahui. */
  used: number | null;
  intl: ReturnType<typeof useZCodeIntl>["intl"];
  onChange: (tokens: number) => void;
  onMenuOpenChange: (open: boolean) => void;
}) {
  const label = (tokens: number): string => {
    if (tokens === 0) {
      return intl.formatMessage({ id: "settings.externalEngineAutoCompact.engine" });
    }
    const size = formatAutoCompactTokens(tokens);
    return tokens === AUTO_TOKENS
      ? intl.formatMessage({ id: "chat.autoCompact.auto" }, { value: size })
      : size;
  };

  return (
    <div className="space-y-1">
      <div className="flex min-w-0 items-center gap-3">
        <span className="min-w-0 truncate text-ui-sm text-foreground">
          {intl.formatMessage({ id: "chat.autoCompact.title" })}
        </span>
        <Select
          value={String(value)}
          onValueChange={(next) => onChange(Number(next))}
          onOpenChange={onMenuOpenChange}
        >
          <SelectTrigger variant="ghost" size="sm" className="ml-auto shrink-0">
            <SelectValue>{label(value)}</SelectValue>
          </SelectTrigger>
          <SelectContent position="popper" align="end" side="top">
            {MENU_OPTIONS.map((tokens) => {
              const compactsNow = tokens > 0 && used !== null && used >= tokens;
              const note = compactsNow
                ? "chat.autoCompact.compactsNow"
                : tokens === AUTO_TOKENS
                  ? "chat.autoCompact.recommended"
                  : null;
              return (
                <SelectItem className="pr-8" key={tokens} value={String(tokens)}>
                  <span className={compactsNow ? "text-foreground-subtlest" : undefined}>
                    {label(tokens)}
                  </span>
                  {note ? (
                    <span className="ml-3 text-ui-sm text-foreground-subtlest">
                      {intl.formatMessage({ id: note })}
                    </span>
                  ) : null}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
      </div>
      <p className="text-ui-sm text-foreground-subtlest">
        {intl.formatMessage({ id: "chat.autoCompact.hint" })}
      </p>
    </div>
  );
}
