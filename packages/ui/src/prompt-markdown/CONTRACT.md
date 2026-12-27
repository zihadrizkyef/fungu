# prompt-markdown

Markdown pesan pengguna di composer dan bubble. Aturan lengkap: `docs/fungu/composer-markdown.md`.

Invarian:

- `grammar.ts` satu-satunya tata bahasa; composer dan bubble tidak mengurai markdown sendiri.
- Composer hanya mendekorasi: tidak menambah, memecah, atau mengubah node Lexical.
- Teks yang terkirim tidak pernah diubah oleh modul ini.
