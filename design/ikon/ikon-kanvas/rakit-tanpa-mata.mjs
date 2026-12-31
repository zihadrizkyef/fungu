// Ikon kanvas tanpa mata: ramai lewat komposisi (miring, teman, lompatan), bukan wajah.
// Menulis SVG lalu merakit ../ikon-jamur-tanpa-mata.html dan PNG-nya.
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = fileURLToPath(new URL("./", import.meta.url));

const TOPI =
  "M100 500C100 290 268 150 512 150S924 290 924 500V512C924 580 880 614 818 614H206C144 614 100 580 100 512Z";
const BATANG =
  "M384 570H640C638 650 700 690 700 756C700 828 626 852 512 852S324 828 324 756C324 690 386 650 384 570Z";
// terang, utama, gelap, tepi
const WARNA = {
  amber: ["#ffe3a3", "#f7b740", "#e8952a", "#a8621a"],
  biru: ["#d3ecff", "#8cc8f0", "#62a8dc", "#3a6f9c"],
  ungu: ["#ecdcff", "#c9a4f0", "#a97fdc", "#6f4d9e"],
};

// x, y = titik tengah jamur; s = skala; r = kemiringan
function jamur(p, warna, x, y, s, r, kecil) {
  const [a, b, c, tepi] = WARNA[warna];
  const bintik = kecil
    ? `<circle cx="660" cy="350" r="104"/><circle cx="310" cy="430" r="78"/>`
    : `<circle cx="672" cy="336" r="96"/><circle cx="292" cy="424" r="68"/><circle cx="470" cy="222" r="46"/><circle cx="858" cy="512" r="50"/><circle cx="478" cy="548" r="38"/>`;
  return `<defs>
    <radialGradient id="${p}t" cx=".35" cy="0" r="1.15"><stop stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>
    <linearGradient id="${p}b" x2="0" y2="1"><stop stop-color="#fffaf0"/><stop offset="1" stop-color="#fbe6c2"/></linearGradient>
    <clipPath id="${p}ct"><path d="${TOPI}"/></clipPath><clipPath id="${p}cb"><path d="${BATANG}"/></clipPath>
  </defs>
  <g transform="translate(${x} ${y}) rotate(${r}) scale(${s}) translate(-512 -515)">
    <path d="${BATANG}" fill="#d9a860" transform="translate(0 34)"/>
    <path d="${BATANG}" fill="url(#${p}b)"/>
    <g clip-path="url(#${p}cb)"><path d="M280 560H744V676C600 712 424 712 280 676Z" fill="#c98a3c" opacity=".38"/></g>
    <path d="${TOPI}" fill="${tepi}" transform="translate(0 40)"/>
    <path d="${TOPI}" fill="url(#${p}t)"/>
    <g clip-path="url(#${p}ct)"><g fill="#fffaf0" opacity=".82">${bintik}</g>
      <path d="${TOPI}" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="16" transform="translate(0 6)" style="clip-path:inset(0 0 50% 0)"/></g>
  </g>`;
}
const bayang = (x, y, rx) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${rx * 0.2}" fill="#12301f" opacity=".4"/>`;

const opsi = [
  [
    "berdua",
    "1 · Berdua",
    "Jamur besar condong, si kecil biru ikut menemani. Seperti project dan anaknya di kanvas.",
    (p, k) =>
      bayang(446, 842, 200) + bayang(778, 888, 112) +
      jamur(`${p}a`, "amber", 436, 510, 0.88, -9, k) +
      jamur(`${p}b`, "biru", 772, 726, 0.44, 11, k),
  ],
  [
    "melompat",
    "2 · Melompat",
    "Satu jamur saja, tertangkap di tengah pantulan.",
    (p, k) => bayang(512, 896, 170) + jamur(`${p}a`, "amber", 512, 470, 0.94, -13, k),
  ],
  [
    "bertiga",
    "3 · Bertiga",
    "Serumpun kecil dengan tiga warna node kanvas.",
    (p, k) =>
      bayang(512, 818, 180) + bayang(236, 884, 100) + bayang(800, 884, 90) +
      jamur(`${p}a`, "amber", 512, 470, 0.86, 0, k) +
      jamur(`${p}b`, "biru", 236, 736, 0.4, -12, k) +
      jamur(`${p}c`, "ungu", 798, 752, 0.36, 12, k),
  ],
];

function svg(p, isi, kecil) {
  const titik = [];
  if (!kecil)
    for (let y = 104; y < 960; y += 136)
      for (let x = 104; x < 960; x += 136) titik.push(`<circle cx="${x}" cy="${y}" r="9"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><title>Fungu</title>
  <defs><linearGradient id="${p}l" x2="0" y2="1"><stop stop-color="#5a9c70"/><stop offset="1" stop-color="#2a5c41"/></linearGradient></defs>
  <rect width="1024" height="1024" rx="232" fill="#173a28"/>
  <rect width="1024" height="982" rx="232" fill="url(#${p}l)"/>
  <g fill="#edf5ec" opacity=".16">${titik.join("")}</g>
  ${isi(p, kecil)}</svg>\n`;
}

const img = (f, s) => `<img src="ikon-kanvas/${f}.svg" width="${s}" height="${s}" alt="">`;
const kartu = opsi.map(([f, nama, ket, isi]) => {
  writeFileSync(join(dir, `${f}.svg`), svg("f", isi, false));
  writeFileSync(join(dir, `${f}-kecil.svg`), svg("f", isi, true));
  const baris = [64, 48, 32].map((s) => img(f, s)).join("") + [24, 16].map((s) => img(`${f}-kecil`, s)).join("");
  return `<section><h2>${nama}</h2>${img(f, 290)}<p>${ket}</p><div class="bar">${baris}</div><div class="bar gelap">${baris}</div></section>`;
});
writeFileSync(
  join(dir, "../ikon-jamur-tanpa-mata.html"),
  `<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Ikon Fungu tanpa mata</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;padding:32px;background:#0f1a14 radial-gradient(#edf5ec1c 1px,transparent 1.5px) 0 0/28px 28px;color:#edf5ec;font:16px/1.45 Candara,"Trebuchet MS",sans-serif;font-variant-numeric:lining-nums}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:36px}h2{font-size:20px;margin:0 0 14px}p{color:#a3b8a8;min-height:70px;margin:14px 0}.bar{display:flex;align-items:center;justify-content:space-between;padding:12px 18px;border-radius:18px;background:#fff;margin-top:10px;max-width:290px}.gelap{background:#1c1c1c}</style>
<main>${kartu.join("")}</main></html>`,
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
    "--window-size=1060,680",
    `--screenshot=${join(dir, "../ikon-jamur-tanpa-mata.png")}`,
    new URL("../ikon-jamur-tanpa-mata.html", import.meta.url).href,
  ],
  { stdio: "ignore" },
);
