// Fungu: jalur cepat pembersihan sourceMappingURL. Komentar di dalam app.asar ditimpa spasi
// sepanjang byte yang sama, sehingga ukuran dan offset tetap dan asar tidak perlu di-extract/pack
// (di rilis Windows: extract 52 dtk + pack 81 dtk).
import { createHash } from "node:crypto";
import { open, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, resolve } from "node:path";

const { getRawHeader } = createRequire(import.meta.url)("@electron/asar");

export const SOURCEMAP_REFERENCE_EXTENSIONS = new Set([".js", ".cjs", ".mjs", ".css"]);
// 只清理位于行首的 sourceMappingURL 注释。压缩后的 bundle 可能在模板字符串里内嵌
// 这段文本（例如内嵌 TypeScript 编译器的 emitter 源码），行中匹配会把该行剩余内容整段
// 吞掉，直接产出语法损坏的产物；真实的 sourcemap 注释总是由构建工具单独成行输出。
export const SOURCE_MAPPING_URL_LINE_RE =
  /(?:^|\r?\n)[ \t]*\/\/[#@][ \t]*sourceMappingURL=[^\r\n]*/g;
export const SOURCE_MAPPING_URL_BLOCK_RE =
  /(?:^|\r?\n)[ \t]*\/\*[#@][ \t]*sourceMappingURL=[\s\S]*?\*\/[ \t]*/g;

// asar 前 16 byte: pickle ukuran header (8) + panjang payload (4) + panjang string JSON (4).
const HEADER_STRING_OFFSET = 16;
const PACKED_NATIVE_RE = /\.(?:node|dll|dylib|exe)$/i;

/**
 * Menimpa komentar dengan spasi pada level byte. latin1 memetakan 1 byte = 1 karakter dan semua
 * karakter yang dicocokkan regex adalah ASCII, jadi UTF-8 maupun byte tidak valid tetap utuh.
 */
export function blankSourceMappingUrlComments(content) {
  let references = 0;
  if (!content.includes("sourceMappingURL=")) {
    return { content, references };
  }
  const blank = (match) => {
    references += 1;
    return match.replace(/[^\r\n]/g, " ");
  };
  const text = content
    .toString("latin1")
    .replace(SOURCE_MAPPING_URL_LINE_RE, blank)
    .replace(SOURCE_MAPPING_URL_BLOCK_RE, blank);
  return { content: references > 0 ? Buffer.from(text, "latin1") : content, references };
}

function listFileEntries(directory, parentPath = "") {
  return Object.entries(directory.files).flatMap(([name, entry]) => {
    const path = parentPath ? `${parentPath}/${name}` : name;
    if (entry.files) return listFileEntries(entry, path);
    return entry.link === undefined ? [{ path, entry }] : [];
  });
}

/** Alasan jalur cepat tidak boleh dipakai, atau null. */
export function findInPlacePatchBlocker(appAsarPath, targetPlatformKey) {
  const nodePtyPrebuildPrefix = `node_modules/node-pty/prebuilds/${targetPlatformKey}/`;
  for (const { path, entry } of listFileEntries(getRawHeader(appAsarPath).header)) {
    if (path.endsWith(".map")) return `ada berkas .map di app.asar: ${path}`;
    // jalur lama (repack) yang mengeluarkan native dari asar; jalur cepat tidak bisa.
    if (!entry.unpacked) {
      if (PACKED_NATIVE_RE.test(path)) return `ada native di dalam app.asar: ${path}`;
      if (path.startsWith(nodePtyPrebuildPrefix)) {
        return `ada prebuild node-pty di dalam app.asar: ${path}`;
      }
    }
  }
  return null;
}

async function readCleanableFiles(appAsarPath, visit) {
  const { header, headerString, headerSize } = getRawHeader(appAsarPath);
  const entries = listFileEntries(header);
  const handle = await open(appAsarPath, "r");
  try {
    for (const { path, entry } of entries) {
      if (!SOURCEMAP_REFERENCE_EXTENSIONS.has(extname(path))) continue;
      let content;
      let position = null;
      if (entry.unpacked) {
        content = await readFile(resolve(`${appAsarPath}.unpacked`, path));
      } else {
        position = 8 + headerSize + Number(entry.offset);
        content = Buffer.alloc(entry.size);
        const { bytesRead } = await handle.read(content, 0, entry.size, position);
        if (bytesRead !== entry.size) throw new Error(`app.asar terpotong pada: ${path}`);
      }
      visit({ path, entry, content, position });
    }
  } finally {
    await handle.close();
  }
  return { header, headerString, entries };
}

const sha256 = (content) => createHash("sha256").update(content).digest("hex");

function updateIntegrity(path, entry, content) {
  const integrity = entry.integrity;
  if (!integrity) return;
  const { algorithm, blockSize, blocks } = integrity;
  if (algorithm !== "SHA256" || blocks.length < Math.ceil(content.length / blockSize)) {
    throw new Error(`Integrity asar tidak dikenali pada: ${path}`);
  }
  // Jumlah blok dipertahankan (ukuran berkas tidak berubah), jadi panjang header tetap.
  integrity.hash = sha256(content);
  integrity.blocks = blocks.map((_, index) =>
    sha256(content.subarray(index * blockSize, (index + 1) * blockSize)),
  );
}

export async function patchAsarSourcemapReferencesInPlace(appAsarPath) {
  // Beberapa entry header bisa berbagi offset yang sama (dedup); semua dibaca sebelum ada
  // yang ditulis, lalu integrity setiap entry pada offset itu ikut diperbarui.
  const patches = new Map();
  let referencesRemoved = 0;
  let filesChanged = 0;
  const { header, headerString, entries } = await readCleanableFiles(
    appAsarPath,
    ({ path, content, position }) => {
      const result = blankSourceMappingUrlComments(content);
      if (result.references === 0) return;
      referencesRemoved += result.references;
      filesChanged += 1;
      patches.set(position ?? path, { path, position, content: result.content });
    },
  );
  if (patches.size === 0) return { referencesRemoved, filesChanged };

  const { headerSize } = getRawHeader(appAsarPath);
  for (const { path, entry } of entries) {
    const patch = patches.get(entry.unpacked ? path : 8 + headerSize + Number(entry.offset));
    // Berkas kosong berbagi offset dengan berkas sesudahnya; isinya berbeda, jadi jangan disentuh.
    if (patch && entry.size === patch.content.length) updateIntegrity(path, entry, patch.content);
  }
  const originalHeader = Buffer.from(headerString, "utf8");
  const patchedHeader = Buffer.from(JSON.stringify(header), "utf8");
  if (patchedHeader.length !== originalHeader.length) {
    throw new Error(
      `Ukuran header asar berubah (${originalHeader.length} -> ${patchedHeader.length}); tidak bisa ditambal di tempat`,
    );
  }

  const handle = await open(appAsarPath, "r+");
  try {
    const onDiskHeader = Buffer.alloc(originalHeader.length);
    await handle.read(onDiskHeader, 0, onDiskHeader.length, HEADER_STRING_OFFSET);
    if (!onDiskHeader.equals(originalHeader)) {
      throw new Error(`Layout header asar tidak seperti yang diasumsikan: ${appAsarPath}`);
    }
    for (const { path, position, content } of patches.values()) {
      if (position === null) {
        await writeFile(resolve(`${appAsarPath}.unpacked`, path), content);
      } else {
        await handle.write(content, 0, content.length, position);
      }
    }
    await handle.write(patchedHeader, 0, patchedHeader.length, HEADER_STRING_OFFSET);
  } finally {
    await handle.close();
  }
  return { referencesRemoved, filesChanged };
}

export async function assertAsarFreeOfSourcemaps(appAsarPath) {
  const leftovers = [];
  const { entries } = await readCleanableFiles(appAsarPath, ({ path, content }) => {
    if (blankSourceMappingUrlComments(content).references > 0) leftovers.push(path);
  });
  leftovers.push(...entries.map(({ path }) => path).filter((path) => path.endsWith(".map")));
  if (leftovers.length > 0) {
    throw new Error(
      `app.asar masih memuat sourcemap setelah ditambal (${leftovers.length}): ${leftovers.slice(0, 10).join(", ")}`,
    );
  }
}
