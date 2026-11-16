import { useCallback, useEffect, useState } from "react";
import type { ClaudeCliView } from "@zcode/shared/claude-cli";
import { tampilkanStatusClaudeCli, type TampilanClaudeCli } from "@zcode/shared/claude-cli";
import { Switch } from "@/components/ui/switch.js";
import { Button } from "@/components/ui/button.js";
import { toast } from "@/components/ui/toast.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { useServices } from "@/hooks/useServices.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { logger } from "@/logger.js";

type Nada = "siap" | "tunggu" | "galat" | "netral";

function nadaBinary(tampilan: TampilanClaudeCli): Nada {
  if (tampilan.binary.status === "ada") return "siap";
  if (tampilan.binary.status === "belum-diperiksa") return "netral";
  return "galat";
}

function nadaLogin(tampilan: TampilanClaudeCli): Nada {
  switch (tampilan.login?.status) {
    case "sudah-login":
      return "siap";
    case "kedaluwarsa":
    case "belum-login":
      return "tunggu";
    case "tidak-diketahui":
      return "netral";
    default:
      return "netral";
  }
}

const TITIK: Record<Nada, string> = {
  siap: "bg-success",
  tunggu: "bg-warning",
  galat: "bg-destructive",
  netral: "bg-muted-foreground/40",
};

/**
 * Sakelar "Langganan Claude" di Pengaturan → Model (T-207, mockup `design/acuan/Fungu Langganan Claude.html`).
 * Nyala/mati tersimpan di AppSettings. Status binary dan login dari `claude-cli-service`.
 * Tombol Login menjalankan `claude auth login` milik user; Fungu tidak membaca token.
 */
export function ClaudeSubscriptionSetting() {
  const { intl } = useZCodeIntl();
  const { settings, update } = useSettings();
  const claudeCliService = useServices().claudeCliService;
  const nyala = settings?.claudeSubscriptionEnabled === true;
  const [view, setView] = useState<ClaudeCliView | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [menyimpan, setMenyimpan] = useState(false);

  const periksa = useCallback(async () => {
    if (!claudeCliService) return;
    try {
      setView(await claudeCliService.getView());
    } catch (cause) {
      logger.warn("[settings] cek Claude CLI gagal", { error: String(cause) });
    }
  }, [claudeCliService]);

  // Status hanya diperiksa saat sakelar nyala: mati tidak perlu menjalankan `claude`.
  useEffect(() => {
    if (!nyala || !claudeCliService) return;
    void periksa();
    const langganan = claudeCliService.onDidChange((next) => setView(next));
    return () => langganan.dispose();
  }, [nyala, claudeCliService, periksa]);

  if (!claudeCliService) return null;

  const tampilan = tampilkanStatusClaudeCli(view?.kondisi ?? null, view?.loginBerjalan ?? false);

  const gantiSakelar = async (next: boolean) => {
    setMenyimpan(true);
    try {
      await update({ claudeSubscriptionEnabled: next });
    } catch (cause) {
      logger.warn("[settings] simpan langganan Claude gagal", { error: String(cause) });
      toast(intl.formatMessage({ id: "settings.claudeSubscription.saveError" }));
    } finally {
      setMenyimpan(false);
    }
  };

  const mulaiLogin = async () => {
    setSibuk(true);
    try {
      setView(await claudeCliService.mulaiLogin());
    } catch (cause) {
      logger.warn("[settings] mulai login Claude gagal", { error: String(cause) });
    } finally {
      setSibuk(false);
    }
  };

  const batalLogin = async () => {
    try {
      setView(await claudeCliService.batalLogin());
    } catch (cause) {
      logger.warn("[settings] batal login Claude gagal", { error: String(cause) });
    }
  };

  const salinTautan = async () => {
    const tautan = view?.tautanLogin;
    if (!tautan) return;
    try {
      await navigator.clipboard.writeText(tautan);
      toast(intl.formatMessage({ id: "settings.claudeSubscription.copied" }));
    } catch (cause) {
      logger.warn("[settings] salin tautan Claude gagal", { error: String(cause) });
    }
  };

  const binaryLabel = intl.formatMessage({ id: "settings.claudeSubscription.binaryLabel" });
  const loginLabel = intl.formatMessage({ id: "settings.claudeSubscription.loginLabel" });

  return (
    <section
      className="overflow-clip rounded-xl border border-border bg-card"
      data-testid="claude-subscription-setting"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-ui-base font-semibold text-foreground">
            {intl.formatMessage({ id: "settings.claudeSubscription.title" })}
          </h3>
          <p className="text-ui-sm text-foreground-subtle">
            {intl.formatMessage({ id: "settings.claudeSubscription.description" })}
          </p>
        </div>
        <Switch
          checked={nyala}
          disabled={menyimpan || !settings}
          onCheckedChange={gantiSakelar}
          aria-label={intl.formatMessage({ id: "settings.claudeSubscription.title" })}
        />
      </div>

      {!nyala ? (
        <p className="border-t border-border px-4 py-2 text-ui-sm text-foreground-subtle">
          {intl.formatMessage({ id: "settings.claudeSubscription.offHint" })}
        </p>
      ) : (
        <div className="border-t border-border bg-muted/30 px-4 pb-3 pt-1">
          <div className="flex items-start gap-3 border-b border-dashed border-border py-2.5">
            <span className="w-28 shrink-0 pt-0.5 text-ui-sm text-foreground-subtle">
              {binaryLabel}
            </span>
            <span
              className={`mt-1.5 size-2 shrink-0 rounded-full ${TITIK[nadaBinary(tampilan)]}`}
            />
            <span className="min-w-0 flex-1 text-ui-sm text-foreground">
              {tampilan.binary.status === "ada" && (
                <>
                  {intl.formatMessage({ id: "settings.claudeSubscription.binaryFound" })}
                  {tampilan.binary.versi && (
                    <small className="block text-foreground-subtle">
                      {intl.formatMessage(
                        { id: "settings.claudeSubscription.binaryVersion" },
                        { version: tampilan.binary.versi },
                      )}
                    </small>
                  )}
                </>
              )}
              {tampilan.binary.status === "tidak-ditemukan" && (
                <>
                  {intl.formatMessage({ id: "settings.claudeSubscription.binaryMissing" })}
                  <small className="block text-foreground-subtle">
                    {intl.formatMessage({ id: "settings.claudeSubscription.binaryMissingHint" })}
                  </small>
                </>
              )}
              {tampilan.binary.status === "gagal-jalan" &&
                intl.formatMessage({ id: "settings.claudeSubscription.binaryFailed" })}
              {tampilan.binary.status === "belum-diperiksa" &&
                intl.formatMessage({ id: "settings.claudeSubscription.checking" })}
            </span>
          </div>

          {tampilan.login && (
            <div className="flex items-start gap-3 border-b border-dashed border-border py-2.5">
              <span className="w-28 shrink-0 pt-0.5 text-ui-sm text-foreground-subtle">
                {loginLabel}
              </span>
              <span
                className={`mt-1.5 size-2 shrink-0 rounded-full ${TITIK[nadaLogin(tampilan)]}`}
              />
              <span className="min-w-0 flex-1 text-ui-sm text-foreground">
                {tampilan.login.status === "sudah-login" &&
                  intl.formatMessage({ id: "settings.claudeSubscription.loggedIn" })}
                {tampilan.login.status === "kedaluwarsa" && (
                  <>
                    {intl.formatMessage({ id: "settings.claudeSubscription.loginExpired" })}
                    <small className="block text-foreground-subtle">
                      {intl.formatMessage({ id: "settings.claudeSubscription.loginExpiredHint" })}
                    </small>
                  </>
                )}
                {tampilan.login.status === "belum-login" && (
                  <>
                    {intl.formatMessage({ id: "settings.claudeSubscription.loggedOut" })}
                    <small className="block text-foreground-subtle">
                      {intl.formatMessage({ id: "settings.claudeSubscription.loginExpiredHint" })}
                    </small>
                  </>
                )}
                {tampilan.login.status === "tidak-diketahui" &&
                  intl.formatMessage({ id: "settings.claudeSubscription.loginUnknown" })}
              </span>
            </div>
          )}

          {tampilan.aksiLogin === "proses" ? (
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2.5">
              <span className="mr-auto text-ui-sm text-foreground-subtle">
                {intl.formatMessage({ id: "settings.claudeSubscription.waiting" })}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!view?.tautanLogin}
                onClick={salinTautan}
              >
                {intl.formatMessage({ id: "settings.claudeSubscription.copyLink" })}
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={batalLogin}>
                {intl.formatMessage({ id: "settings.claudeSubscription.cancel" })}
              </Button>
            </div>
          ) : (
            <div className="flex flex-wrap justify-end gap-2 pt-2.5">
              <Button type="button" variant="outline" size="sm" onClick={periksa}>
                {intl.formatMessage({ id: "settings.claudeSubscription.check" })}
              </Button>
              {tampilan.aksiLogin === "mulai" && (
                <Button type="button" size="sm" disabled={sibuk} onClick={mulaiLogin}>
                  {intl.formatMessage({ id: "settings.claudeSubscription.login" })}
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
