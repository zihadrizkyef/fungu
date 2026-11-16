/**
 * Keadaan yang ditampilkan di Pengaturan → Model untuk "Langganan Claude" (T-207).
 * Murni: tidak menjalankan proses. Pemanggil membawa hasil deteksi dari layanan `claude-cli-service`.
 */
import type {
  AksiLoginClaude,
  KondisiClaudeCli,
  StatusLoginClaude,
  TampilanBinaryClaude,
  TampilanClaudeCli,
  TampilanLoginClaude,
} from "./contract.js";

function tampilanLogin(login: StatusLoginClaude): TampilanLoginClaude {
  switch (login.status) {
    case "sudah-login":
      return { status: "sudah-login" };
    case "kedaluwarsa":
      return { status: "kedaluwarsa", kedaluwarsaPada: login.kedaluwarsaPada };
    case "belum-login":
      return { status: "belum-login" };
    case "tidak-diketahui":
      return { status: "tidak-diketahui" };
  }
}

/**
 * Ubah hasil deteksi menjadi baris dan tombol di Pengaturan.
 * `kondisi` null = pemeriksaan belum selesai. `loginBerjalan` = `claude auth login` sedang menunggu user.
 */
export function tampilkanStatusClaudeCli(
  kondisi: KondisiClaudeCli | null,
  loginBerjalan: boolean,
): TampilanClaudeCli {
  if (kondisi === null) {
    return { binary: { status: "belum-diperiksa" }, login: null, aksiLogin: "tidak" };
  }
  if (!kondisi.ada) {
    const binary: TampilanBinaryClaude =
      kondisi.alasan === "tidak-ditemukan"
        ? { status: "tidak-ditemukan" }
        : { status: "gagal-jalan" };
    return { binary, login: null, aksiLogin: "tidak" };
  }

  const login = tampilanLogin(kondisi.login);
  let aksiLogin: AksiLoginClaude = "tidak";
  if (loginBerjalan) aksiLogin = "proses";
  else if (login.status === "belum-login" || login.status === "kedaluwarsa") aksiLogin = "mulai";

  return {
    binary: { status: "ada", versi: kondisi.versi },
    login,
    aksiLogin,
  };
}
