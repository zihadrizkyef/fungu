# ChatGPT sebagai model (Sign in with ChatGPT)

> Fitur Fungu (tidak ada di ZCode upstream). Status: **task A, B, dan C sudah ada kodenya; alur utama sudah lulus di jendela nyata dengan akun ChatGPT nyata** ([hasil](#uji-akun-nyata-2027-01-01)).

## 1. Tujuan dan aturan produk

Pengguna login di browser, lalu model ChatGPT muncul di pemilih model dan memakai kuota paket ChatGPT miliknya, tanpa API key. Tool, izin, subagent, riwayat, dan compaction tetap milik runtime ZCode, sehingga model bisa diganti di tengah sesi. Ini jalur **provider model biasa**, bukan mesin luar.

Keputusan final:

- Sign in with ChatGPT (SIWC) untuk aplikasi open source (dynamic registration), memanggil `https://api.openai.com/v1/responses` langsung.
- Tanpa Codex SDK, app-server, atau `external-engine/`.
- Tidak meniru opencode: tanpa client ID tanam, tanpa `chatgpt.com/backend-api`.
- Tidak membaca `~/.codex/auth.json`.
- Versi pertama: Desktop lokal, satu akun aktif. Data disimpan per `client_id` supaya banyak akun bisa ditambah nanti.
- SIWC jalur ini hanya berlaku untuk aplikasi open source yang berjalan lokal. Kalau Fungu kelak berbayar atau dihosting, aksesnya harus diajukan ulang ke OpenAI.

Aturan yang tidak boleh dilanggar:

1. **Tepat satu pemilik token**: modul `chatgpt` di Host. Hanya modul itu yang membaca dan menulis berkas token serta memanggil endpoint token.
2. Refresh token tidak pernah keluar dari Host. Renderer tidak pernah menerima token apa pun. Runtime hanya menerima access token per percobaan request.
3. Token tidak masuk Registry provider, setelan, `credentials.json`, sinkron/provisioning, log, atau dump request model.
4. Access token hanya dikirim ke `https://api.openai.com/v1`. Base URL dan header dari Registry diabaikan untuk provider ini.

### Perilaku produk

| Hal                        | Aturan                                                                                                                                                                                                                                                     |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Id provider                | `chatgpt`; model `chatgpt/<slug>`                                                                                                                                                                                                                          |
| Kartu                      | Pengaturan → Model, node "ChatGPT" (pola `ClaudeAgentCard`)                                                                                                                                                                                                |
| Belum login                | Judul "Use your ChatGPT plan", keterangan "Complete eligible AI requests in this app with usage included in your ChatGPT plan or credits balance", tombol **Continue with ChatGPT** (hitam di tema terang, putih di tema gelap, dengan logo ChatGPT resmi) |
| Sudah login                | Akun aktif (nama/email), daftar model bercentang, tombol Logout, tautan **Manage usage** ke `https://chatgpt.com/settings/usage`                                                                                                                           |
| Ganti akun                 | Tautan "Gunakan akun lain" (registrasi client baru)                                                                                                                                                                                                        |
| Izin paket belum diberikan | Tetap login, model tidak didaftarkan, tombol "Aktifkan pemakaian paket" (login ulang dengan `prompt=consent`, hanya atas klik pengguna)                                                                                                                    |
| Pertama kali paket aktif   | Modal sekali: "You're using your ChatGPT plan" + penjelasan singkat + "Got it"                                                                                                                                                                             |
| Composer                   | Saat model `chatgpt/*` dipilih: keterangan "Using ChatGPT plan" + "Manage usage" di dekat pemilih model                                                                                                                                                    |
| Pemilih model              | Grup **ChatGPT**; nama dari `display_name`; urutan mengikuti server; hanya `visibility: "list"`                                                                                                                                                            |
| Effort                     | `supported_reasoning_levels` disaring ke `none, minimal, low, medium, high, xhigh, max`; `ultra` dan `persistent` dibuang (API menolak dengan 400). Pilihan baru memakai `medium` ([effort-default.md](effort-default.md))                                 |
| Platform                   | Login hanya di Desktop lokal. Workspace SSH/remote tidak mendapat provider ini. Kontrol jarak jauh dari ponsel tetap bisa memakai model karena runtime ada di Desktop                                                                                      |

Merek mengikuti [pedoman UI OpenAI](https://developers.openai.com/siwc/ui-ux-guidelines.md) dan [tombol SIWC](https://developers.openai.com/siwc/website.md): label tombol persis "Continue with ChatGPT", aset logo resmi, pemakaian paket dibedakan dari biaya aplikasi (Fungu tidak memungut biaya). Layout kartu mengikuti [DESIGN.md](../../DESIGN.md): komponen yang sudah ada, tanpa glow; tombol bermerek adalah satu-satunya isian hitam/putih.

Catatan v1: tombol masih berupa teks "Continue with ChatGPT" tanpa logo karena aset resmi belum ada di repo. Pedoman tidak menyatakan logo wajib, tetapi semua contoh resminya memakainya. Keterangan "Using ChatGPT plan" tampil tepat di bawah composer, bukan di dalam toolbar yang sempit.

## 2. Pemilik status dan token

### Keputusan: Host memiliki token, runtime meminta per request

Runtime CLI adalah proses terpisah dari Host, bisa ada beberapa per jendela, dan tiap jendela punya Local Host sendiri. Refresh token berotasi, jadi banyak perefresh akan saling membatalkan sesi. Rancangannya:

- Modul `packages/services/src/chatgpt/` di Host adalah satu-satunya perefresh.
- Runtime meminta access token lewat reverse RPC yang **sudah ada**, `interaction/requestProviderRuntimeHeaders`, sebelum setiap percobaan request model. Jawabannya `requestAuth.apiKey`. Tidak ada metode protokol baru dan tidak ada perubahan schema.
- Antar-Host (beberapa jendela) diserialkan dengan `withFileLock` atas berkas token. Di dalam kunci, berkas **selalu dibaca ulang**; kalau Host lain sudah refresh, hasilnya langsung dipakai. `withFileLock` sudah punya antrean FIFO dalam proses, jadi tidak perlu single-flight tambahan.

Alasan menolak cara lain:

| Cara                                             | Kenapa ditolak                                                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------- |
| Runtime membaca berkas token dan refresh sendiri | Banyak perefresh; refresh token tersebar ke proses yang juga menjalankan tool |
| Token lewat env saat spawn                       | Kedaluwarsa 1 jam, runtime hidup lebih lama                                   |
| Token di Registry / `provider_config.json`       | Ikut provisioning ke host remote, terbaca renderer                            |
| `ICredentialService` / `credentials.json`        | Layanan itu diekspos lewat RPC ke renderer (`load`)                           |

### Penyimpanan

Berkas `<getAppConfigDir()>/chatgpt-auth.json`: seluruh isi dienkripsi dengan `CredentialCipher` yang sudah dipakai Host (`credentialCipherProvider`, keystore OS), ditulis dengan `atomicWritePrivateTextFile` (mode 0600), dikunci dengan `withFileLock` (keduanya dari `@zcode/shared/node`).

```ts
interface ChatGptAuthFile {
  version: 1;
  hostId: string; // "urn:uuid:…", dibuat dan disimpan sebelum authorize pertama, tidak pernah diganti
  activeClientId?: string;
  signOutId?: string; // diganti acak setiap logout; membatalkan login yang dimulai sebelumnya
  accounts: Record<string /* client_id */, ChatGptAccountRecord>;
}
interface ChatGptAccountRecord {
  clientId: string;
  issuer: string;
  subject: string;
  email?: string;
  name?: string;
  scopes: string[];
  savedAt: string;
  reauthRequired?: boolean;
  tokens?: {
    accessToken: string;
    refreshToken: string;
    idToken: string;
    expiresAt: number;
    earliestRefreshAt?: number; // unix detik
  };
}
```

Logout dan sesi mati menghapus `tokens` saja; `client_id`, `subject`, dan `hostId` disimpan untuk login berikutnya. Berkas yang gagal didekripsi dianggap belum login dan tidak ditimpa sampai pengguna login (cadangkan dulu dengan `backupCorruptFile`).

### Algoritme refresh

Di dalam kunci (`lockMaxWaitMs: 30_000`, timeout HTTP token 20 detik):

1. Baca ulang berkas. Tidak ada token → `loginRequired`. Scope tidak memuat `chatgpt.tokens.use.direct` → `planNotGranted`.
2. Refresh bila `now >= (earliestRefreshAt ?? expiresAt - 360)`, **atau** runtime mengirim sidik jari token yang ditolak (`rejectedProjectTokenFingerprint`, SHA-256) yang sama dengan access token di berkas. Sidik jari berbeda berarti sudah dirotasi: kembalikan token yang ada.
3. Sukses → ganti **semua** token dalam satu penulisan atomik, baru jawab.
4. Error terminal (`invalid_grant`, `invalid_refresh_token`, `token_expired`, `refresh_token_expired`, `refresh_token_invalidated`, `refresh_token_reused`; baca `error` dan `error_reason`) → hapus token, `reauthRequired`, `sessionRevoked`. `invalid_client` → galat konfigurasi, token tidak dihapus.
5. Gangguan jaringan/5xx (juga galat 4xx yang tidak dikenal) → token **tidak** dihapus. Kalau token lama masih berlaku dan tidak sedang ditolak, pakai; kalau tidak, galat sementara. Untuk `invalid_client` aturannya sama, tetapi bila token tidak bisa dipakai jawabannya galat tetap `fungu.chatgpt.unsupported`. Kunci yang tidak didapat atau keystore yang tidak tersedia juga galat sementara, bukan sesi mati.

Kalau penulisan gagal setelah server merotasi, coba tulis lagi; kalau tetap gagal, pakai token untuk request itu dan tampilkan galat. Refresh token lama kadang masih diterima sesaat, tetapi itu tidak boleh diandalkan.

### Jalur ke runtime

- Host: `routeProviderRuntimeHeadersRequest` di `zcodeAgentService.ts` memanggil resolver yang disuntikkan **sebelum** jalur akun/UI. Tanpa UI. Layanan agent tidak mengenal literal `chatgpt`.
- Gagal tetap: `{ headersApplied: false, errorMessage: "fungu.chatgpt.<kode>" }`. Port CLI sudah meneruskan `errorMessage` sebagai pesan `ProtocolRequestError`.
- Gagal sementara: JSON-RPC error `-32033` (jalur yang sudah ada untuk "materi auth gagal diambil", boleh diulang).
- Runtime: predikat `shouldRefreshBeforeModelRequest` bernilai `true` untuk `chatgpt`. Akibat yang diterima: judul sesi dibuat setelah giliran pertama selesai (perilaku `shouldDeferSessionTitleForRuntimeHeaders` yang sudah ada).
- Subagent, compaction, judul, dan verifikasi memakai port yang sama.
- CLI standalone/TUI tidak punya pemilik token: request `chatgpt` gagal dengan pesan "hanya tersedia di aplikasi Fungu".
- Resolver hanya dipasang oleh Host Desktop (`packages/desktop/src/host`), tidak oleh server remote. Objek resolver **tidak** didaftarkan sebagai channel RPC.

`withFileLock` merebut kunci milik proses yang sudah mati (dibuktikan `scripts/fungu-chatgpt-refresh-race.ts`, direbut di bawah 1 detik). Batasnya: kalau PID pemilik kunci sudah dipakai ulang proses lain, kunci dianggap hidup sampai proses itu berakhir dan request gagal sementara setelah 30 detik.

Catatan implementasi: `expiresAt` dalam detik unix; `refreshToken` bisa kosong bila `offline_access` tidak diberikan.

## 3. Diagram urutan

### Login

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant UI as Renderer
    participant H as Host (chatgpt)
    participant B as Browser
    participant O as auth.openai.com
    participant A as api.openai.com
    UI->>H: beginLogin()
    H->>H: hostId tersimpan, buat state/nonce/PKCE, listener 127.0.0.1:port
    H-->>UI: {loginId, url}
    UI->>B: openExternal(url)
    UI->>H: waitForLogin(loginId)
    B->>O: GET /api/accounts/authorize
    U->>O: login + setuju
    O-->>H: GET /auth/callback?code&state&client_id&iss
    H->>H: cek state, iss, client_id
    H->>O: POST /api/accounts/oauth/token (code, verifier, resource)
    O-->>H: access, refresh, id_token, scope
    H->>O: GET /.well-known/jwks.json
    H->>H: verifikasi ID token (RS256, iss, aud, exp, nonce), kunci, tulis atomik
    H->>A: GET /v1/models
    A-->>H: katalog
    H-->>UI: ChatGptStatus (tanpa token)
    UI->>UI: sinkron Registry provider chatgpt
```

Rincian login:

- Pertama kali: `client_id=dynamic_agent_client`, `agent_name_hint=Fungu`, `ext_agent_host_id=<hostId>`. Berikutnya: `client_id` tersimpan tanpa `agent_name_hint`; "Gunakan akun lain" kembali ke dynamic.
- `scope=openid profile email offline_access resource.invoke chatgpt.tokens.use.direct`, `resource=https://api.openai.com/v1`, `code_challenge_method=S256`.
- Redirect wajib `http://127.0.0.1:<port>/auth/callback` (bukan `localhost`); hanya port yang boleh berubah.
- `error=access_denied` → validasi `state`, berhenti, tidak mengulang otomatis.
- `client_id` callback beda dari yang diharapkan, atau `subject` beda dari akun yang dipilih → tolak, kredensial lama tidak disentuh.
- `invalid_grant` saat tukar kode → mulai ulang dari authorize. `waitForLogin` mengembalikan `state: "error"`; pengguna mengklik lagi, dan Host memakai ulang `client_id` yang baru diterbitkan (disimpan di memori).
- Kegagalan tukar kode atau validasi → `waitForLogin` menjawab `state: "error"` + `errorCode` tanpa menyentuh kredensial lama; `access_denied`, batal, dan habis waktu → status yang berlaku.
- Listener ditutup setelah callback, batal, atau 5 menit.
- URL authorize tidak di-log. `id_token_hint` dan `login_hint` tidak dipakai di v1, sehingga URL yang lewat renderer tidak memuat token atau email.

### Refresh

```mermaid
sequenceDiagram
    participant R as Runtime CLI
    participant H1 as Host jendela 1
    participant F as chatgpt-auth.json + kunci
    participant H2 as Host jendela 2
    participant O as auth.openai.com
    participant A as api.openai.com
    R->>H1: interaction/requestProviderRuntimeHeaders (providerId=chatgpt)
    H1->>F: ambil kunci, baca ulang
    H2->>F: minta kunci (menunggu)
    H1->>O: refresh_token grant
    O-->>H1: token baru (refresh berotasi)
    H1->>F: tulis atomik, lepas kunci
    H1-->>R: {headersApplied, requestAuth.apiKey}
    H2->>F: ambil kunci, baca ulang: sudah segar, tanpa panggilan token
    R->>A: POST /v1/responses
    alt 401
        A-->>R: token ditolak
        R->>H1: minta lagi + sidik jari token yang ditolak (satu kali)
        H1->>F: sidik jari sama: paksa refresh, beda: pakai yang ada
        H1-->>R: token baru atau fungu.chatgpt.sessionRevoked
    end
```

### Logout

Dua langkah, **tanpa panggilan jaringan selama kunci dipegang**:

1. Di dalam kunci: ambil semua refresh token dari semua akun tersimpan (bukan hanya yang aktif), hapus `tokens`, ganti `signOutId`, tulis atomik, lepas kunci.
2. Di luar kunci: `POST /api/accounts/oauth/revoke` (`token=<refresh>`, `token_type_hint=refresh_token`, `client_id`) per akun secara paralel, diulang sebentar bila jaringan/5xx.

Kalau pencabutan tidak terkonfirmasi, katakan itu dan arahkan ke pengaturan ChatGPT. Token lokal tetap sudah terhapus. Kalau proses mati di antara langkah 1 dan 2, token tidak tercabut di server (diterima: token itu sudah tidak ada di mana pun di perangkat). Registry provider dihapus. Registrasi client "Fungu" tetap ada di akun ChatGPT pengguna.

Revoke tidak dilakukan di dalam kunci karena satu akun bisa memakan sekitar 26 detik, sedangkan batas tunggu kunci 30 detik.

**Login yang sedang berjalan dibatalkan oleh logout**, di jendela/proses mana pun. `beginLogin` mencatat `hostId` + `signOutId` dari berkas. Sebelum menyimpan hasil login (di dalam kunci), keduanya dibandingkan dengan berkas saat itu. Kalau berbeda (atau berkas hilang/rusak), hasilnya **tidak ditulis**, refresh token yang sudah terbit dicabut di luar kunci, dan `waitForLogin` menjawab status yang berlaku (bukan galat). Di jendela yang sama, listener callback juga langsung ditutup.

**Batal** dan `beginLogin` baru berlaku sama, juga bila callback sudah diterima dan penukaran kode masih berjalan: hasilnya tidak ditulis dan token yang terbit dicabut.

## 4. Bentuk permintaan

Provider tetap `providerKind: "openai"` (`@ai-sdk/openai` `.responses()`), supaya logika replay reasoning yang ada berlaku. Perbedaan SIWC ada di satu pembungkus `fetch` di modul sendiri:

```ts
// luar → dalam: JSON-compat → option map → SIWC → galat bisnis → jaringan
const fetch = createChatGptFetch(businessFetch);
createOpenAIResponsesJsonCompatFetch(createModelOptionMapFetch({ fetch /* … */ }));
```

Pembungkus SIWC **harus di dalam** pembungkus JSON-compat (dan di dalam option map, supaya daftar putih field berlaku pada badan yang benar-benar dikirim). Respons 200 dari server **tidak punya header `content-type`**; tanpa `content-type: text/event-stream` pembungkus compat membaca seluruh badan dulu sehingga streaming hilang (terukur 3611 ms vs 858 ms untuk delta pertama).

Transformasi:

| Bagian                                               | Aturan                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| URL                                                  | Hanya `https://api.openai.com/v1/responses`; lainnya ditolak                                                                                                                                                                                                                                                                    |
| Header                                               | Hanya `Authorization`, `Content-Type`, `Accept`. `Bearer unused` → `loginRequired` tanpa jaringan                                                                                                                                                                                                                               |
| `store`, `stream`                                    | Selalu `false` dan `true`                                                                                                                                                                                                                                                                                                       |
| `input`                                              | Selalu array. Role `system` menjadi `developer`                                                                                                                                                                                                                                                                                 |
| Field badan                                          | Daftar putih: `model, input, instructions, tools, tool_choice, parallel_tool_calls, reasoning, include, text, store, stream`. Terbukti ditolak: `temperature, top_p, metadata, user, truncation, prompt_cache_retention, previous_response_id`. `max_output_tokens` diterima server tetapi tidak didukung dokumen, jadi dibuang |
| Tool                                                 | Fungsi dibungkus `{"type":"namespace","name":"zcode","description":"ZCode tools","tools":[…]}` sesuai dokumen. SDK membuang `namespace` saat replay; server menerimanya                                                                                                                                                         |
| Respons sukses                                       | Set `content-type: text/event-stream`                                                                                                                                                                                                                                                                                           |
| Nonstreaming                                         | Bila permintaan asal tanpa `stream`: baca SSE sampai `response.completed`, kembalikan `response` sebagai JSON                                                                                                                                                                                                                   |
| `response.failed` / event `error`                    | Kode yang ada di tabel galat: stream digagalkan dengan `ChatGptRequestError` (SDK tidak bisa membawa `providerCode`/status lewat event). Kode lain: ubah menjadi event `{"type":"error","sequence_number":n,"error":{type,code,message,param}}`; tanpa ini kode galat hilang (SDK hanya memberi `finish: error`)                |
| Stream putus tanpa `completed`/`failed`/`incomplete` | Terbitkan galat `streamInterrupted`; tanpa ini SDK menganggapnya selesai normal                                                                                                                                                                                                                                                 |

Reasoning:

- `providerOptions.openai.forceReasoning: true` untuk semua model `chatgpt`. SDK 3.0.65 tidak mengenali `gpt-6*` sebagai model reasoning: effort dibuang dan role `system` terkirim.
- Effort lewat option map Registry: `{"reasoning":{"effort":reasoningLevel}}`.
- `store:false` + `include:["reasoning.encrypted_content"]` sudah diberikan `withProtocolReplayOptions` saat option map menulis `reasoning`. Ciphertext rusak → 400 `invalid_encrypted_content`. Riwayat reasoning dari provider lain tidak boleh ikut terkirim saat pengguna ganti model (diuji di skenario 7).

**ToolSearch:** tidak perlu dipaksakan. `{"type":"tool_search"}` native tidak didukung (400 tanpa tool tertunda; dokumen menyatakan tidak didukung), dan ZCode memang tidak mengirimnya untuk protokol `openai-responses` (mode `auto`/`local` jatuh ke ToolSearch lokal, `off` mengirim semua tool). Jadi `forceLocalToolSearch` tetap khusus Claude Agent. `supportsNativeWebSearch: false`.

## 5. Galat

Kode berbentuk `fungu.chatgpt.<nama>`. Pesan asli, status, `code`, dan `x-oai-request-id` disimpan di detail (tanpa token).

| Kode                | Pemicu                                                                                                                                                                                       | Ulang otomatis                        | UI                                                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `quotaExhausted`    | 429 `subscription_sharing_usage_limit_exceeded`, juga sebagai `response.failed` di tengah stream                                                                                             | Tidak                                 | "Usage limit reached" + **Manage usage**; sebut bahwa batasnya bisa dari paket atau khusus aplikasi. **Tidak menyebut waktu reset** |
| `notEligible`       | 403 `subscription_sharing_user_not_eligible`, `…_route_not_supported`, `chatpass_v2_scope_not_authorized`, `chatpass_v2_invalid_authorization_context`, 403 `{"detail"}` (kebijakan/wilayah) | Tidak, tanpa putaran OAuth            | Akun tidak memenuhi syarat                                                                                                          |
| `planNotGranted`    | Scope tidak memuat `chatgpt.tokens.use.direct`                                                                                                                                               | Tidak                                 | Buka Pengaturan, "Aktifkan pemakaian paket"                                                                                         |
| `loginRequired`     | Belum login                                                                                                                                                                                  | Tidak                                 | Tombol login                                                                                                                        |
| `sessionRevoked`    | Refresh terminal, atau 401 (`token_revoked`, `invalid_api_key`, `subscription_sharing_invalid_user`) setelah satu refresh paksa                                                              | Tidak                                 | Login ulang                                                                                                                         |
| `unavailable`       | 503 `subscription_sharing_usage_unavailable` / `…_user_unavailable` / `{"detail"}`, 5xx, jaringan saat refresh                                                                               | Ya, terbatas (mekanisme runner)       | "Gangguan sementara"                                                                                                                |
| `modelUnavailable`  | 400 `model_not_found`                                                                                                                                                                        | Tidak                                 | Muat ulang daftar model                                                                                                             |
| `unsupported`       | 400 `subscription_sharing_unsupported_capability` (sertakan `param`)                                                                                                                         | Tidak                                 | Pesan asli                                                                                                                          |
| `streamInterrupted` | Stream putus                                                                                                                                                                                 | Sebagai galat jaringan, aturan runner | Pesan asli                                                                                                                          |
| `desktopOnly`       | CLI standalone                                                                                                                                                                               | Tidak                                 | Pesan teks                                                                                                                          |

- Banner galat `fungu.chatgpt.*` menampilkan pesannya utuh (boleh beberapa baris) dengan tombol di bawahnya; di kolom chat kanvas yang sempit, satu baris membuat pesannya habis terpotong tombol.
- Sesi lama bermodel `chatgpt/*` setelah logout tidak punya request (provider sudah dihapus dari Registry). Composer mengganti galat generik "model tidak tersedia" dengan `loginRequired` (banner + **Continue with ChatGPT**), atau `planNotGranted` bila izin paket belum diberikan. Pemilih model tetap bisa dipakai; setelah login banner hilang sendiri dan model sesi berlaku lagi tanpa buka ulang. Hanya Desktop lokal; provider lain tidak berubah.
- Galat lain (mis. konteks terlalu panjang) **diteruskan apa adanya** supaya pendeteksian overflow/compaction tetap bekerja. Badan `{"detail":"…"}` diubah ke `{"error":{"message":…}}` agar pesannya terbaca.
- `ChatGptRequestError` mengisi `providerCode`, `code`, `isRetryable`, `httpStatus`. Ia **tidak** mengisi `statusCode` untuk kuota: classifier menganggap semua `statusCode 429` boleh diulang. 401 mengisi `statusCode` supaya jalur refresh paksa jalan.
- Fetch galat bisnis ZCode berada di bawah pembungkus SIWC dan bisa melempar `ProviderBusinessError` untuk respons non-2xx; pembungkus SIWC harus menangkap dan memetakannya juga (cukup baca `providerCode`).

## 6. Panggilan nonstreaming

Judul sesi dan compaction memakai `generateText` (tanpa `stream`), yang ditolak server ("Stream must be set to true"). Pembungkus SIWC memaksa stream lalu merakit hasil dari `response.completed.response` (`output` berisi item lengkap, `usage` memuat `input_tokens`, `output_tokens`, `reasoning_tokens`, `cached_tokens`). Sudah diuji nyata untuk pembuatan judul. Galat di jalur ini dipetakan dengan tabel yang sama. Compaction tidak bisa membatasi panjang keluaran karena `max_output_tokens` dibuang.

## 7. Penerimaan dan tes

Skenario (jendela nyata, profil terisolasi, akun ChatGPT diisi pengguna sendiri):

1. Login dari kartu; browser terbuka; kartu menampilkan akun dan model; modal sambutan muncul sekali.
2. Batal di browser: kembali ke "belum login", tanpa loop.
3. Chat streaming dengan effort berbeda; judul sesi terisi setelah giliran.
4. Tool yang memicu dialog izin: izinkan (hasil kembali ke model), tolak (model menerima penolakan).
5. Batal di tengah jawaban dan di tengah tool.
6. Subagent dengan model `chatgpt/*`.
7. Ganti model di tengah sesi: Claude/GLM → ChatGPT → kembali, dengan riwayat tool dan reasoning.
8. Compaction (manual) pada sesi ChatGPT.
9. Lampiran gambar (belum diuji di tahap 1).
10. Buka ulang aplikasi: tetap login, model ada, sesi lama berlanjut.
11. Dua jendela aktif bersamaan melewati waktu refresh: tidak ada yang terlempar.
12. Logout: model hilang di semua jendela, berkas tanpa token, sesi lama memberi pesan login.
13. Cabut akses dari pengaturan ChatGPT: request berikutnya `sessionRevoked`.
14. Workspace SSH: tidak ada provider ChatGPT di remote.
15. Cari di log dan dump model: tidak ada token.

Tes CLI (`apps/zcode-cli/packages/adapters/tests/chatgpt-*.test.ts`, server palsu lewat `fetch` tiruan):

- Transformasi: daftar putih, header, role, namespace, store/stream, content-type, delta mengalir sebelum stream selesai.
- Perakitan nonstreaming.
- Putaran tool: `function_call` → output → replay dengan reasoning terenkripsi.
- `response.failed` dan stream terpotong.
- Pemetaan galat per baris tabel, termasuk kuota tidak diulang dan kode sampai ke payload galat yang dibaca UI.
- 401 → satu kali minta token dengan sidik jari, tidak lebih.

Refresh bersamaan ada di Host, sedangkan unit test App sudah dipensiunkan. Ujinya berupa skenario runtime berulang `scripts/fungu-chatgpt-refresh-race.ts`: dua proses memakai modul penyimpanan atas berkas sementara dan server token palsu (disuntikkan lewat parameter konstruktor, bukan env), lalu dipastikan hanya ada satu panggilan refresh dan keduanya menerima token yang sama. Tidak ada unit test App baru.

Logout diuji dengan `scripts/fungu-chatgpt-logout.ts` (server OAuth palsu): logout saat penukaran kode masih berjalan, di instance yang sama maupun dari proses lain, tidak meninggalkan token dan mencabut token yang terbit; selama revoke berlangsung kunci berkas bebas dipakai.

## 8. Hasil tahap 1 (uji nyata 2027-01-01) dan yang belum diuji

Terbukti:

- Login dynamic registration lengkap; callback memuat `code, scope, state, iss, client_id`; `iss` tidak ada di dokumen tetapi sama dengan issuer.
- Token: access 3600 detik, `earliest_refresh_at` sekitar 6 menit sebelum habis; refresh 30 hari dan berotasi; refresh sebelum `earliest_refresh_at` diterima; access token lama masih berlaku setelah refresh.
- Revoke 200 (idempoten); sesudahnya refresh 400 `invalid_grant` / `error_reason: refresh_token_invalidated`, dan access token 401 `token_revoked`.
- `GET /v1/models` → `{"models":[…]}`. Terlihat saat itu: `gpt-6.3-astra`, `gpt-6.2-astra`, `gpt-6.2-sol`, `gpt-6.1-sol`, `gpt-6.1-terra`, `gpt-6-astra`, `gpt-6-sol`, `gpt-6-luna`, `gpt-5.6-luna`. Jangan menanam daftar ini di kode.
- Field katalog yang dipakai: `slug, display_name, description, context_window, default_reasoning_level, supported_reasoning_levels, input_modalities, visibility`. Tidak ada batas output. `base_instructions`, `model_messages`, `tool_mode` adalah metadata Codex, diabaikan.
- `/v1/responses` wajib `store:false`, `stream:true`, `input` array; tool fungsi biasa, namespace, dan `additional_tools` diterima; replay tool dan reasoning terenkripsi lewat AI SDK benar.

Belum diuji: tool call paralel, galat kuota/kelayakan nyata (dari dokumen saja), refresh bersamaan dengan server nyata (dengan server palsu sudah lulus), masa tenggang refresh token lama, effort `none/minimal`, login ulang dengan `client_id` tersimpan, `tool_search` dengan tool tertunda, proxy.

### Uji jendela (2027-01-01)

Profil terisolasi, Windows. Bagian ini memakai **server palsu** (authorize, token, katalog, `/v1/responses`, dan revoke dialihkan lewat tambalan sementara yang tidak di-commit), jadi membuktikan perilaku Fungu, bukan perilaku OpenAI.

| Skenario §7                           | Hasil dengan server palsu                                                                                                                                |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Login, akun, model, modal sambutan | Lulus                                                                                                                                                    |
| 2. Batal di browser                   | Tidak diuji (batal saat penukaran kode diuji lewat skrip logout)                                                                                         |
| 3. Streaming, effort, judul sesi      | Lulus (`low` dan `medium`)                                                                                                                               |
| 4. Dialog izin: izinkan dan tolak     | Lulus                                                                                                                                                    |
| 5. Batal                              | Lulus di tengah jawaban; di tengah tool tidak diuji                                                                                                      |
| 6. Subagent                           | Lulus                                                                                                                                                    |
| 7. Ganti model lalu balik             | Lulus dengan Claude Agent (Haiku, nyata); reasoning asing tidak terkirim                                                                                 |
| 8. Compaction manual                  | Lulus                                                                                                                                                    |
| 9. Lampiran gambar                    | Tidak diuji                                                                                                                                              |
| 10. Buka ulang aplikasi               | Sebagian: tetap login dan sesi tampil; tidak mengirim pesan baru sebelum logout                                                                          |
| 11. Dua jendela saat refresh          | Tidak diuji di jendela (skrip refresh bersamaan lulus)                                                                                                   |
| 12. Logout                            | Lulus di satu jendela: model dan provider hilang, berkas tanpa token, revoke terkirim, sesi lama mengajak login (lihat bawah); jendela kedua tidak diuji |
| 13. Cabut akses dari ChatGPT          | Tidak diuji                                                                                                                                              |
| 14. Workspace SSH                     | Tidak diuji                                                                                                                                              |
| 15. Token di log                      | Sebagian: log dev dan data profil uji bersih; dump model tidak diperiksa khusus                                                                          |

Juga lulus: banner kuota dengan **Manage usage**, kartu di tema gelap dan terang.

Perbaikan skenario 12 (diuji ulang di jendela nyata, server palsu, kolom chat sempit, bahasa Inggris): sesi lama bermodel `chatgpt/*` menampilkan "Sign in with ChatGPT to use this model." utuh dengan tombol **Continue with ChatGPT**; pemilih model tetap bisa memilih model lain dan banner hilang; login dari banner memulihkan model sesi tanpa buka ulang dan pesan berikutnya terjawab; logout lagi memunculkan banner kembali. Tampilan zh-CN tidak diperiksa di jendela.

### Uji akun nyata (2027-01-01)

Profil terisolasi, Windows, tanpa tambalan server. Semua request ChatGPT memakai `gpt-6-luna`.

| Skenario §7 | Hasil |
| --- | --- |
| 1. Login, akun, model, modal sambutan | Lulus |
| Centang model, pemilih model, effort | Lulus: hanya model tercentang muncul di grup ChatGPT |
| 3. Streaming dan judul sesi | Lulus: teks bertambah bertahap; judul terisi setelah giliran |
| 4. Dialog izin | Lulus untuk izinkan; tolak tidak diuji |
| 5. Batal | Lulus di tengah jawaban; di tengah tool tidak diuji |
| 6. Subagent | Lulus (`gpt-6-luna`, effort `medium` sesuai [effort-default.md](effort-default.md)) |
| 7. Ganti model lalu balik | Lulus dengan Claude Agent Haiku, riwayat tool terbawa; effort kembali ke `medium` saat model dipilih ulang |
| 8. Compaction manual | Lulus |
| 9. Lampiran gambar | Lulus (PNG kecil) |
| 10. Buka ulang aplikasi | Lulus: tetap login, pesan baru di sesi lama terjawab |
| 12. Logout | Lulus di satu jendela: kartu kembali belum login, provider hilang dari pemilih model, berkas token menyusut (token dihapus), sesi lama mengajak login |
| 15. Token di log | Lulus untuk log dev, log Host, log CLI, dan dump model (pencarian pola) |
| 2, 11, 13, 14 | Tidak diuji |

Tidak ditemukan bug produk. Percobaan login sebelumnya habis waktu 5 menit karena pengguna tidak di depan komputer; kartu kembali ke "belum login" tanpa galat. Di profil terisolasi, browser hanya memakai profil asli pengguna bila env `USERPROFILE`/`APPDATA`/`LOCALAPPDATA` dikembalikan saat `openExternal` (tambalan sementara, tidak di-commit, dicabut sebelum uji buka ulang dan logout).

## 9. Pembagian implementasi

Berurutan A → B → C. Tiap task menjalankan `pnpm typecheck`, `pnpm lint`, `pnpm architecture:check --changed` (pakai skill `architecture-governance`).

### Kontrak bersama (dibuat di A, dipakai B dan C)

`@zcode/shared/chatgpt`:

```ts
export const CHATGPT_PROVIDER_ID = "chatgpt";
export const CHATGPT_API_BASE_URL = "https://api.openai.com/v1";
export const CHATGPT_USAGE_URL = "https://chatgpt.com/settings/usage";
export const CHATGPT_EFFORTS = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const;
export type ChatGptEffort = (typeof CHATGPT_EFFORTS)[number];
export type ChatGptErrorCode = `fungu.chatgpt.${
  | "loginRequired"
  | "sessionRevoked"
  | "planNotGranted"
  | "notEligible"
  | "quotaExhausted"
  | "unavailable"
  | "modelUnavailable"
  | "unsupported"
  | "streamInterrupted"
  | "desktopOnly"}`;

export interface ChatGptModel {
  id: string;
  displayName: string;
  description?: string;
  contextWindow: number;
  efforts: ChatGptEffort[];
  supportsImage: boolean;
}
export interface ChatGptStatus {
  state: "signed-out" | "ready" | "plan-not-granted" | "reauth-required" | "error";
  account?: { email?: string; name?: string };
  errorCode?: ChatGptErrorCode;
}
export interface IChatGptService {
  getStatus(): Promise<ChatGptStatus>;
  beginLogin(input?: {
    newAccount?: boolean;
    consent?: boolean;
  }): Promise<{ loginId: string; url: string }>;
  waitForLogin(loginId: string): Promise<ChatGptStatus>;
  cancelLogin(loginId: string): Promise<void>;
  logout(): Promise<{ remoteRevoked: boolean }>;
  listModels(): Promise<ChatGptModel[]>; // hanya visibility "list", sudah disaring
}
```

Channel RPC: `chatgpt-service`.

Antarmuka Host internal (bukan RPC), di `packages/services/src/zcode-agent/zcodeAgent.ts`. `createChatGptService(deps)` mengembalikan `{ service, requestAuthResolver }` sebagai dua objek terpisah, karena semua properti layanan yang didaftarkan bisa dipanggil lewat RPC:

```ts
export interface HostRequestAuthResolver {
  handles(providerId: string): boolean;
  /** Melempar { transient: true } → Host menjawab -32033. */
  resolve(input: {
    providerId: string;
    rejectedTokenFingerprint?: string;
  }): Promise<ZCodeProviderRuntimeHeadersResponse>;
}
```

Pesan protokol (sudah ada, tidak berubah):

```jsonc
// runtime → Host
{ "method": "interaction/requestProviderRuntimeHeaders",
  "params": { "requestId": "…", "sessionId": "…", "workspace": {…}, "modelSelection": {…},
              "providerId": "chatgpt", "reason": "model-request",
              "rejectedProjectTokenFingerprint": "<sha256, hanya setelah 401>" } }
// Host → runtime
{ "headersApplied": true, "requestAuth": { "apiKey": "<access token>" } }
{ "headersApplied": false, "errorMessage": "fungu.chatgpt.sessionRevoked" }
```

### Task A: login, token, refresh, layanan Host, jalur token

Berkas:

- Baru: `packages/shared/src/chatgpt/{index,contract,module}.ts` + `CONTRACT.md`, `contract.example.ts`.
- Baru: `packages/services/src/chatgpt/{index,contract,module,node}.ts`, `chatgptService.ts`, `authStore.ts`, `oauth.ts` (PKCE, callback loopback, tukar/refresh/revoke, verifikasi ID token dengan `node:crypto`), `catalog.ts`, `CONTRACT.md`, `contract.example.ts`.
- Baru: `scripts/fungu-chatgpt-refresh-race.ts`.
- Ubah: `packages/shared/package.json` (export `./chatgpt`), `packages/shared/src/channels.ts`, `packages/services/src/{accessor,index,node}.ts`, `packages/services/src/zcode-agent/zcodeAgentService.ts` (opsi `hostRequestAuthResolvers`), `packages/desktop/src/host/index.ts`, `packages/client/src/remoteServiceAccess.ts`, `architecture-policy.yaml`, `apps/zcode-cli/packages/bootstrap/src/zcode-protocol-entrypoint.ts` (predikat refresh mencakup `chatgpt`).

Catatan: fetch ke OpenAI memakai fetch ber-proxy yang dipakai Host, bukan `fetch` mentah bila ada. Periksa bahwa `withFileLock` merebut kunci milik proses mati.

Selesai bila: login, `getStatus`, `listModels`, logout bekerja di Desktop dev (dibuktikan dengan akun yang diloginkan pengguna); skrip refresh bersamaan lulus; berkas token terenkripsi; tidak ada token di log atau jawaban RPC layanan.

### Task B: adapter inferensi, galat, tes

Berkas:

- Baru: `apps/zcode-cli/packages/adapters/src/model/chatgpt/` (`chatgpt-fetch.ts`, `chatgpt-error.ts`; modul arsitektur `chatgpt-adapter`), `apps/zcode-cli/packages/adapters/tests/chatgpt-*.test.ts`.
- CLI standalone: port header runtime standalone menolak provider `chatgpt` dengan `fungu.chatgpt.desktopOnly` (`bootstrap/src/app/standalone-account-provider-runtime.ts`).
- Ubah: `model-execution.ts` (`toAiSdkProviderConfig`/factory: base URL tetap, abaikan header konfigurasi, pasang pembungkus, `forceReasoning`), `runner.ts` (provider `chatgpt` memakai `refreshRuntimeHeadersBeforeAttempt` dari konteks, pesan `fungu.chatgpt.*` menjadi `ChatGptRequestError`), `account-request-retry.ts` (satu kali ulang 401 dengan sidik jari, tanpa `accountScope`).

Cabang di kode bersama hanya berupa pemeriksaan `providerId === CHATGPT_PROVIDER_ID` di ketiga berkas itu; sisanya di modul `chatgpt-*`.

Selesai bila: tes CLI bagian 7 lulus; dengan entri Registry buatan tangan, chat, tool, subagent, judul, dan compaction bekerja di jendela nyata; kode galat terbukti sampai ke UI (belum diverifikasi apakah `providerCode` berbentuk teks diteruskan utuh oleh `error-payload.ts`; kalau tidak, B memperbaiki `apps/zcode-cli/packages/core/src/errors/error-payload.ts`).

### Task C: UI, pemilih model, i18n, Registry

Berkas:

- Baru: `packages/ui/src/chatgpt/` (`ChatGptCard.tsx`, `ChatGptWelcomeDialog.tsx`, `ChatGptErrorAction.tsx`, `chatgptProvider.ts`, `useChatGpt.ts`, `index.ts`, aset logo).
- Ubah: `settings/model-provider-section/{constants.ts,Detail.tsx,Navigation.tsx,useModelProviderNavigation.ts,utils.tsx}`, `settings/ModelProviderSection.tsx`, `Root.tsx`, `v4/composer/V4ComposerToolbar.tsx`, tempat banner galat chat merender `ClaudeLoginErrorAction`, `i18n/locales/{en-US,zh-CN}.ts`.
- Ubah: `packages/shared/src/protocol.ts`, `validationAppSettings.ts` (`chatgptVisibleModels?: string[]`, `chatgptWelcomeSeen?: boolean`), `packages/services/src/setting/settingService.ts` (`FUNGU_OWNED_SETTING_KEYS`), `packages/services/src/model-provider/providerProvisioningSource.ts` (buang provider `chatgpt` beserta rujukannya di urutan/model default dari konfigurasi yang dikirim ke remote).

Antarmuka:

- `syncChatGptProvider(providerSettings, plan)` meniru `syncClaudeAgentProvider` (antrean serial). `ready` → daftarkan model yang dicentang; `signed-out` / `plan-not-granted` → hapus; `error` / `reauth-required` → biarkan.
- Entri Registry: `access {type:"api-key", apiKey:"unused"}`, `api {type:"openai-responses", baseUrl: CHATGPT_API_BASE_URL}`; `contextWindow` dari `context_window`; `supportsToolCall: true`, `supportsImage` dari katalog, video/audio/pdf `false`, `supportsNativeWebSearch: false`, `supportsJsonSchemaOutput: false`, `supportsMidConversationSystem: false`, `requiresMfjsToolSchema: false`; `reasoningLevel.map = '{"reasoning":{"effort":reasoningLevel}}'` (tanpa effort: `["disabled"]` dan map `"{}"`); `maxOutputTokens {max: 64000, map: "{}"}`.
- Periksa bahwa `useRecommendedConfig` pada `addPersonalModel` tidak menimpa effort/map untuk slug `gpt-*`; kalau menimpa, jangan dipakai.

Selesai bila: skenario 1-15 lulus, teks tersedia di kedua locale, pedoman merek terpenuhi, tampilan diperiksa di tema terang dan gelap, [fitur.md](fitur.md) dan [fitur.en.md](fitur.en.md) diperbarui statusnya.
