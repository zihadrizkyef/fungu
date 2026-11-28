// Fungu: visual + interaksi banner kuota Claude dengan opsi lanjut otomatis
// (docs/fungu/claude-quota-continue.md). State di sini hanya untuk fixture.
import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ClaudeQuotaContinueBanner } from "@/claude-subscription/ClaudeQuotaContinueBanner.js";
import type { ClaudeQuotaContinueEntry } from "@/claude-subscription/claudeQuotaContinue.js";
import { ZCodeIntlProvider } from "@/i18n/IntlProvider.js";
import "@/styles.css";

const params = new URLSearchParams(location.search);
const theme = params.get("theme");
document.documentElement.className =
  theme === "light" ? "light theme-zai-light" : "dark theme-zai-dark";

const now = Date.now();
const baseEntry: ClaudeQuotaContinueEntry = {
  episode: "fungu.claude.quotaExhausted|fixture",
  enabled: false,
  resetAt: now + 2 * 60 * 60_000,
  limit: "five_hour",
  nextAttemptAt: null,
  attempts: 0,
  inFlight: false,
  waitingSince: now,
  dismissed: false,
};

function InteractiveQuotaBanner() {
  const [entry, setEntry] = useState<ClaudeQuotaContinueEntry>(baseEntry);
  return (
    <div data-testid="quota-interactive">
      <ClaudeQuotaContinueBanner
        entry={entry}
        exhausted={false}
        onEnabledChange={(enabled) =>
          setEntry((current) => ({
            ...current,
            enabled,
            nextAttemptAt: enabled ? Date.now() + 5 * 60_000 : null,
          }))
        }
        onRetryNow={() => undefined}
        onDismiss={() => setEntry((current) => ({ ...current, dismissed: true }))}
      />
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ZCodeIntlProvider initialLocale={params.get("locale") ?? "en-US"}>
    <main className="min-h-screen bg-background p-6 text-foreground">
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
        <InteractiveQuotaBanner />
        <div data-testid="quota-waiting">
          <ClaudeQuotaContinueBanner
            entry={{
              ...baseEntry,
              enabled: true,
              nextAttemptAt: now + 5 * 60_000,
              attempts: 1,
            }}
            exhausted={false}
            onEnabledChange={() => undefined}
            onRetryNow={() => undefined}
            onDismiss={() => undefined}
          />
        </div>
        <div data-testid="quota-unknown-reset">
          <ClaudeQuotaContinueBanner
            entry={{ ...baseEntry, enabled: true, resetAt: null, nextAttemptAt: now + 5 * 60_000 }}
            exhausted={false}
            onEnabledChange={() => undefined}
            onRetryNow={() => undefined}
            onDismiss={() => undefined}
          />
        </div>
        <div data-testid="quota-stopped">
          <ClaudeQuotaContinueBanner
            entry={{ ...baseEntry, enabled: true }}
            exhausted
            onEnabledChange={() => undefined}
            onRetryNow={() => undefined}
            onDismiss={() => undefined}
          />
        </div>
      </div>
    </main>
  </ZCodeIntlProvider>,
);
