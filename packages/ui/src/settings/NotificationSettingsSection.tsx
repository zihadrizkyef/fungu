// Halaman Pengaturan → Notifikasi (docs/fungu/notifikasi-pengaturan.md).
// Isi: tiga sakelar notifikasi yang dulu ada di Umum, plus jam tenang.
// Sakelar notifikasi tetap lewat runUserAction di SettingsPage (telemetry sama seperti sebelumnya).
// Jam tenang disimpan lokal di perangkat; gerbangnya ada di taskNotificationPreferences.ts.
import { useState } from "react";
import { Input } from "@/components/ui/input.js";
import { Switch } from "@/components/ui/switch.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import {
  getTaskNotificationQuietHours,
  persistTaskNotificationQuietHours,
  type TaskNotificationQuietHours,
} from "@/lib/taskNotificationPreferences.js";
import { NotificationSoundPicker } from "@/settings/NotificationSoundPicker.js";
import { SettingsGroupCard, SettingsRow } from "@/settings/SettingsPageParts.js";

interface NotificationSettingsSectionProps {
  notificationEnabled: boolean;
  notificationSoundEnabled: boolean;
  setNotificationEnabled: (enabled: boolean) => void;
  setNotificationSoundEnabled: (enabled: boolean) => void;
}

export function NotificationSettingsSection({
  notificationEnabled,
  notificationSoundEnabled,
  setNotificationEnabled,
  setNotificationSoundEnabled,
}: NotificationSettingsSectionProps) {
  const { intl } = useZCodeIntl();
  const [quietHours, setQuietHours] = useState<TaskNotificationQuietHours>(() =>
    getTaskNotificationQuietHours(),
  );

  // Draft jam boleh kosong saat user masih mengetik; hanya nilai valid yang disimpan
  // (lihat persistTaskNotificationQuietHours).
  const updateQuietHours = (patch: Partial<TaskNotificationQuietHours>) => {
    const next = { ...quietHours, ...patch };
    setQuietHours(next);
    persistTaskNotificationQuietHours(next);
  };

  const sameStartAndEnd =
    quietHours.enabled && quietHours.start !== "" && quietHours.start === quietHours.end;

  return (
    <div className="space-y-8">
      <SettingsGroupCard>
        <SettingsRow
          searchId="settings.notification"
          label={intl.formatMessage({ id: "settings.notification" })}
          description={intl.formatMessage({ id: "settings.notificationDescription" })}
          control={
            <Switch
              checked={notificationEnabled}
              onCheckedChange={setNotificationEnabled}
              aria-label={intl.formatMessage({ id: "settings.notification" })}
            />
          }
        />
        <SettingsRow
          searchId="settings.notificationSound"
          label={intl.formatMessage({ id: "settings.notificationSound" })}
          description={intl.formatMessage({ id: "settings.notificationSoundDescription" })}
          control={
            <Switch
              checked={notificationSoundEnabled}
              disabled={!notificationEnabled}
              onCheckedChange={setNotificationSoundEnabled}
              aria-label={intl.formatMessage({ id: "settings.notificationSound" })}
            />
          }
        />
        <SettingsRow
          searchId="settings.notificationSoundTone"
          controlLayout="wide"
          label={intl.formatMessage({ id: "settings.notificationSoundTone" })}
          description={intl.formatMessage({
            id: "settings.notificationSoundToneDescription",
          })}
          control={<NotificationSoundPicker disabled={!notificationEnabled} />}
        />
      </SettingsGroupCard>

      <SettingsGroupCard>
        <SettingsRow
          searchId="settings.quietHours"
          label={intl.formatMessage({ id: "settings.quietHours" })}
          description={intl.formatMessage({ id: "settings.quietHoursDescription" })}
          control={
            <Switch
              checked={quietHours.enabled}
              onCheckedChange={(enabled) => updateQuietHours({ enabled })}
              aria-label={intl.formatMessage({ id: "settings.quietHours" })}
            />
          }
          detail={
            sameStartAndEnd ? (
              <p className="text-ui-base text-foreground-subtle">
                {intl.formatMessage({ id: "settings.quietHoursSameTime" })}
              </p>
            ) : undefined
          }
        />
        {quietHours.enabled ? (
          <SettingsRow
            label={intl.formatMessage({ id: "settings.quietHoursRange" })}
            description={intl.formatMessage({ id: "settings.quietHoursRangeDescription" })}
            control={
              <div className="flex items-center gap-2">
                <Input
                  type="time"
                  className="w-32"
                  value={quietHours.start}
                  aria-label={intl.formatMessage({ id: "settings.quietHoursFrom" })}
                  onChange={(event) => updateQuietHours({ start: event.target.value })}
                />
                <span className="text-ui-base text-foreground-subtle">
                  {intl.formatMessage({ id: "settings.quietHoursTo" })}
                </span>
                <Input
                  type="time"
                  className="w-32"
                  value={quietHours.end}
                  aria-label={intl.formatMessage({ id: "settings.quietHoursUntil" })}
                  onChange={(event) => updateQuietHours({ end: event.target.value })}
                />
              </div>
            }
          />
        ) : null}
      </SettingsGroupCard>
    </div>
  );
}
