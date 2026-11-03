// Rekam demo 30 detik dari mockup Fungu Node Tree → MP4.
// Waktu di halaman diganti jam virtual, jadi tiap frame pas 1/30 detik walau screenshot lambat.
// Pakai: node scripts/rekam-demo.js <output.mp4>   (butuh puppeteer-core, Chrome, ffmpeg)
const puppeteer = require("puppeteer-core");
const { spawn } = require("child_process");

const SRC = "file:///D:/Dev/Claude/Projects/Fungu/design/acuan/Fungu%20Node%20Tree.html";
const OUT = process.argv[2];
const FPS = 30, DUR = 30;

// --- jam virtual (dipasang sebelum skrip halaman jalan) ---
const CLOCK = () => {
  let vt = 0, tid = 1; const raf = [], timers = [], seen = new WeakMap();
  const realNow = Date.now();
  performance.now = () => vt; Date.now = () => realNow + vt;
  window.requestAnimationFrame = cb => { raf.push({ id: tid, cb }); return tid++; };
  window.cancelAnimationFrame = id => { const i = raf.findIndex(r => r.id === id); if (i >= 0) raf.splice(i, 1); };
  window.setTimeout = (cb, ms = 0) => { timers.push({ id: tid, cb, at: vt + ms }); return tid++; };
  window.clearTimeout = id => { const i = timers.findIndex(r => r.id === id); if (i >= 0) timers.splice(i, 1); };
  window.__clock = {
    advance(to) {
      vt = to;
      timers.sort((a, b) => a.at - b.at);
      while (timers.length && timers[0].at <= vt) timers.shift().cb();
      raf.splice(0).forEach(r => r.cb(vt));
      // animasi & transisi CSS ikut jam virtual
      for (const a of document.getAnimations()) {
        if (!seen.has(a)) seen.set(a, vt);
        a.pause(); a.currentTime = vt - seen.get(a);
      }
    },
  };
};

// --- naskah: overlay (kursor, caption, kartu judul) + aksi di UI ---
const STORY = () => {
  const css = document.createElement("style");
  css.textContent = `
  #ov { position: fixed; inset: 0; pointer-events: none; z-index: 99; font-family: "Plus Jakarta Sans", sans-serif; }
  #cur { position: absolute; left: 0; top: 0; width: 26px; height: 26px; filter: drop-shadow(0 2px 4px rgba(0,0,0,.45)); }
  #rip { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 3px solid #ffb26b; opacity: 0; }
  #cap { position: absolute; left: 50%; bottom: 64px; padding: 12px 24px; border-radius: 99px; font-size: 22px; font-weight: 700; white-space: nowrap;
    background: rgba(28,26,32,.9); color: #fff; border: 1px solid rgba(255,255,255,.12); box-shadow: 0 10px 30px rgba(0,0,0,.35); }
  #cap small { display: block; font-size: 14px; font-weight: 500; color: #c9c3cf; text-align: center; margin-top: 2px; }
  #sec { position: absolute; left: 50%; top: 62px; transform: translateX(-50%); padding: 5px 14px; border-radius: 99px; font-size: 13px; font-weight: 700;
    letter-spacing: .08em; text-transform: uppercase; color: #fff; background: linear-gradient(135deg, #ffb26b, #ff7c8e); box-shadow: 0 6px 18px rgba(255,124,142,.35); }
  .card { position: absolute; inset: 0; display: grid; place-items: center; text-align: center; color: #fff;
    background: radial-gradient(circle at 50% 42%, #2c2533, #161417 70%); }
  .card .lg { display: inline-flex; align-items: center; gap: 18px; font-size: 76px; font-weight: 800; letter-spacing: -1px; }
  .card .lg i { width: 64px; height: 64px; border-radius: 20px; background: linear-gradient(135deg, #ffb26b, #ff7c8e); box-shadow: 0 10px 40px rgba(255,140,120,.45); }
  .card p { margin: 14px 0 0; font-size: 26px; color: #c9c3cf; font-weight: 500; }
  .card .feat { margin-top: 28px; display: flex; gap: 12px; justify-content: center; }
  .card .feat span { padding: 8px 16px; border-radius: 99px; font-size: 17px; font-weight: 600; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.12); }`;
  document.head.appendChild(css);
  const ov = document.createElement("div"); ov.id = "ov";
  ov.innerHTML = `
    <div class="card" id="intro"><div><div class="lg"><i></i>Fungu</div><p>Satu kanvas untuk semua agent coding-mu</p></div></div>
    <div id="sec"></div><div id="cap"></div><div id="rip"></div>
    <svg id="cur" viewBox="0 0 24 24"><path d="M4 2 L4 19 L8.6 14.8 L11.6 21.4 L14.6 20 L11.7 13.6 L18 13.4 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>
    <div class="card" id="outro"><div><div class="lg"><i></i>Fungu</div><p>Lihat semua agent-mu, pilih yang dikerjakan hari ini.</p>
      <div class="feat"><span>💬 Pindah chat sekali klik</span><span>🙋 Tahu siapa butuh kamu</span><span>⭐ Fokus tugas hari ini</span><span>✅ Singkirkan yang beres</span></div></div></div>`;
  document.body.appendChild(ov);

  const $ = s => document.querySelector(s);
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const clamp = t => Math.max(0, Math.min(1, t));
  const fade = (t, a, b, d = .35) => clamp((t - a) / d) * clamp((b - t) / d);
  const center = el => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  const nodeEl = name => [...document.querySelectorAll("[data-node]")].find(e => e.querySelector(".nm")?.textContent === name);
  const nodeAt = name => () => { const r = nodeEl(name).getBoundingClientRect(); return { x: r.left + Math.min(90, r.width / 2), y: r.top + r.height / 2 }; };
  // fit versi video: sisakan ruang atas (label bagian) dan bawah (caption)
  fit = instant => {
    const v = Object.values(lastPos); if (!v.length) return;
    const x0 = Math.min(...v.map(p => p.x)), y0 = Math.min(...v.map(p => p.y));
    const x1 = Math.max(...v.map(p => p.x + p.w)), y1 = Math.max(...v.map(p => p.y + p.h));
    const W = viewW(), H = canvas.clientHeight, TOP = 56, BOT = 140;
    const k = Math.min(1.1, (W - 100) / (x1 - x0), (H - TOP - BOT) / (y1 - y0));
    camTo({ x: (W - (x1 - x0) * k) / 2 - x0 * k, y: TOP + (H - TOP - BOT - (y1 - y0) * k) / 2 - y0 * k, k }, instant);
  };
  fit(true);
  // sama seperti klik node chat di kanvas
  const bukaChat = name => { const n = find(name), first = !openChat; sel = n; openChat = n; render(); if (first) fit(); };

  // [mulai, selesai, target kursor]; target dihitung saat gerakan dimulai
  const moves = [
    [2.4, 3.2, () => center(nodeEl("Kerjaan Rumah").querySelector(".tog"))],
    [4.6, 5.4, () => center($("#legend"))],
    [5.8, 6.6, nodeAt("Diskon bertingkat")],
    [8.2, 9.0, nodeAt("Notif pintu ke HP")],
    [10.2, 11.0, nodeAt("Mockup node tree")],
    [12.2, 12.9, () => center($("#needBtn"))],
    [13.8, 14.6, () => center($("[data-ans='y']"))],
    [15.8, 16.3, () => center($("[data-close]"))],
    [16.6, 17.2, () => center($("#doneBtn"))],
    [19.3, 19.9, () => center($("#focusBtn"))],
    [21.6, 22.4, nodeAt("Olsera POS")],
    [24.6, 25.2, () => center($("[data-view]"))],
  ];
  // [waktu, aksi, ada efek klik?]
  const clicks = [
    [3.3, () => nodeEl("Kerjaan Rumah").querySelector(".tog").click(), 1],
    [3.9, () => fit(), 0],
    [6.7, () => bukaChat("Diskon bertingkat"), 1],
    [9.1, () => bukaChat("Notif pintu ke HP"), 1],
    [11.1, () => bukaChat("Mockup node tree"), 1],
    [13.0, () => $("#needBtn").click(), 1],
    [14.7, () => $("[data-ans='y']").click(), 1],
    [16.4, () => $("[data-close]").click(), 1],
    [17.3, () => $("#doneBtn").click(), 1],
    [20.0, () => $("#focusBtn").click(), 1],
    [22.5, () => {}, 1], // klik 2×
    [22.68, () => enter(find("Olsera POS")), 1],
    [25.3, () => $("[data-view]").click(), 1],
  ];
  const caps = [
    [2.2, 4.4, "🧠 Semua proyek & agent-mu dalam satu pohon", "Kantor, rumah, side project. Semua tertata."],
    [4.6, 6.4, "🚦 Status tiap agent kelihatan sekilas", "Lagi jalan, butuh kamu, nunggu, beres, ada kendala"],
    [6.6, 9.0, "💬 Klik node untuk membuka chat-nya"],
    [9.1, 12.0, "🔀 Pindah antar chat, antar proyek, sekali klik", "Olsera POS → Smart home → Fungu"],
    [12.2, 16.2, "🙋 Agent yang butuh izinmu langsung kelihatan", "Setujui dari sini, agent lanjut kerja"],
    [16.5, 19.3, "✅ Sembunyikan chat yang sudah beres", "Kanvas jadi lebih lega"],
    [19.5, 22.3, "⭐ Fokus hari ini", "Cuma proyek yang harus dikerjakan sekarang"],
    [22.5, 24.9, "📂 Masuk ke satu proyek, kerjakan satu per satu"],
    [25.1, 27.2, "🧭 Balik ke gambaran besar kapan saja"],
  ];
  const secs = [[2.2, 6.4, "Gambaran besar"], [6.6, 16.2, "Pindah chat"], [16.5, 27.2, "Kelola prioritas"]];

  let cur = { x: 800, y: 470 }, mv = null, done = new Set(), ripT = -9;
  window.__story = t => {
    clicks.forEach(([at, fn, rip], i) => { if (t >= at && !done.has("c" + i)) { done.add("c" + i); fn(); if (rip) ripT = at; } });
    moves.forEach(([a, b, tg], i) => {
      if (t >= a && !done.has("m" + i)) { done.add("m" + i); mv = { a, b, from: { ...cur }, to: tg() }; }
    });
    if (mv) { const k = ease(clamp((t - mv.a) / (mv.b - mv.a))); cur = { x: mv.from.x + (mv.to.x - mv.from.x) * k, y: mv.from.y + (mv.to.y - mv.from.y) * k }; }
    const press = t - ripT < .12 ? .85 : 1;
    $("#cur").style.transform = `translate(${cur.x - 5}px,${cur.y - 3}px) scale(${press})`;
    $("#cur").style.opacity = clamp((t - 2) / .3) * clamp((27.4 - t) / .3);
    const rp = (t - ripT) / .45;
    $("#rip").style.cssText = `left:${cur.x}px;top:${cur.y}px;opacity:${rp >= 0 && rp < 1 ? 1 - rp : 0};transform:scale(${.4 + rp * 1.2})`;
    // caption
    const c = caps.find(([a, b]) => t >= a - .1 && t <= b + .1), cap = $("#cap");
    if (c) { const o = fade(t, c[0], c[1]); cap.innerHTML = c[2] + (c[3] ? `<small>${c[3]}</small>` : ""); cap.style.opacity = o; cap.style.transform = `translate(-50%, ${(1 - o) * 14}px)`; }
    else cap.style.opacity = 0;
    // label bagian
    const s = secs.find(([a, b]) => t >= a - .1 && t <= b + .1), sec = $("#sec");
    if (s) { sec.textContent = s[2]; sec.style.opacity = fade(t, s[0], s[1]); } else sec.style.opacity = 0;
    // kartu pembuka & penutup
    $("#intro").style.opacity = 1 - clamp((t - 1.6) / .5);
    $("#intro .lg").style.transform = `scale(${1 + clamp(t / 2.1) * .06})`;
    const oo = clamp((t - 27.3) / .5);
    $("#outro").style.opacity = oo;
    $("#outro > div").style.transform = `translateY(${(1 - ease(oo)) * 20}px)`;
  };
};

(async () => {
  const browser = await puppeteer.launch({
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless: true, args: ["--hide-scrollbars", "--font-render-hinting=none"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.2 });
  await page.evaluateOnNewDocument(CLOCK);
  await page.goto(SRC, { waitUntil: "networkidle0" });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(STORY);

  const ff = spawn("ffmpeg", ["-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", OUT],
    { stdio: ["pipe", "ignore", "inherit"] });

  for (let f = 0; f < FPS * DUR; f++) {
    const t = f / FPS;
    await page.evaluate(t => { __story(t); __clock.advance(t * 1000); __story(t); }, t);
    const buf = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    if (f % 150 === 0) console.log("frame", f);
  }
  ff.stdin.end();
  await new Promise(r => ff.on("close", r));
  await browser.close();
  console.log("selesai:", OUT);
})();
