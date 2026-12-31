// Ikon Fungu dari bahasa desain kanvas (docs/fungu/gaya-racikan.md): node topi jamur, palet Hutan,
// bahan Taktil, gerak Lentur. Menulis SVG lalu merakit ../ikon-jamur-kanvas.html dan PNG-nya.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./", import.meta.url));

const TOPI =
  "M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z";
const BATANG =
  "M368 570H656C654 664 712 716 712 794C712 874 636 902 512 902S312 874 312 794C312 716 370 664 368 570Z";

function gambar(p, { wajah = true, kecil = false } = {}) {
  const titik = [];
  if (!kecil)
    for (let y = 104; y < 960; y += 136)
      for (let x = 104; x < 960; x += 136) titik.push(`<circle cx="${x}" cy="${y}" r="9"/>`);
  const mata = kecil
    ? `<ellipse cx="436" cy="764" rx="40" ry="54"/><ellipse cx="588" cy="764" rx="40" ry="54"/>`
    : `<ellipse cx="440" cy="762" rx="29" ry="41"/><ellipse cx="584" cy="762" rx="29" ry="41"/>`;
  const bintik = kecil
    ? `<circle cx="670" cy="342" r="100"/><circle cx="330" cy="430" r="74"/>`
    : `<circle cx="682" cy="326" r="84"/><circle cx="300" cy="420" r="60"/><circle cx="498" cy="222" r="40"/><circle cx="850" cy="500" r="42"/>`;
  return `<defs>
    <linearGradient id="${p}l" x2="0" y2="1"><stop stop-color="#5a9c70"/><stop offset="1" stop-color="#2a5c41"/></linearGradient>
    <radialGradient id="${p}t" cx=".35" cy="0" r="1.15"><stop stop-color="#ffe3a3"/><stop offset=".5" stop-color="#f7b740"/><stop offset="1" stop-color="#e8952a"/></radialGradient>
    <linearGradient id="${p}b" x2="0" y2="1"><stop stop-color="#fffaf0"/><stop offset="1" stop-color="#fbe6c2"/></linearGradient>
    <clipPath id="${p}ct"><path d="${TOPI}"/></clipPath>
    <clipPath id="${p}cb"><path d="${BATANG}"/></clipPath>
  </defs>
  <rect width="1024" height="1024" rx="232" fill="#173a28"/>
  <rect width="1024" height="982" rx="232" fill="url(#${p}l)"/>
  <g fill="#edf5ec" opacity=".16">${titik.join("")}</g>
  <g class="jamur" transform="translate(41 26) scale(.92)">
    <g class="batang">
      <path d="${BATANG}" fill="#d9a860" transform="translate(0 30)"/>
      <path d="${BATANG}" fill="url(#${p}b)"/>
      <g clip-path="url(#${p}cb)"><path d="M280 560H744V668C600 700 424 700 280 668Z" fill="#c98a3c" opacity=".38"/></g>
      ${wajah ? `<g class="mata" fill="#231803">${mata}</g>` : ""}
      ${wajah && !kecil ? `<g fill="#fff"><circle cx="450" cy="746" r="10"/><circle cx="594" cy="746" r="10"/></g><g fill="#f59a5b" opacity=".55"><ellipse cx="376" cy="816" rx="30" ry="19"/><ellipse cx="648" cy="816" rx="30" ry="19"/></g>` : ""}
    </g>
    <g class="topi">
      <path d="${TOPI}" fill="#a8621a" transform="translate(0 36)"/>
      <path d="${TOPI}" fill="url(#${p}t)"/>
      <g clip-path="url(#${p}ct)">
        <g fill="#fffaf0" opacity=".78">${bintik}</g>
        <path d="${TOPI}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="16" transform="translate(0 6)" style="clip-path:inset(0 0 50% 0)"/>
      </g>
    </g>
  </g>`;
}
const svg = (isi, tambahan = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" ${tambahan}><title>Fungu</title>${isi}</svg>\n`;

const berkas = {
  "fungu-kanvas": {},
  "fungu-kanvas-kecil": { kecil: true },
  "fungu-kanvas-polos": { wajah: false },
};
for (const [nama, o] of Object.entries(berkas)) writeFileSync(join(dir, `${nama}.svg`), svg(gambar("f", o)));

const img = (f, s) => `<img src="ikon-kanvas/${f}.svg" width="${s}" height="${s}" alt="">`;
const baris = (utama, kecil) => [64, 48, 32].map((s) => img(utama, s)).join("") + [24, 16].map((s) => img(kecil, s)).join("");
writeFileSync(
  join(dir, "../ikon-jamur-kanvas.html"),
  `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ikon Fungu dari kanvas</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:32px;background:#0f1a14 radial-gradient(#edf5ec1c 1px,transparent 1.5px) 0 0/28px 28px;color:#edf5ec;font:16px/1.45 Candara,"Trebuchet MS",sans-serif;font-variant-numeric:lining-nums}
h1{font-size:24px;margin:0 0 4px}.ket{color:#a3b8a8;margin:0}
.panggung{display:grid;grid-template-columns:320px 90px minmax(0,1fr);align-items:center;margin:28px 0;max-width:980px}
button.ikon{all:unset;cursor:pointer;display:block;width:320px;height:320px;-webkit-tap-highlight-color:transparent}
button.ikon:focus-visible{outline:3px solid #f2b544;outline-offset:8px;border-radius:78px}
.ikon svg{display:block;width:100%;overflow:visible}
.topi,.batang{transform-box:fill-box;transform-origin:50% 100%}
.tali{height:220px;width:100%}.tali path{fill:none;stroke:#4d6b58;stroke-width:3}
.kolom{display:grid;gap:26px;justify-items:start}
.node{position:relative;overflow:hidden;padding:16px 74px 16px 28px;border-radius:44px 44px 16px 16px;color:#231803;font-weight:700;font-size:18px;background:radial-gradient(130% 150% at 35% 0,color-mix(in oklab,var(--w) 55%,#fff),var(--w) 55%,color-mix(in oklab,var(--w) 88%,#000));box-shadow:inset 0 1px #ffffff90,0 5px 0 color-mix(in oklab,var(--w) 52%,#000)}
.node::before,.node::after{content:"";position:absolute;border-radius:50%;background:#fff8}.node::before{width:20px;height:20px;right:24px;top:9px}.node::after{width:11px;height:11px;right:52px;top:5px}
.uji{display:flex;flex-wrap:wrap;gap:16px}.bar{display:flex;align-items:center;gap:20px;padding:14px 22px;border-radius:18px;background:#fff}.bar.gelap{background:#1c1c1c}
h2{font-size:17px;margin:26px 0 10px}
</style>
<h1>Ikon Fungu, lahir dari kanvas</h1><p class="ket">Klik ikonnya: ia memantul dengan pegas yang sama seperti node kanvas.</p>
<div class="panggung"><button class="ikon" aria-label="Pantulkan ikon">${svg(gambar("h"), 'aria-hidden="true"')}</button>
<svg class="tali" viewBox="0 0 90 220" preserveAspectRatio="none" aria-hidden="true"><path d="M0 110C50 110 40 28 90 28M0 110H90M0 110C50 110 40 192 90 192"/></svg>
<div class="kolom"><div class="node" style="--w:#f2b544">Toko Online</div><div class="node" style="--w:#8cc8f0">Aplikasi Gudang</div><div class="node" style="--w:#c9a4f0">API</div></div></div>
<h2>Ukuran nyata: 64, 48, 32, lalu versi sederhana untuk 24 dan 16 px</h2>
<div class="uji"><div class="bar">${baris("fungu-kanvas", "fungu-kanvas-kecil")}</div><div class="bar gelap">${baris("fungu-kanvas", "fungu-kanvas-kecil")}</div></div>
<h2>Kalau tanpa wajah</h2>
<div class="uji"><div class="bar">${baris("fungu-kanvas-polos", "fungu-kanvas-polos")}</div><div class="bar gelap">${baris("fungu-kanvas-polos", "fungu-kanvas-polos")}</div></div>
<script>
// Sama dengan --fungu-spring di packages/ui/src/fungu-material.css
const PEGAS="linear(0,0.009,0.035 2.1%,0.141,0.281 6.7%,0.723 12.9%,0.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,0.991,0.977 51%,0.974 53.8%,0.975 57.1%,0.997 69.8%,1.003 76.9%,1)";
const tombol=document.querySelector(".ikon"),topi=tombol.querySelector(".topi"),batang=tombol.querySelector(".batang");
const pantul=()=>{
  if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  topi.animate([{transform:"translateY(70px) scale(1.1,.8)"},{transform:"none"}],{duration:620,easing:PEGAS});
  batang.animate([{transform:"scale(1.16,.74)"},{transform:"none"}],{duration:560,easing:PEGAS});
};
tombol.addEventListener("click",pantul);
</script></html>`,
);

const edge = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
].find(existsSync);
execFileSync(
  edge,
  [
    "--headless=new",
    "--hide-scrollbars",
    `--user-data-dir=${join(tmpdir(), "fungu-ikon-kanvas")}`,
    "--window-size=1060,760",
    `--screenshot=${join(dir, "../ikon-jamur-kanvas.png")}`,
    new URL("../ikon-jamur-kanvas.html", import.meta.url).href,
  ],
  { stdio: "ignore" },
);
