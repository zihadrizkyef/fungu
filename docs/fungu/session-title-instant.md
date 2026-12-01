# Judul sesi langsung diganti AI saat prompt dikirim

## Masalah

Di aplikasi desktop, judul sesi mula-mula memakai potongan prompt (`first_input`) sebagai
placeholder, lalu baru berganti ke judul buatan AI setelah giliran selesai. Yang diinginkan:
judul berubah selagi jawaban masih berjalan, seperti sudah terjadi di chat Claude
([session-title-ai.md](session-title-ai.md)).

## Akar masalah

Runtime core sudah memulai sidecar judul tepat setelah pesan pertama tersimpan
(`turn.ts` → `maybeStartSessionTitleGeneration`), tetapi memakai opsi
`deferIfProviderRuntimeHeadersRefresh`. Bila
`providerRuntimeHeadersPort.shouldRefreshBeforeModelRequest(...)` menjawab `true`, judul
ditunda sampai turn selesai (`shouldRetryTitleGenerationAfterTurn`).

Port protocol desktop (`createProviderRuntimeHeadersPort`) menjawab `true` untuk **semua**
model. Padahal adapter hanya memakai port itu untuk access `zhipu-account`
(`runner.ts` `requestAuthRequired`); model API-key biasa tidak pernah masuk ke port tersebut.
Penundaan itu dimaksudkan agar permintaan judul tidak merebut jendela refresh token akun
sebelum pesan user pertama dikirim.

## Aturan

- `shouldRefreshBeforeModelRequest` harus menjawab sesuai access model: `true` hanya untuk
  `zhipu-account` (Start Plan, Coding Plan, Off-Peak, Highspeed). Model API-key biasa
  menjawab `false`, sehingga judul dibuat bersamaan dengan giliran pertama, bukan setelahnya.
- Sumber kebenaran access adalah provider registry proses CLI
  (`ProviderRegistryService.getProvider(providerId).config.access.type`), diinjeksi lewat
  dependency `isAccountAccessModel` pada `ZCodeProtocolAgentServer`.
- Bila resolver tidak tersedia atau provider belum dikenal, jawab `true` (perilaku lama:
  tunda judul) — fail-safe, tidak pernah mempercepat permintaan judul ke provider akun.
- Model `zhipu-account` tetap menunda judul sampai giliran selesai; alasan keamanan token
  tidak berubah.
- Chat Claude (`claude-cli`) tidak terpengaruh: jalurnya memang sudah memicu judul di
  `startTurn` lewat `claude -p`.
- Penulisan judul tetap satu jalur: `persistGeneratedSessionTitle` (CAS `default`/`first_input`)
  + event `SessionTitleUpdated`; UI tidak berubah.

## Alur

```
composer ──sendText──> startPromptTurn
                         │ simpan user message
                         ▼
              maybeStartSessionTitleGeneration
                         │ deferIfProviderRuntimeHeadersRefresh
                         ▼
        shouldRefreshBeforeModelRequest(selection)
             ├─ API-key (opencode-go, dsb.) ──> false ──> sidecar judul jalan
             │                                            bersamaan giliran utama
             └─ zhipu-account ───────────────> true  ──> judul ditunda sampai turn selesai
                                                          (requestAuthRequired / token akun)
```

## Pemilik state

| State                        | Pemilik                                                       |
| ---------------------------- | ------------------------------------------------------------- |
| Tipe access model            | provider registry proses CLI (`ProviderRegistryService`)       |
| Jawaban "perlu refresh"      | `createProviderRuntimeHeadersPort` (`provider-runtime-headers`) |
| Kapan judul dicoba           | core runtime (`session-title.ts` / `turn.ts`)                  |
| Teks judul + `titleSource`   | session store (satu jalur tulis: core runtime)                 |
| Tampilan judul               | proyeksi v4 yang sudah ada                                     |

## Cakupan

- Berlaku untuk sesi desktop dengan provider API-key biasa (mis. OpenCode Go, DataByte).
- Provider akun (`zhipu-account`) dan standalone/TUI tidak diubah.
