/**
 * Fungu: how update files are resolved from an electron-updater manifest URL.
 *
 * The ZCode service manifest points at CDN URLs and has always been resolved from the origin.
 * A static GitHub Release `latest.yml` instead lists the installer by file name, so the base must
 * be the manifest's own directory. Kept free of Electron imports so it stays unit-testable.
 */
export function resolveManifestFileBaseUrl(
  manifestUrl: URL,
  relativeToManifestDirectory: boolean,
): URL {
  return relativeToManifestDirectory ? new URL(".", manifestUrl) : new URL("/", manifestUrl);
}
