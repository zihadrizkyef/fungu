# Kartu pertanyaan Claude (`AskUserQuestion`)

Chat dengan model Claude menjalankan tool **`AskUserQuestion`** lewat proses `claude`. Tool itu
bukan izin alat biasa: CLI selalu menunggu jawaban client. Spec ini memastikan pertanyaannya
tampil sebagai kartu pertanyaan Fungu (ElicitationDialog yang sama dengan chat ZCode) dan
jawabannya kembali ke CLI, termasuk ketika sesi sedang **Full access**.

## Fakta protokol (diverifikasi 2026-12-09, Claude Code 2.1.335)

- CLI dijalankan dengan `--permission-prompt-tool stdio` (lihat
  [claude-subscription.md](claude-subscription.md) §4).
- `AskUserQuestion` tiba sebagai `control_request` subtype `can_use_tool` dengan
  `tool_name: "AskUserQuestion"`, `input.questions[]`, dan **`requires_user_interaction: true`**.
  Permintaan ini tetap dikirim walau proses memakai `--permission-mode bypassPermissions`;
  CLI tidak pernah menjalankan tool ini sendiri.
- Jawaban diterima lewat `control_response`:

  ```json
  { "response": { "behavior": "allow",
                  "updatedInput": { ...input, "answers": { "<teks pertanyaan>": "<jawaban>" } } } }
  ```

  CLI lalu menghasilkan tool result `Your questions have been answered: "…"="…"` dan giliran
  berlanjut memakai jawaban itu. `behavior: "deny"` menghasilkan error tool.
- Jalur lama (client menulis baris `user` + `tool_result` sendiri) tidak dipakai lagi oleh CLI
  versi ini; satu-satunya jalur adalah `control_response`.

## Perilaku

1. **Kartu pertanyaan, bukan kartu izin.** `can_use_tool` untuk `AskUserQuestion` menjadi
   `PermissionRequested` dengan `toolName: "AskUserQuestion"`; proyeksi v4 memetakannya menjadi
   interaksi `userInput` berisi `questions`, lalu UI menampilkan `ElicitationDialog`
   (`createPendingInteractionFromPermissionEvent` → `readAskUserQuestionPayloadQuestions`).
2. **Tidak pernah auto-allow.** Short-circuit `shouldAutoAllow()` (sesi target Full access tapi
   proses belum bypass) hanya untuk izin alat biasa. Permintaan pertanyaan selalu dipancarkan
   sebagai kartu, di mode `default`, `auto`/guarded, maupun `bypassPermissions`.
3. **Tanpa tawaran ganti mode.** Kartu pertanyaan memakai `fullAccessSupported: false`; baris
   "Allow and switch to Full access/Guarded" hanya milik izin alat.
4. **Tidak ikut auto-approve mode.** Interaksi pertanyaan tidak didaftarkan di
   `pendingApprovals`, jadi memindahkan sesi ke Full access di tengah run tidak menjawab
   pertanyaan atas nama user.
5. **Jawaban terstruktur.** UI mengirim `resolveInteraction { action: "accept",
   content: { answers } }` (lihat `buildElicitationResponseContent`). Adapter menggabungkan
   `answers` — dan `annotations` bila ada — ke `updatedInput` dari input asli. Hanya field yang
   dikenal schema `AskUserQuestion` yang dikirim; field kompatibilitas UI (`answer_0`, `answer`)
   dibuang karena schema tool ketat.
6. **Tolak/batal.** `action: "decline"`/`"cancel"` (atau opsi deny) mengirim
   `behavior: "deny"` (+ `message` bila ada teks bebas) dan memancarkan `PermissionDenied`,
   sama seperti izin yang ditolak.
7. **Giliran berakhir sebelum dijawab.** Handle cancel yang sudah ada mengirim deny dan
   `PermissionDenied`, sehingga kartu hilang dari proyeksi dan tidak ada dialog macet.
8. **Multi-pertanyaan** (1–4) tampil sebagai tab di satu kartu; jawaban tiap pertanyaan
   dikirim sekaligus dalam satu `answers`.

## Pemilik state dan urutan event

```
claude stdout
  control_request(can_use_tool, AskUserQuestion)
    → handleClaudeControlRequest
        1. daftarkan responder di bridge (id: claude:<request_id>)
        2. kirim PermissionRequested { toolName, input, fullAccessSupported: false }
             → product-projection: pendingInteractions += userInput(questions)
             → V4InteractionDialogs: ElicitationDialog
    → user menjawab
         resolveInteraction(action: accept, content: { answers })
           → responder bridge
                tulis control_response: allow + updatedInput(input + answers)
                kirim PermissionResolved
    → CLI: tool result "Your questions have been answered: …" → giliran lanjut
```

Mode sesi tetap milik `runtime/execution_state`; kartu pertanyaan tidak mengubahnya.

## Skenario uji

1. Sesi **Full access**, Claude memanggil `AskUserQuestion` 3 pertanyaan → kartu tampil (tidak
   ada auto-allow), pilih opsi tiap pertanyaan → CLI menerima jawaban dan melanjutkan.
2. Mode **Ask before changes** (`default`) → perilaku sama; tidak muncul kartu izin Allow/Deny
   terpisah untuk tool pertanyaan.
3. Mode **guarded/auto** → sama seperti (2).
4. Kartu dibiarkan terbuka lalu giliran dihentikan → kartu tertutup, tidak ada dialog macet.
5. User menolak/menutup kartu → CLI menerima deny; tidak ada jawaban palsu yang dikirim.

## Batasan

- Berlaku untuk CLI yang mengirim `requires_user_interaction` lewat `can_use_tool` (diuji
  2.1.335). Deteksi tool dari stream asisten + `tool_result` mandiri tidak dipakai karena bisa
  membalas dua kali bersama jalur control request.
- `annotations` didukung jalurnya tetapi UI saat ini belum mengirimnya.
- opencode belum punya padanan tool ini; helper jawaban diletakkan di lapisan bersama
  `external-engine/` agar mesin lain bisa memakainya tanpa cabang per provider.
- Qwen Code CLI punya padanan (`ask_user_question`) yang masuk lewat jalur ACP: tiba sebagai
  `session/request_permission` dengan `_meta.qwenInteractionKind:"user_question"` dan dijawab
  `{outcome:…, answers:{"<indeks>":"<jawaban>"}}` (kunci **indeks**, bukan teks pertanyaan seperti
  Claude). Aturan kartu di spec ini (tidak pernah auto-allow, tanpa tawaran ganti mode, dst.)
  berlaku sama; detail wire format di [qwen-cli.md](qwen-cli.md) §Izin, konversinya lewat hook
  descriptor `questionAnswerExtras` di lapisan ACP generik.
