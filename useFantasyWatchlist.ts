import { useEffect, useRef, useState } from 'react';
import { loadUserState, saveUserState } from './userStateCloud';
import { normalizeFantasyWatchlist, readWatchlist, watchlistKey, type WatchlistSnapshot } from './fantasyWatchlist';

// A rapid return to this account must wait for its previous write before restoring.
const writes = new Map<string, Promise<void>>();

export function useFantasyWatchlist(owner: string | undefined | null, cloudEnabled: boolean) {
  const [snapshot, setSnapshot] = useState(() => readWatchlist(owner));
  const current = useRef(snapshot);
  const restored = useRef(false);
  const mounted = useRef(false);
  function store(next: WatchlistSnapshot) {
    current.current = next;
    setSnapshot(next);
    if (owner !== null) try { localStorage.setItem(watchlistKey(owner), JSON.stringify(next)); } catch {}
  }
  function sync(next: WatchlistSnapshot) {
    if (!owner || !cloudEnabled || !restored.current || !next.edits.length) return;
    const write = (writes.get(owner) || Promise.resolve()).then(async () => {
      await saveUserState('fantasy_watchlist', next.ids, owner);
      if (mounted.current && current.current === next) store({ ids: next.ids, edits: [] });
    }).catch(() => { /* The device cache retains unsent edits for the next restore. */ });
    writes.set(owner, write);
    void write.then(() => { if (writes.get(owner) === write) writes.delete(owner); });
  }
  useEffect(() => {
    let active = true;
    mounted.current = true;
    if (owner && cloudEnabled) void (async () => {
      await writes.get(owner);
      if (!active) return;
      const cloud = await loadUserState<unknown>('fantasy_watchlist', owner);
      if (!active) return;
      const { ids, edits } = current.current;
      const merged = new Set(Array.isArray(cloud) ? normalizeFantasyWatchlist(cloud) : ids);
      for (const [id, wanted] of edits) { if (wanted) merged.add(id); else merged.delete(id); }
      restored.current = true;
      const next = { ids: [...merged], edits };
      store(next);
      sync(next);
    })().catch(() => { /* Keep local edits until a successful restore can merge them. */ });
    return () => { active = false; mounted.current = false; };
  }, [owner, cloudEnabled]);

  function toggleWatch(id: string) {
    if (owner === null) return;
    const { ids, edits } = current.current;
    const wanted = !ids.includes(id);
    const nextIds = wanted ? [...ids, id] : ids.filter(value => value !== id);
    const next = { ids: nextIds, edits: owner && cloudEnabled ? [...new Map(edits).set(id, wanted)] : [] };
    store(next);
    sync(next);
  }
  return { watchlist: snapshot.ids, toggleWatch };
}
