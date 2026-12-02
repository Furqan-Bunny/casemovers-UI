// Client-side cache key for /api/stakeholder/widgets/data. No imports (Node-testable).

// FNV-1a 32-bit, base36. Not cryptographic — only detects configuration changes.
export function hashString(input: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

// Sorted widget ids + clientId + a config version. When the dashboard-config response carries
// no version/updatedAt (it currently does not), a content hash of the widget definitions is
// used so an admin edit busts the 5-minute cache on the next load. `userScope` (the signed-in
// user) keeps one user's results from being served to the next user of the same browser tab
// after a sign-out that did not reload the page.
export function buildWidgetDataCacheKey(
  widgets: ReadonlyArray<{ id: string }>,
  clientId?: string | null,
  configVersion?: string | number | null,
  userScope?: string | null,
): string {
  const sorted = [...widgets].sort((a, b) => a.id.localeCompare(b.id));
  const ids = sorted.map(w => w.id).join(',');
  const version = configVersion != null && configVersion !== ''
    ? String(configVersion)
    : hashString(JSON.stringify(sorted));
  const key = `${ids}@${clientId || ''}#${version}`;
  return userScope ? `${key}~${hashString(userScope)}` : key;
}
