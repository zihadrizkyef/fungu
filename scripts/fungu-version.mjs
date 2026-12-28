// Fungu: level semver rilis ditentukan dari pesan commit sejak rilis terakhir.
// Aturan: docs/fungu/pembaruan-otomatis.md §Versi.
const BREAKING_PATTERN = /^[^\n:]+!:|^BREAKING CHANGE:/m;
const FIX_PATTERN = /^(?:fix|Fungu fix)(?:\([^)]*\))?:/i;
const NEUTRAL_PATTERN = /^(?:(?:chore|docs|test|style|ci|build)(?:\([^)]*\))?:|Merge )/i;

export function nextFunguVersion(current, messages) {
  const [major, minor, patch] = current.split(".").map(Number);
  const commits = messages.map((message) => message.trim()).filter(Boolean);
  if (commits.some((message) => BREAKING_PATTERN.test(message))) return `${major + 1}.0.0`;
  const hasFeature = commits.some(
    (message) => !FIX_PATTERN.test(message) && !NEUTRAL_PATTERN.test(message),
  );
  return hasFeature ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}
