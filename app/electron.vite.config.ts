import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// Pratinjau lampiran (T-129) memutar video dan membuka PDF dari URL `blob:` milik renderer
// sendiri. Hanya dua direktif itu yang dilonggarkan; `object-src` tetap 'none'.
const CSP_MEDIA = "media-src 'self' blob:; frame-src 'self' blob:"

// Saat dev, Vite butuh 'unsafe-inline' dan websocket localhost untuk hot reload.
const CSP_DEV =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; font-src 'self' data:; " +
  `${CSP_MEDIA}; ` +
  "connect-src 'self' ws://localhost:* http://localhost:*"

// Build produksi: tidak ada localhost, tidak ada 'unsafe-inline' untuk script.
// style-src tetap 'unsafe-inline' karena React menulis atribut style langsung di elemen.
// `frame-ancestors` sengaja tidak dipakai: diabaikan kalau CSP dikirim lewat <meta>.
const CSP_PRODUKSI =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; " +
  `${CSP_MEDIA}; ` +
  "object-src 'none'; base-uri 'none'; form-action 'none'"

/** Mengganti penanda %CSP% di index.html sesuai mode: dev atau produksi. */
function pluginCsp(): Plugin {
  return {
    name: 'fungu-csp',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        return html.replace('%CSP%', ctx.server ? CSP_DEV : CSP_PRODUKSI)
      }
    }
  }
}

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer'),
        '@shared': resolve('src/shared')
      }
    },
    plugins: [react(), pluginCsp()]
  }
})
