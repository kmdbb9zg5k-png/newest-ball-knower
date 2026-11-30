import type { UserProfile } from './types';
import { SOLO_FRANCHISE_SAVE_KEYS } from './soloSaveKeys';

export const CAREER_STORAGE_OWNER_KEY = 'ballknower_cloud_owner_v1';
export const CAREER_STORAGE_REFRESHED = 'ballknower:career-storage-refreshed';
export const CAREER_OWNER_INVALIDATED = 'ballknower:career-owner-invalidated';
export const OWNER_CAREER_SAVE_KEY = 'ballknower_owner_career_v3';
export const AGENT_CAREER_SAVE_KEY = 'ballknower_player_agent_v4';
export const LEGACY_AGENT_CAREER_KEYS = ['ballknower_player_agent_v3', 'ballknower_player_agent_v2', 'ballknower_player_agent_v1'];
export const legendsSaveKey = (owner: string) => 'bk-legends-v1:' + owner;
const nativeCareerKeys = [...Object.values(SOLO_FRANCHISE_SAVE_KEYS), OWNER_CAREER_SAVE_KEY, AGENT_CAREER_SAVE_KEY];


let ownerInvalidated = false;

export function invalidateCareerStorageOwner() {
  if (ownerInvalidated) return;
  ownerInvalidated = true;
  window.dispatchEvent(new Event(CAREER_OWNER_INVALIDATED));
}

export function activeCareerStorageOwner(
  storage: Pick<Storage, 'getItem'>,
  user: Pick<UserProfile, 'id' | 'isAnonymous'> | null,
) {
  if (ownerInvalidated) return null;
  try {
    const cachedOwner = storage.getItem(CAREER_STORAGE_OWNER_KEY);
    if (cachedOwner) return cachedOwner === user?.id ? cachedOwner : null;
    // Only the original local guest lives in an unclaimed browser cache.
    if (!user || (user.id === 'user-default-1' && user.isAnonymous === true)) return user?.id ?? 'guest';
  } catch { /* Storage might be unavailable in this browser. */ }
  return null;
}

const soloRecencyKey = (owner: string) => `bk-solo-resume-v1:${owner}`;

export function readCareerRecency(storage: Pick<Storage, 'getItem'>, owner: string): Record<string, unknown> {
  try {
    const saved = JSON.parse(storage.getItem(soloRecencyKey(owner)) ?? '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch { return {}; }
}

export function recordCareerPlay(storage: Storage, mode: string, lastPlayedAt: number) {
  try {
    const raw = storage.getItem('ballknower_user_v1');
    const user = raw ? JSON.parse(raw) : { id: 'user-default-1', isAnonymous: true };
    const owner = activeCareerStorageOwner(storage, user);
    if (!owner || !Number.isSafeInteger(lastPlayedAt)) return;
    storage.setItem(soloRecencyKey(owner), JSON.stringify({ ...readCareerRecency(storage, owner), [mode]: lastPlayedAt }));
  } catch { /* The mode's original save remains usable without recency metadata. */ }
}

export function isCareerCheckpointStorageKey(key: string | null) {
  return key === null || key === CAREER_STORAGE_OWNER_KEY || key.startsWith('bk-solo-resume-v1:') ||
    key.startsWith('bk-legends-v1:') || LEGACY_AGENT_CAREER_KEYS.includes(key) ||
    nativeCareerKeys.some(saveKey => key === saveKey || key === `${saveKey}:season`);
}

export function hasCareerCheckpointData(storage: Storage, user: Pick<UserProfile, 'id' | 'isAnonymous'> | null) {
  try {
    const owner = activeCareerStorageOwner(storage, user);
    if (!owner) return false;
    if (storage.getItem(legendsSaveKey(owner))) return true;
    if (owner === 'guest') return false;
    return nativeCareerKeys.some(key => storage.getItem(key)) ||
      (!storage.getItem(CAREER_STORAGE_OWNER_KEY) && LEGACY_AGENT_CAREER_KEYS.some(key => storage.getItem(key)));
  } catch { return false; }
}
