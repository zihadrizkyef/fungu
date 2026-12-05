import { Play, Trash2 } from "lucide-react";
import { useRef, useState, type ChangeEvent } from "react";

import { Button } from "@/components/ui/button.js";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.js";
import { toast } from "@/components/ui/toast.js";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { clearCustomNotificationSound, setCustomNotificationSound } from "@/lib/customNotificationSound.js";
import {
  CUSTOM_NOTIFICATION_SOUND_ID,
  DEFAULT_NOTIFICATION_SOUND_ID,
  NOTIFICATION_SOUND_OPTIONS,
} from "@/lib/notificationSoundCatalog.js";
import { previewTaskNotificationSound } from "@/lib/taskNotificationSound.js";
import {
  getCustomNotificationSoundFileName,
  getTaskNotificationSoundId,
  persistTaskNotificationSoundId,
} from "@/lib/taskNotificationPreferences.js";

const PICK_FILE_VALUE = "__pick_custom_file__";

const ACCEPTED_SOUND_FILE_TYPES =
  "audio/*,.mp3,.wav,.m4a,.ogg,.opus,.flac,.weba";

/**
 * Pemilih bunyi notifikasi: daftar bawaan + berkas audio milik user.
 *
 * State pilihan dibaca dari preferensi localStorage saat mount. Pilihan langsung
 * dipratinjau supaya user tahu bunyi mana yang sedang dipilih tanpa menunggu notifikasi.
 */
export function NotificationSoundPicker({ disabled = false }: { disabled?: boolean }) {
  const { intl } = useZCodeIntl();
  const [soundId, setSoundId] = useState(() => {
    const stored = getTaskNotificationSoundId();
    // Preferensi `custom` tanpa nama berkas berarti blob sudah tidak ada; tampilkan
    // pilihan bawaan supaya nilai Select tidak menunjuk item yang tak dirender.
    return stored === CUSTOM_NOTIFICATION_SOUND_ID && !getCustomNotificationSoundFileName()
      ? DEFAULT_NOTIFICATION_SOUND_ID
      : stored;
  });
  const [customFileName, setCustomFileName] = useState<string | null>(() =>
    getCustomNotificationSoundFileName(),
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelect = (value: string) => {
    if (value === PICK_FILE_VALUE) {
      fileInputRef.current?.click();
      return;
    }
    if (value === CUSTOM_NOTIFICATION_SOUND_ID && !customFileName) {
      fileInputRef.current?.click();
      return;
    }
    persistTaskNotificationSoundId(value);
    setSoundId(value);
    void previewTaskNotificationSound(value);
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset value agar memilih berkas yang sama dua kali tetap memicu change.
    event.target.value = "";
    if (!file) {
      return;
    }

    const result = await setCustomNotificationSound(file);
    if (!result.ok) {
      const messageId =
        result.reason === "too-large"
          ? "settings.notificationSound.fileTooLarge"
          : result.reason === "unsupported"
            ? "settings.notificationSound.unsupportedFile"
            : "settings.notificationSound.saveFailed";
      toast(intl.formatMessage({ id: messageId }), { variant: "warning" });
      return;
    }

    setCustomFileName(result.fileName);
    setSoundId(CUSTOM_NOTIFICATION_SOUND_ID);
    void previewTaskNotificationSound(CUSTOM_NOTIFICATION_SOUND_ID);
  };

  const handleRemoveCustomFile = async () => {
    await clearCustomNotificationSound();
    setCustomFileName(null);
    setSoundId(DEFAULT_NOTIFICATION_SOUND_ID);
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-2">
      <div className="flex w-full min-w-0 items-center justify-end gap-2">
        <Select value={soundId} onValueChange={handleSelect} disabled={disabled}>
          <SelectTrigger
            aria-label={intl.formatMessage({ id: "settings.notificationSoundTone" })}
            size="lg"
            className="w-full min-w-0 justify-between"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {NOTIFICATION_SOUND_OPTIONS.map((option) => (
              <SelectItem key={option.id} value={option.id}>
                {intl.formatMessage({ id: option.labelId })}
              </SelectItem>
            ))}
            {customFileName ? (
              <SelectItem value={CUSTOM_NOTIFICATION_SOUND_ID}>
                {intl.formatMessage({ id: "settings.notificationSound.option.custom" })}
              </SelectItem>
            ) : null}
            <SelectItem value={PICK_FILE_VALUE}>
              {intl.formatMessage({ id: "settings.notificationSound.chooseFile" })}
            </SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          size="lg"
          disabled={disabled}
          aria-label={intl.formatMessage({ id: "settings.notificationSound.preview" })}
          onClick={() => void previewTaskNotificationSound(soundId)}
        >
          <Play />
          <span className="compact-web:hidden">
            {intl.formatMessage({ id: "settings.notificationSound.preview" })}
          </span>
        </Button>
      </div>
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_SOUND_FILE_TYPES}
        aria-label={intl.formatMessage({ id: "settings.notificationSound.chooseFile" })}
        className="sr-only"
        onChange={(event) => void handleFileChange(event)}
      />
      {customFileName ? (
        <div className="flex min-w-0 items-center justify-end gap-2 text-ui-base text-foreground-subtle">
          <span className="min-w-0 truncate">{customFileName}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => void handleRemoveCustomFile()}
          >
            <Trash2 />
            <span className="compact-web:hidden">
              {intl.formatMessage({ id: "settings.notificationSound.remove" })}
            </span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
