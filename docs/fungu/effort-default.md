# Effort default medium

## Aturan

- Saat pengguna memilih model, sesi/instalasi baru diinisialisasi, atau subagent memakai model tanpa akhiran level, effort default = `medium`.
- Model yang tidak punya level `medium` (mis. `disabled`/`enabled`, `high`/`max`) tetap memakai level terakhir (tertinggi).
- Pilihan yang sudah tersimpan (sesi, pilihan terakhir composer, default terkonfigurasi, frontmatter subagent) tidak diubah.
- Panggilan bantu internal (judul, uji koneksi) tetap memakai level terendah.

## Pemilik

`pickDefaultReasoningLevel` di `packages/provider/src/model-selection-config.ts`. Dipakai `completeNewModelSelection`, picker (`provider-registry-selection.ts`), dan katalog subagent (`model-catalog-port.ts`).

Claude CLI dan Qwen CLI sudah default `medium` lewat konstanta masing-masing. opencode tetap memakai level `default` milik mesinnya.

## Skenario uji

| Level model | Default |
| --- | --- |
| `low, medium, high, xhigh, max` | `medium` |
| `high, max` | `max` |
| `disabled, enabled` | `enabled` |
