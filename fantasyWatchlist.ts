export function normalizeFantasyWatchlist(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))];
}

export const watchlistKey = (owner?: string) => 'bk-fantasy-watchlist-v2:' + (owner || 'guest');
const legacyKey = 'bk-fantasy-watchlist-v1';

// Called before the cloud provider changes its device-owner marker.
export function migrateLegacyWatchlist(previousOwner: string | null) {
  try {
    const raw = localStorage.getItem(legacyKey);
    if (raw === null) return;
    const destination = previousOwner ? watchlistKey(previousOwner) : 'bk-fantasy-watchlist-unassigned-v1';
    if (localStorage.getItem(destination) === null) localStorage.setItem(destination, raw);
    localStorage.removeItem(legacyKey);
  } catch { /* Storage can be unavailable in private browsing. */ }
}

export type WatchlistSnapshot = { ids: string[]; edits: [string, boolean][] };
export function readWatchlist(owner: string | undefined | null): WatchlistSnapshot {
  if (owner !== null) try {
    const scoped = localStorage.getItem(watchlistKey(owner));
    const legacy = scoped === null && owner && localStorage.getItem('ballknower_cloud_owner_v1') === owner
      ? localStorage.getItem(legacyKey) : null;
    const data = JSON.parse(scoped ?? legacy ?? 'null');
    const edits = Array.isArray(data?.edits) ? data.edits.filter((entry: unknown) =>
      Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'boolean') : [];
    return { ids: normalizeFantasyWatchlist(Array.isArray(data) ? data : data?.ids), edits };
  } catch { /* Use an empty list when the cache is unavailable. */ }
  return { ids: [], edits: [] };
}
