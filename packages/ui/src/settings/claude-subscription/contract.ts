/**
 * claude-subscription-setting: sakelar "Langganan Claude" di Pengaturan → Model (T-207).
 * Komponen tanpa props. Nyala/mati disimpan di `AppSettings.claudeSubscriptionEnabled` lewat `useSettings`.
 * Status binary dan login dibaca dari `IClaudeCliService` lewat `useServices` (hanya desktop lokal).
 */
export type ClaudeSubscriptionSettingProps = Record<string, never>;
