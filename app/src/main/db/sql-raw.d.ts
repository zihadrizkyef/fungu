/** Berkas .sql diimpor sebagai teks oleh Vite, jadi ikut masuk ke bundel main. */
declare module '*.sql?raw' {
  const isi: string
  export default isi
}
