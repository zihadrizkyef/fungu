/**
 * claude-subscription-setting: "Langganan Claude" di Pengaturan → Model (T-207, T-228).
 * `useClaudeSubscription` memegang sakelar, status aplikasi/login, dan pilihan model yang tampil
 * di composer (AppSettings.claudeSubscriptionEnabled / claudeVisibleModels). `ClaudeProviderDetail`
 * merender panel detail untuk entri nav provider; komponen ini tidak punya props sendiri.
 * Status binary dan login dibaca dari `IClaudeCliService` lewat `useServices` (hanya desktop lokal).
 */
export type ClaudeSubscriptionSettingProps = Record<string, never>;
