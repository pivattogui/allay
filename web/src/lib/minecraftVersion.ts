// "1.21.11" -> [1, 21, 11]; "26.4-rc-2" -> [26, 4]. Mirrors the backend's
// downgrade check: pre-release suffixes are ignored.
function versionSegments(version: string): number[] {
  const numericPrefix = version.split(/[^0-9.]/, 1)[0]
  return numericPrefix
    .split('.')
    .filter((segment) => segment !== '')
    .map(Number)
}

export function isDowngrade(fromVersion: string, toVersion: string): boolean {
  const from = versionSegments(fromVersion)
  const to = versionSegments(toVersion)
  for (let i = 0; i < Math.max(from.length, to.length); i++) {
    const toSegment = to[i] ?? -1
    const fromSegment = from[i] ?? -1
    if (toSegment !== fromSegment) return toSegment < fromSegment
  }
  return false
}

export function isVersionAtLeast(version: string, minimum: string): boolean {
  return !isDowngrade(minimum, version)
}
