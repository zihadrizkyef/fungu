/**
 * claude-subscription-setting: contoh pemakaian. ModelProviderSection memanggil `useClaudeSubscription()`
 * untuk membangun entri nav "Langganan Claude", lalu merender `<ClaudeProviderDetail claude={state} />`
 * saat entri itu dipilih. Komponen detail menerima state hook, bukan props miliknya sendiri.
 */
import type { ClaudeSubscriptionSettingProps } from "./contract.js";

export type ExampleClaudeSubscriptionSettingProps = ClaudeSubscriptionSettingProps;
