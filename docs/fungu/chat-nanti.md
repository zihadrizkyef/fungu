# Chat Nanti di kanvas

Status: 2026-12-04, sudah diterapkan (uji jendela belum).

## Tujuan

Kanvas (lihat [kanvas.md](kanvas.md)) menampilkan chat yang perlu difokuskan. Selain **Selesai**
(keluar dari fokus, node hilang), user perlu keadaan tengah: chat tetap tampil di kanvas tetapi
diredupkan, tanda "tunda dulu, jangan hilang".

## Keadaan node chat

| Keadaan | Tampilan | Asal |
| --- | --- | --- |
| Normal | Penuh (100%) | Ada di daftar fokus, tidak ditandai Nanti |
| Nanti | Redup (opacity 0.32), border dan garis penghubung putus-putus | Ada di daftar fokus dan ditandai Nanti |
| Selesai | Hilang dari kanvas (0%) | Keluar dari daftar fokus (tombol Selesai) |

## Aturan

1. Toggle lewat menu klik kanan node chat. Item **Tandai nanti** (en: "Mark for later") berada tepat
   di bawah **Selesai chat**. Saat chat sudah Nanti, item berganti menjadi **Fokuskan lagi**
   (en: "Focus again").
2. Nanti hanya mengubah tampilan. Chat tetap di daftar fokus, tidak masuk atau keluar dari fokus.
3. **Selesai** (`setTaskFocused(task, false)`) juga menghapus tanda Nanti. **Urungkan** mengembalikan
   fokus saja, tidak tanda Nanti.
4. Node Nanti yang sedang dipilih atau dibuka tetap penuh, supaya chat yang sedang dikerjakan
   tidak terlihat hilang.
5. Sidebar daftar Fokus juga meredupkan baris chat Nanti (tanpa menu baru di sidebar).
6. Tidak ada ikon atau teks tambahan di node. Redup dibedakan dari "belum difokuskan" (opacity 60%
   di sidebar) dengan nilai yang berbeda.

## Penyimpanan

- Preferensi UI per perangkat, di kunci yang sama dengan `focusedTasks`:
  `zcode-project-sidebar-preferences`, field `laterTasks: string[]`.
- Elemen adalah `taskFocusKey` = `[hostId, workspaceKey, taskId]`, sama dengan `focusedTasks`.
- Penulis tunggal: `setTaskLater` dan `setTaskFocused` di
  `packages/ui/src/project-sidebar/useProjectSidebarPreferences.ts`. Tidak ada perubahan DB,
  protokol, Host, atau CLI.

## Kode

- Menu dan node: `packages/ui/src/project-sidebar/canvas/canvas-node-menu.tsx`,
  `canvas-nodes.tsx`, `CanvasView.tsx`, `canvas.css` (kelas `is-later`).
- Sidebar: `ProjectTaskRows.tsx`, `grouped/task-row.tsx` (membaca `laterTasks` dari
  `ProjectTaskListContext`).
- Wiring: `packages/ui/src/project-sidebar/index.tsx`.
- Teks: `project.canvasMarkLater`, `project.canvasResumeFocus` di `packages/ui/src/i18n/locales/`.

## Penerimaan

1. Klik kanan chat, pilih **Tandai nanti**: node redup; label menu berganti **Fokuskan lagi**.
2. **Fokuskan lagi** mengembalikan node ke penuh; tanda bertahan setelah reload.
3. **Selesai** pada chat Nanti menghilangkan node; **Urungkan** memunculkannya lagi tanpa redup.
4. Baris Fokus di sidebar untuk chat Nanti ikut redup.
5. Tema terang dan gelap sama-sama terbaca.
