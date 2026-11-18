import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import type { ClaudeSubscriptionState, NadaClaude } from "./useClaudeSubscription.js";

const TITIK: Record<NadaClaude, string> = {
  siap: "bg-success",
  tunggu: "bg-warning",
  galat: "bg-destructive",
  netral: "bg-muted-foreground/40",
};

/** Warna aksen aplikasi Claude (bukan token tema) supaya tetap terbaca di terang dan gelap. */
const LENCANA_APPLIKASI: CSSProperties = { backgroundColor: "#d97757" };

/**
 * Panel detail "Langganan Claude" di Pengaturan → Model (T-228, mockup `design/acuan/Fungu Provider Claude.html`).
 * Menggantikan kartu di atas daftar provider: sakelar, status aplikasi/login dengan aksi Login di barisnya,
 * dan pilihan model yang tampil di composer.
 */
export function ClaudeProviderDetail({ claude }: { claude: ClaudeSubscriptionState }) {
  const { intl } = useZCodeIntl();
  const teks = (id: string) => intl.formatMessage({ id });
  const tampilan = claude.tampilan;
  const binary = tampilan.binary;
  const login = tampilan.login;

  return (
    <section data-testid="claude-provider-detail">
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-lg text-ui-sm font-bold text-white"
          style={LENCANA_APPLIKASI}
        >
          C
        </span>
        <h2 className="text-ui-lg font-semibold text-foreground">
          {teks("settings.claudeSubscription.title")}
        </h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-ui-2xs font-semibold text-foreground-subtle">
          {teks("settings.claudeSubscription.badge")}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-ui-sm text-foreground-subtle">
            {claude.nyala
              ? teks("settings.claudeSubscription.active")
              : teks("settings.claudeSubscription.inactive")}
          </span>
          <Switch
            checked={claude.nyala}
            disabled={claude.menyimpan}
            onCheckedChange={(next) => void claude.gantiSakelar(next)}
            aria-label={teks("settings.claudeSubscription.title")}
          />
        </div>
      </div>

      <p className="mt-2 max-w-[46em] text-ui-sm text-foreground-subtle">
        {teks("settings.claudeSubscription.description")}
      </p>

      {!claude.nyala ? (
        <div className="mt-4 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3.5 text-ui-sm text-foreground-subtle">
          {teks("settings.claudeSubscription.offHint")}
        </div>
      ) : (
        <>
          <div className="mt-4 rounded-xl border border-border bg-muted/30 px-4" data-fungu-claude-status>
            <div className="flex items-start gap-3 border-b border-dashed border-border py-2.5">
              <span className="w-28 shrink-0 pt-0.5 text-ui-sm text-foreground-subtle">
                {teks("settings.claudeSubscription.binaryLabel")}
              </span>
              <span
                aria-hidden="true"
                className={`mt-1.5 size-2 shrink-0 rounded-full ${
                  binary.status === "ada"
                    ? TITIK.siap
                    : binary.status === "belum-diperiksa"
                      ? TITIK.netral
                      : TITIK.galat
                }`}
              />
              <span className="min-w-0 flex-1 text-ui-sm text-foreground">
                {binary.status === "ada" && (
                  <>
                    {teks("settings.claudeSubscription.binaryFound")}
                    {binary.versi && (
                      <small className="block text-foreground-subtle">
                        {intl.formatMessage(
                          { id: "settings.claudeSubscription.binaryVersion" },
                          { version: binary.versi },
                        )}
                      </small>
                    )}
                  </>
                )}
                {binary.status === "tidak-ditemukan" && (
                  <>
                    {teks("settings.claudeSubscription.binaryMissing")}
                    <small className="block text-foreground-subtle">
                      {teks("settings.claudeSubscription.binaryMissingHint")}
                    </small>
                  </>
                )}
                {binary.status === "gagal-jalan" &&
                  teks("settings.claudeSubscription.binaryFailed")}
                {binary.status === "belum-diperiksa" && teks("settings.claudeSubscription.checking")}
              </span>
            </div>

            {login && (
              <div className="flex items-start gap-3 py-2.5" data-claude-login-row>
                <span className="w-28 shrink-0 pt-0.5 text-ui-sm text-foreground-subtle">
                  {teks("settings.claudeSubscription.loginLabel")}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${
                    login.status === "sudah-login"
                      ? TITIK.siap
                      : login.status === "tidak-diketahui"
                        ? TITIK.netral
                        : TITIK.tunggu
                  }`}
                />
                <span className="min-w-0 flex-1 text-ui-sm text-foreground">
                  {login.status === "sudah-login" && teks("settings.claudeSubscription.loggedIn")}
                  {login.status === "kedaluwarsa" && (
                    <>
                      {teks("settings.claudeSubscription.loginExpired")}
                      <small className="block text-foreground-subtle">
                        {teks("settings.claudeSubscription.loginExpiredHint")}
                      </small>
                    </>
                  )}
                  {login.status === "belum-login" && (
                    <>
                      {teks("settings.claudeSubscription.loggedOut")}
                      <small className="block text-foreground-subtle">
                        {teks("settings.claudeSubscription.loginExpiredHint")}
                      </small>
                    </>
                  )}
                  {login.status === "tidak-diketahui" &&
                    teks("settings.claudeSubscription.loginUnknown")}
                  {tampilan.aksiLogin === "proses" && (
                    <small className="block text-foreground-subtle">
                      {teks("settings.claudeSubscription.waiting")}
                    </small>
                  )}
                </span>

                {/* Aksi login menempel di baris Login, bukan di footer panel. */}
                {tampilan.aksiLogin === "proses" ? (
                  <span className="ml-auto flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={!claude.tautanLogin}
                      onClick={() => void claude.salinTautan()}
                    >
                      {teks("settings.claudeSubscription.copyLink")}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void claude.batalLogin()}
                    >
                      {teks("settings.claudeSubscription.cancel")}
                    </Button>
                  </span>
                ) : tampilan.aksiLogin === "mulai" ? (
                  <Button
                    type="button"
                    size="sm"
                    className="ml-auto shrink-0"
                    disabled={claude.sibuk}
                    onClick={() => void claude.mulaiLogin()}
                  >
                    {teks("settings.claudeSubscription.login")}
                  </Button>
                ) : null}
              </div>
            )}
          </div>

          <div className="mt-5 flex items-baseline gap-2">
            <h3 className="text-ui-sm font-semibold text-foreground">
              {teks("settings.claudeSubscription.modelsTitle")}
            </h3>
            <span className="text-ui-xs text-foreground-subtlest">
              {binary.status !== "ada"
                ? teks("settings.claudeSubscription.modelsSourceUnavailable")
                : login && login.status !== "sudah-login"
                  ? teks("settings.claudeSubscription.modelsSourceWaiting")
                  : claude.daftar?.sumber === "cadangan"
                    ? teks("settings.claudeSubscription.modelsSourceFallback")
                    : teks("settings.claudeSubscription.modelsSourceCli")}
            </span>
          </div>

          {binary.status !== "ada" ? (
            <div className="mt-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3.5 text-ui-sm text-foreground-subtle">
              {teks("settings.claudeSubscription.modelsEmptyBinary")}
            </div>
          ) : login && login.status !== "sudah-login" ? (
            <div className="mt-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3.5 text-ui-sm text-foreground-subtle">
              {teks("settings.claudeSubscription.modelsEmptyLogin")}
            </div>
          ) : claude.daftar ? (
            <>
              <div className="mt-2 overflow-clip rounded-xl border border-border">
                {claude.daftar.models.map((model) => (
                  <label
                    key={model.nilai}
                    className="flex cursor-pointer items-center gap-2.5 border-b border-border px-4 py-2.5 last:border-b-0 hover:bg-muted/40"
                  >
                    <Checkbox
                      checked={claude.modelTampil(model.nilai)}
                      disabled={claude.menyimpan}
                      onCheckedChange={(next) =>
                        void claude.aturModelTampil(model.nilai, next === true)
                      }
                      aria-label={model.label}
                    />
                    <span className="min-w-0 flex-1 text-ui-sm font-semibold text-foreground">
                      {model.label}
                    </span>
                    <span className="font-mono text-ui-xs text-foreground-subtlest">
                      {model.nilai}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-1.5 text-ui-xs text-foreground-subtle">
                {teks("settings.claudeSubscription.modelsCaption")}
              </p>
            </>
          ) : (
            <div className="mt-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-3.5 text-ui-sm text-foreground-subtle">
              {teks("settings.claudeSubscription.modelsEmptyLogin")}
            </div>
          )}

          <div className="mt-4 flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={() => void claude.periksa()}>
              {teks("settings.claudeSubscription.check")}
            </Button>
          </div>
        </>
      )}

      <p className="mt-3.5 max-w-[48em] text-ui-xs text-foreground-subtlest">
        {teks("settings.claudeSubscription.footnote")}
      </p>

      {claude.salinBerhasil && (
        <p role="status" className="mt-1 text-ui-xs text-foreground-subtle">
          {teks("settings.claudeSubscription.copied")}
        </p>
      )}
    </section>
  );
}
