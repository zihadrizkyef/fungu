"""Membuat semua aset ikon Fungu dari ikon-kanvas/melompat.svg (penuh) dan melompat-kecil.svg (16-24 px).

Jalankan dari mana saja: python design/ikon/pasang.py  (butuh Pillow dan Edge/Chrome).
Jamur tanpa kotak di splash, title bar, dan About ditulis langsung di kodenya; lihat
docs/fungu/identitas-dan-isolasi.md.
"""
import base64
import io
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

from PIL import Image

SINI = Path(__file__).resolve().parent
REPO = SINI.parent.parent
PERAMBAN = next(
    p
    for p in (
        Path("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"),
        Path("C:/Program Files/Google/Chrome/Application/chrome.exe"),
    )
    if p.exists()
)


def render(svg, sisi=1024, tepi=0):
    """SVG menjadi RGBA 1024; tepi = ruang kosong di sekeliling kotak."""
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as t:
        t = Path(t)
        (t / "i.svg").write_text(svg, "utf-8")
        (t / "i.html").write_text(
            f'<body style="margin:0;overflow:hidden"><img src="i.svg" style="display:block;margin:{tepi}px" width="{sisi - 2 * tepi}" height="{sisi - 2 * tepi}">',
            "utf-8",
        )
        subprocess.run(
            [
                PERAMBAN,
                "--headless=new",
                "--hide-scrollbars",
                "--force-device-scale-factor=1",
                "--default-background-color=00000000",
                f"--user-data-dir={t / 'profil'}",
                f"--window-size={sisi},{sisi}",
                f"--screenshot={t / 'o.png'}",
                (t / "i.html").as_uri(),
            ],
            check=True,
            capture_output=True,
        )
        return Image.open(t / "o.png").convert("RGBA").copy()


penuh_svg = (SINI / "ikon-kanvas/melompat.svg").read_text("utf-8")
kecil_svg = (SINI / "ikon-kanvas/melompat-kecil.svg").read_text("utf-8")
# macOS memberi bayangannya sendiri: tanpa tepi bawah tebal, kotak mengikuti grid 852/1024
mac_svg = penuh_svg.replace('<rect width="1024" height="1024" rx="232" fill="#173a28"/>', "").replace(
    'height="982"', 'height="1024"'
)
assert mac_svg != penuh_svg

penuh, kecil, mac = render(penuh_svg), render(kecil_svg), render(mac_svg, tepi=86)


def ukuran(n):
    return (kecil if n <= 24 else penuh).resize((n, n), Image.LANCZOS) if n != 1024 else penuh


def simpan(img, *tujuan):
    for t in tujuan:
        img.save(REPO / t, optimize=True)


shutil.copyfile(SINI / "ikon-kanvas/melompat.svg", SINI / "fungu-ikon.svg")
(REPO / "packages/ui/src/assets/fungu-logo.svg").write_text(
    kecil_svg.replace("<svg ", '<svg width="18" height="18" ', 1), "utf-8", newline="\n"
)
for n in (16, 32, 48, 128, 256):
    simpan(ukuran(n), f"design/ikon/pratinjau-{n}.png")
for n in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
    simpan(ukuran(n), f"packages/desktop/build/icons/{n}x{n}.png", f"public/logo/icons/{n}x{n}.png")
simpan(
    penuh,
    "packages/desktop/build/icon.png",
    "packages/desktop/build/icon_windows.png",
    "packages/desktop/build/icon_installer.png",
    "public/icon_512@2x.png",
)

ICO = (16, 24, 32, 48, 64, 128, 256)
for t in (
    "packages/desktop/build/icon.ico",
    "packages/desktop/build/icon_installer.ico",
    "public/logo/icons/icon.ico",
    "packages/web/public/favicon.ico",
):
    ukuran(256).save(REPO / t, sizes=[(n, n) for n in ICO], append_images=[ukuran(n) for n in ICO[:-1]])
for t in (
    "packages/desktop/build/icon.icns",
    "packages/desktop/build/icon_installer.icns",
    "public/logo/icons/icon.icns",
):
    mac.save(REPO / t, append_images=[mac.resize((n, n), Image.LANCZOS) for n in (32, 64, 128, 256, 512)])

# favicon tertanam di halaman web
b = io.BytesIO()
ukuran(32).save(b, "PNG", optimize=True)
web = REPO / "packages/web/index.html"
isi = web.read_bytes().decode("utf-8")
baru, jumlah = re.subn(
    r"data:image/png;base64,[A-Za-z0-9+/=]+", "data:image/png;base64," + base64.b64encode(b.getvalue()).decode(), isi
)
assert jumlah == 1
web.write_bytes(baru.encode("utf-8"))
print("penuh", penuh.size, penuh.getbbox(), "mac", mac.getbbox())
