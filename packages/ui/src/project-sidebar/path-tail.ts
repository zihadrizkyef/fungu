/**
 * Fungu (T-253, K-43): split a path into [head, tail] so it can be cut in the middle.
 * The head keeps its trailing separator and may be truncated with an ellipsis;
 * the tail (last folder name) always stays readable.
 */
export function splitPathTail(path: string): [head: string, tail: string] {
  const trimmed = path.length > 1 ? path.replace(/[\\/]+$/, "") : path;
  const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (cut < 0 || cut === trimmed.length - 1) return ["", trimmed];
  return [trimmed.slice(0, cut + 1), trimmed.slice(cut + 1)];
}
