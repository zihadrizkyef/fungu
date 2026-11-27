/**
 * 构建期开关：为真时安装包使用 Preview 身份，而后端环境仍由 `ZCODE_ENV` 单独决定。
 * 典型用法是 `ZCODE_ENV=production ZCODE_PREVIEW_IDENTITY=1`，得到一个连接生产后端、
 * 可与正式版并排安装的 `ZCode Preview`。
 */
export const ZCODE_PREVIEW_IDENTITY_ENV = "ZCODE_PREVIEW_IDENTITY";

/**
 * Fungu: build-time switch for the Fungu identity, so the fork installs next to the user's
 * real ZCode instead of upgrading it. Same strict 1/0 grammar as the Preview switch.
 * See docs/fungu/identitas-dan-isolasi.md.
 */
export const FUNGU_PRODUCT_IDENTITY_ENV = "FUNGU_PRODUCT_IDENTITY";

const PRODUCTION_IDENTITY = Object.freeze({
  flavor: "production",
  appId: "dev.zcode.app",
  productName: "ZCode",
  linuxExecutableName: "zcode",
  linuxPackageName: "zcode",
  cuaHelperInstallVariant: null,
});

const PREVIEW_IDENTITY = Object.freeze({
  flavor: "preview",
  appId: "dev.zcode.app.preview",
  productName: "ZCode Preview",
  linuxExecutableName: "zcode-preview",
  linuxPackageName: "zcode-preview",
  cuaHelperInstallVariant: "preview",
});

// Fungu: own app id/name. ZCode keeps `dev.zcode.app`, so Windows never treats a Fungu
// install as a ZCode upgrade (and vice versa).
const FUNGU_IDENTITY = Object.freeze({
  flavor: "fungu",
  appId: "dev.fungu.app",
  productName: "Fungu",
  linuxExecutableName: "fungu",
  linuxPackageName: "fungu",
  cuaHelperInstallVariant: "fungu",
});

/** Fungu: AUMID of the unpackaged dev build, so its taskbar entry never merges with installed Fungu. */
export const FUNGU_DEV_APP_USER_MODEL_ID = "dev.fungu.app.dev";

export const desktopProductIdentities = Object.freeze({
  production: PRODUCTION_IDENTITY,
  preview: PREVIEW_IDENTITY,
  fungu: FUNGU_IDENTITY,
});

function normalizeDesktopZCodeEnv(env) {
  return env.ZCODE_ENV?.trim().toLowerCase() === "production" ? "production" : "test";
}

/**
 * 开关只有一种开启拼写 `1`（`0` / 空 = 关闭），与 CI workflow 规则和 release 门的
 * `$ZCODE_PREVIEW_IDENTITY == "1"` 精确比较保持同一套语义。其它拼写在构建期直接失败，
 * 避免 `true` 之类在 YAML 路由层漏匹配、却在脚本层被当成开启，把 Preview 包打进生产验收目录。
 */
function isBinaryIdentitySwitchRequested(env, envName) {
  const value = env[envName]?.trim() ?? "";
  if (value === "1") {
    return true;
  }
  if (value === "" || value === "0") {
    return false;
  }
  throw new Error(`invalid ${envName}=${env[envName]}; expected 1 or 0`);
}

export function isPreviewIdentityRequested(env = process.env) {
  return isBinaryIdentitySwitchRequested(env, ZCODE_PREVIEW_IDENTITY_ENV);
}

/** Fungu: `FUNGU_PRODUCT_IDENTITY=1` switches the whole build to the Fungu identity. */
export function isFunguIdentityRequested(env = process.env) {
  return isBinaryIdentitySwitchRequested(env, FUNGU_PRODUCT_IDENTITY_ENV);
}

/**
 * 产品身份（flavor）与后端环境（`ZCODE_ENV`）是两个轴：
 * - `ZCODE_ENV=test` 一律是 Preview，测试后端不能顶着正式 `ZCode` 身份覆盖用户的正式安装；
 * - `ZCODE_ENV=production` 默认是正式身份，显式 `ZCODE_PREVIEW_IDENTITY=1` 时改用 Preview 身份。
 * 未知 `ZCODE_ENV` 继续按 test 处理，和共享层 normalizeZCodeEnv 的 fail-safe 默认值一致。
 */
export function resolveDesktopProductFlavor(env = process.env) {
  // Fungu wins over Preview: a Fungu build must never fall back to a ZCode name.
  if (isFunguIdentityRequested(env)) {
    return "fungu";
  }
  if (isPreviewIdentityRequested(env)) {
    return "preview";
  }
  return normalizeDesktopZCodeEnv(env) === "production" ? "production" : "preview";
}

export function resolveDesktopProductIdentity(env = process.env) {
  return desktopProductIdentities[resolveDesktopProductFlavor(env)];
}

/**
 * 产物文件名后缀标记的是后端环境而不是身份：`_TEST` 只出现在测试后端的安装包上。
 * 生产后端的 Preview 包靠 productName（`ZCode Preview-<version>-...`）与正式包区分。
 */
export function resolveDesktopArtifactSuffix(env = process.env) {
  return normalizeDesktopZCodeEnv(env) === "test" ? "_TEST" : "";
}

/**
 * 返回 Windows Shell 使用的 AppUserModelId。
 *
 * 打包态必须复用 electron-builder 的 appId，否则快捷方式里的 AUMID、开始菜单索引
 * 和运行中的 Electron 进程会被 Windows 视为三个不同的应用。开发态继续保留旧身份，
 * 避免本地调试快捷方式和正式/Preview 安装包互相污染。
 */
export function resolveWindowsAppUserModelIdForFlavor(flavor, runtime = { isPackaged: true }) {
  if (runtime.isPackaged === false) {
    return FUNGU_DEV_APP_USER_MODEL_ID;
  }
  const key = flavor === "preview" || flavor === "fungu" ? flavor : "production";
  return desktopProductIdentities[key].appId;
}

export function resolveWindowsAppUserModelId(env = process.env, runtime = { isPackaged: true }) {
  return resolveWindowsAppUserModelIdForFlavor(resolveDesktopProductFlavor(env), runtime);
}
