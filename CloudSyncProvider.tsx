import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Cloud, CloudOff, Loader2 } from 'lucide-react';
import { gzipSync, gunzipSync, strFromU8, strToU8 } from 'fflate';
import { ensureOnlineSession, isCloudConfigured, supabase } from './supabase';
import { claimPendingGuestAccountMerge, hasPendingGuestAccountMerge } from './accountIdentity';
import { cloudStateFingerprint, registerCloudStateCommitted, registerFullCloudStateFlush } from './cloudSyncCoordinator';
import { AGENT_PENDING_RECRUIT_ACTION_KEY, AGENT_PENDING_SIGNING_KEY, loadUserStates, saveUserStates, UserStateRow } from './userStateCloud';
import { migrateLegacyWatchlist } from './fantasyWatchlist';
import { AccountDeletionRecoveryNotice } from './AccountDeletionRecoveryNotice';
import { SOLO_FRANCHISE_SAVE_KEYS } from './soloSaveKeys';
import { CAREER_STORAGE_OWNER_KEY, CAREER_STORAGE_REFRESHED, invalidateCareerStorageOwner } from './careerStorageIdentity';

type CloudSyncStatus = 'connecting' | 'online' | 'error' | 'unconfigured';
type CloudEnvelope = { raw?: string | null; gzip?: string };
type StorageEntry = {
  localKey: string;
  cloudKey: string;
  privateImages?: boolean;
  directJson?: boolean;
  compress?: boolean;
};

const META_KEY = 'ballknower_cloud_meta_v1';
const DIRTY_KEY = 'ballknower_cloud_dirty_v1';
const OWNER_KEY = CAREER_STORAGE_OWNER_KEY;
const AGENT_LOCAL_KEY = 'ballknower_player_agent_v4';
export const OWNER_CLOUD_SYNC_EVENT = 'ballknower:owner-cloud-saved';
export const OWNER_CLOUD_CONFLICT_EVENT = 'ballknower:owner-cloud-conflict';
const MAX_CLOUD_RAW_LENGTH = 220_000;
const MAX_CAREER_SAVE_BYTES = 5 * 1024 * 1024;
const CLOUD_STORAGE: StorageEntry[] = [
  { localKey: 'ball-knower-favorite-team', cloudKey: 'favorite_team' },
  { localKey: 'ball-knower-team-setup-v2', cloudKey: 'favorite_team_setup' },
  { localKey: 'ballknower_solo_career_v1', cloudKey: 'solo_career' },
  { localKey: 'ballknower_solo_run_v1', cloudKey: 'solo_cap_run' },
  { localKey: SOLO_FRANCHISE_SAVE_KEYS.cap, cloudKey: 'solo_cap_run_v2', compress: true },
  { localKey: SOLO_FRANCHISE_SAVE_KEYS.fantasy, cloudKey: 'solo_fantasy', compress: true },
  { localKey: `${SOLO_FRANCHISE_SAVE_KEYS.fantasy}:season`, cloudKey: 'solo_fantasy_season', compress: true },
  { localKey: 'ballknower_solo_real_team_v1', cloudKey: 'solo_real_team' },
  { localKey: 'ballknower_solo_real_team_v1:season', cloudKey: 'solo_real_team_season' },
  { localKey: SOLO_FRANCHISE_SAVE_KEYS.real, cloudKey: 'solo_franchise_v2', compress: true },
  { localKey: `${SOLO_FRANCHISE_SAVE_KEYS.real}:season`, cloudKey: 'solo_franchise_season_v2', compress: true },
  { localKey: 'ballknower_solo_my_player_v1', cloudKey: 'solo_my_player', privateImages: true },
  { localKey: 'ballknower_solo_my_player_v1:season', cloudKey: 'solo_my_player_season' },
  { localKey: 'ballknower_solo_my_player_v2', cloudKey: 'solo_my_player_v2', privateImages: true },
  { localKey: 'ballknower_solo_my_player_v2:season', cloudKey: 'solo_my_player_season_v2', compress: true },
  { localKey: AGENT_LOCAL_KEY, cloudKey: 'player_agent_career' },
  { localKey: 'ballknower_owner_career_v3', cloudKey: 'owner_business_career_v1', directJson: true },
];

const CloudSyncContext = createContext<CloudSyncStatus>(isCloudConfigured ? 'connecting' : 'unconfigured');

function metaKey(userId: string) {
  return `${META_KEY}:${userId}`;
}

function readMeta(userId: string): Record<string, number> {
  try {
    const value = JSON.parse(localStorage.getItem(metaKey(userId)) || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function writeMeta(userId: string, meta: Record<string, number>) {
  try { localStorage.setItem(metaKey(userId), JSON.stringify(meta)); } catch {}
}

function readDirty(userId: string): string[] {
  try {
    const value = JSON.parse(localStorage.getItem(`${DIRTY_KEY}:${userId}`) || '[]');
    return Array.isArray(value) ? value.filter(key => CLOUD_STORAGE.some(entry => entry.localKey === key)) : [];
  } catch { return []; }
}

function writeDirty(userId: string, dirty: Iterable<string>) {
  try { localStorage.setItem(`${DIRTY_KEY}:${userId}`, JSON.stringify([...dirty])); } catch {}
}

function directJsonRevision(entry: StorageEntry, value: string | unknown): number {
  if (!entry.directJson || value === null || value === undefined) return 0;
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return Math.max(0, Number((parsed as { cloudRevision?: unknown })?.cloudRevision) || 0);
  } catch {
    return 0;
  }
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(item => stableJson(item)).join(',')}]`;
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function directJsonPayload(value: string | unknown): string {
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return stableJson(parsed);
    const { cloudRevision: _cloudRevision, ...payload } = parsed as Record<string, unknown>;
    return stableJson(payload);
  } catch {
    return '';
  }
}

function isCloudUploadBlocked(entry: StorageEntry): boolean {
  return entry.localKey === AGENT_LOCAL_KEY && localStorage.getItem(AGENT_PENDING_SIGNING_KEY) !== null;
}

function compressCareerSave(raw: string): CloudEnvelope | undefined {
  try {
    const bytes = strToU8(raw);
    if (bytes.length > MAX_CAREER_SAVE_BYTES) return undefined;
    const gzip = btoa(strFromU8(gzipSync(bytes, { level: 5 }), true));
    if (gzip.length + 11 <= MAX_CLOUD_RAW_LENGTH) return { gzip };
  } catch {
    // Keep the device save if the compressed backup cannot be created.
  }
}

function readCompressedCareerSave(gzip: string): string {
  if (gzip.length > MAX_CLOUD_RAW_LENGTH) throw new Error('Career backup is too large');
  const bytes = strToU8(atob(gzip), true);
  if (bytes.length < 18) throw new Error('Invalid career backup');
  // The gzip footer declares the uncompressed size. Bound the allocation first.
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(bytes.length - 4, true);
  if (size === 0 || size > MAX_CAREER_SAVE_BYTES) throw new Error('Invalid career backup size');
  const raw = strFromU8(gunzipSync(bytes, { out: new Uint8Array(size) }));
  JSON.parse(raw);
  return raw;
}

function cloudValue(entry: StorageEntry, raw: string | null): unknown {
  if (entry.directJson) {
    if (raw === null) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  if (raw === null) return { raw: null };
  let safeRaw = raw;

  // A selfie and generated portrait stay on the device. Career attributes and
  // progress sync, but sensitive image data is never copied into a JSON table.
  if (entry.privateImages) {
    try {
      const profile = JSON.parse(raw);
      safeRaw = JSON.stringify({ ...profile, faceImage: '', renderImage: '', athletePortrait: '' });
    } catch {
      return undefined;
    }
  }

  const envelope = { raw: safeRaw };
  const serialized = JSON.stringify(envelope);
  if ((entry.compress ? strToU8(serialized).length : serialized.length) > MAX_CLOUD_RAW_LENGTH) {
    const compressed = entry.compress ? compressCareerSave(safeRaw) : undefined;
    if (compressed) return compressed;
    console.warn(`Cloud save skipped for ${entry.localKey}: state is too large.`);
    return undefined;
  }
  return envelope;
}

// Compare cloud payloads, not JSON key order or private device-only images.
// Postgres JSONB and the image scrubber can serialize an unchanged save differently.
function sameCloudState(entry: StorageEntry, before: string | null, after: string | null): boolean {
  if (before === after) return true;
  if (before === null || after === null) return false;
  try {
    const payload = (raw: string) => {
      if (entry.compress) return JSON.parse(raw);
      const value = cloudValue(entry, raw);
      return entry.directJson ? value : JSON.parse((value as CloudEnvelope).raw!);
    };
    return stableJson(payload(before)) === stableJson(payload(after));
  } catch {
    return false;
  }
}

function applyRemote(entry: StorageEntry, value: unknown, preview = false): boolean {
  try {
    const before = localStorage.getItem(entry.localKey);
    let restored = before;
    if (entry.directJson) {
      restored = value === null || value === undefined ? null : JSON.stringify(value);
    } else {
      const envelope = value as CloudEnvelope;
      if (envelope?.raw === null) restored = null;
      else if (entry.compress && typeof envelope?.gzip === 'string') restored = readCompressedCareerSave(envelope.gzip);
      else if (typeof envelope?.raw === 'string') {
        restored = envelope.raw;
        if (entry.privateImages && before) {
          try {
            const localProfile = JSON.parse(before);
            const remoteProfile = JSON.parse(envelope.raw);
            restored = JSON.stringify({
              ...remoteProfile,
              faceImage: (entry.localKey !== 'ballknower_solo_my_player_v2' || localProfile?.combineId && localProfile.combineId === remoteProfile?.combineId) && typeof localProfile?.faceImage === 'string' ? localProfile.faceImage : '',
              athletePortrait: '', // Regenerate when career data actually changes.
              renderImage: (entry.localKey !== 'ballknower_solo_my_player_v2' || localProfile?.combineId && localProfile.combineId === remoteProfile?.combineId) && typeof localProfile?.renderImage === 'string' ? localProfile.renderImage : '',
            });
          } catch {
            restored = envelope.raw;
          }
        }
      }
    }
    if (sameCloudState(entry, before, restored)) return false;
    if (!preview) {
      if (restored === null) localStorage.removeItem(entry.localKey);
      else localStorage.setItem(entry.localKey, restored);
    }
    return true;
  } catch (error) {
    console.warn(`Could not restore ${entry.localKey} from cloud`, error);
    return false;
  }
}

function clearSyncedLocalState() {
  const previousOwner = localStorage.getItem(OWNER_KEY);
  if (previousOwner) {
    localStorage.removeItem(metaKey(previousOwner));
    localStorage.removeItem(`${DIRTY_KEY}:${previousOwner}`);
  }
  for (const entry of CLOUD_STORAGE) localStorage.removeItem(entry.localKey);
  localStorage.removeItem(AGENT_PENDING_RECRUIT_ACTION_KEY);
  localStorage.removeItem(AGENT_PENDING_SIGNING_KEY);
  migrateLegacyWatchlist(previousOwner);
}

export function useCloudSyncStatus() {
  return useContext(CloudSyncContext);
}

export const CloudSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<CloudSyncStatus>(isCloudConfigured ? 'connecting' : 'unconfigured');
  const [ready, setReady] = useState(!isCloudConfigured);
  const [syncRevision, setSyncRevision] = useState(0);
  const [updatesAvailable, setUpdatesAvailable] = useState(false);
  const [loadingUpdates, setLoadingUpdates] = useState(false);
  const loadUpdates = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!isCloudConfigured) return;
    let stopped = false;
    let localTimer = 0;
    let remoteTimer = 0;
    let retryTimer = 0;
    let shellTimer = 0;
    let activeUserId = '';
    let bootstrapUserId = '';
    let latestAuthUser: User | null | undefined;
    let meta: Record<string, number> = {};
    const startupOwner = localStorage.getItem(OWNER_KEY);
    const lastValues = new Map<string, string | null>(CLOUD_STORAGE.map(entry => [entry.localKey, localStorage.getItem(entry.localKey)]));
    const dirtyKeys = new Set<string>();
    let writeChain: Promise<void> = Promise.resolve();
    let uploadRunning = false;
    let identitySwitchRunning = false;
    let identityInvalidated = false;
    let ownerEstablished = false;
    let initialRestoreComplete = false;
    let shellMounted = false;
    let identityEpoch = 0;
    let authSubscription: { unsubscribe: () => void } | null = null;

    const ownsLocalState = (userId = activeUserId, epoch = identityEpoch) =>
      !stopped && !identitySwitchRunning && !identityInvalidated && ownerEstablished && Boolean(userId) &&
      userId === activeUserId && epoch === identityEpoch && localStorage.getItem(OWNER_KEY) === userId;

    const flushDirty = (): Promise<void> => {
      if (!initialRestoreComplete || !ownsLocalState()) return Promise.resolve();
      if (uploadRunning) return writeChain;
      if (dirtyKeys.size === 0) return Promise.resolve();
      const entries = CLOUD_STORAGE.filter(entry => dirtyKeys.has(entry.localKey) && !isCloudUploadBlocked(entry));
      if (entries.length === 0) return writeChain;
      uploadRunning = true;
      const writeUserId = activeUserId;
      const writeEpoch = identityEpoch;
      const snapshots = new Map(entries.map(entry => [entry.localKey, localStorage.getItem(entry.localKey)]));
      const rows = entries.flatMap(entry => {
        const value = cloudValue(entry, snapshots.get(entry.localKey) ?? null);
        return value !== undefined ? [{ stateKey: entry.cloudKey, value }] : [];
      });

      writeChain = (async () => {
        if (rows.length !== entries.length) throw new Error('Cloud save could not serialize every changed state.');
        const saved = await saveUserStates(rows, writeUserId);
        if (!ownsLocalState(writeUserId, writeEpoch)) return;
        const savedByKey = new Map(saved.map(row => [row.state_key, row]));
        if (entries.some(entry => !savedByKey.has(entry.cloudKey))) throw new Error('Cloud save was not confirmed. Your local progress is retained.');
        const submittedByKey = new Map(rows.map(row => [row.stateKey, row.value]));
        for (const entry of entries) {
          const savedRow = savedByKey.get(entry.cloudKey);
          if (!savedRow) continue;
          const snapshot = snapshots.get(entry.localKey) ?? null;
          const current = localStorage.getItem(entry.localKey);
          if (entry.directJson) {
            const submitted = submittedByKey.get(entry.cloudKey);
            const submittedRevision = directJsonRevision(entry, submitted);
            const savedRevision = directJsonRevision(entry, savedRow.value);
            const accepted =
              savedRevision === submittedRevision + 1 &&
              directJsonPayload(savedRow.value) === directJsonPayload(submitted);
            if (current !== snapshot && current) {
              if (!accepted) {
                // Preserve evidence of the local action, but never make a stale
                // payload eligible to overwrite the newer server snapshot.
                localStorage.setItem(`${entry.localKey}:conflict-backup`, current);
                applyRemote(entry, savedRow.value);
                lastValues.set(entry.localKey, localStorage.getItem(entry.localKey));
                dirtyKeys.delete(entry.localKey);
                meta[entry.localKey] = Date.parse(savedRow.updated_at) || meta[entry.localKey] || 0;
                if (entry.localKey === 'ballknower_owner_career_v3') {
                  window.dispatchEvent(new CustomEvent(OWNER_CLOUD_SYNC_EVENT, { detail: savedRow.value }));
                  window.dispatchEvent(new CustomEvent(OWNER_CLOUD_CONFLICT_EVENT));
                }
                continue;
              }
              // The submitted snapshot was accepted, so the newer local action
              // can safely inherit that exact server revision and retry.
              const rebased = {
                ...JSON.parse(current) as Record<string, unknown>,
                cloudRevision: savedRevision,
              };
              localStorage.setItem(entry.localKey, JSON.stringify(rebased));
              lastValues.set(entry.localKey, localStorage.getItem(entry.localKey));
              meta[entry.localKey] = Date.parse(savedRow.updated_at) || meta[entry.localKey] || 0;
              if (entry.localKey === 'ballknower_owner_career_v3') {
                window.dispatchEvent(new CustomEvent(OWNER_CLOUD_SYNC_EVENT, { detail: rebased }));
              }
              continue;
            }
            if (!accepted && current !== null) localStorage.setItem(`${entry.localKey}:conflict-backup`, current);
            applyRemote(entry, savedRow.value);
            // Owner already subscribes to authoritative save/conflict events.
            // Updating that mode must never remount unrelated games or navigation.
            if (entry.localKey === 'ballknower_owner_career_v3') {
              window.dispatchEvent(new CustomEvent(OWNER_CLOUD_SYNC_EVENT, { detail: savedRow.value }));
              if (!accepted) window.dispatchEvent(new CustomEvent(OWNER_CLOUD_CONFLICT_EVENT));
            }
            lastValues.set(entry.localKey, localStorage.getItem(entry.localKey));
          } else if (current !== snapshot) {
            continue;
          }
          dirtyKeys.delete(entry.localKey);
          meta[entry.localKey] = Date.parse(savedRow.updated_at) || meta[entry.localKey] || 0;
        }
        writeMeta(writeUserId, meta);
        writeDirty(writeUserId, dirtyKeys);
        if (!stopped && dirtyKeys.size === 0) setStatus('online');
      })()
        .catch(error => {
          console.warn('Ball Knower cloud save failed', error);
          if (ownsLocalState(writeUserId, writeEpoch)) setStatus('error');
          throw error;
        })
        .finally(() => {
          uploadRunning = false;
          if (ownsLocalState(writeUserId, writeEpoch) && dirtyKeys.size > 0) {
            window.clearTimeout(retryTimer);
            retryTimer = window.setTimeout(() => { void flushDirty().catch(() => undefined); }, 5_000);
          }
        });
      return writeChain;
    };

    const queueUpload = (changed: StorageEntry[]) => {
      for (const entry of changed) dirtyKeys.add(entry.localKey);
      if (activeUserId) writeDirty(activeUserId, dirtyKeys);
      void flushDirty().catch(() => undefined);
    };

    const captureLocalChanges = () => {
      if (!ownsLocalState()) {
        // The local shell can remain playable while Auth is offline. Preserve
        // those edits under the previously recorded owner, without sending any
        // request or assuming that owner is the next authenticated account.
        if (stopped || ownerEstablished || identityInvalidated || identitySwitchRunning || !startupOwner || localStorage.getItem(OWNER_KEY) !== startupOwner) return;
        const offlineMeta = readMeta(startupOwner);
        const offlineDirty = new Set(readDirty(startupOwner));
        let changed = false;
        for (const entry of CLOUD_STORAGE) {
          const raw = localStorage.getItem(entry.localKey);
          if (lastValues.get(entry.localKey) === raw) continue;
          lastValues.set(entry.localKey, raw);
          offlineMeta[entry.localKey] = Date.now();
          offlineDirty.add(entry.localKey);
          changed = true;
        }
        if (changed) {
          writeMeta(startupOwner, offlineMeta);
          writeDirty(startupOwner, offlineDirty);
        }
        return;
      }
      const changed: StorageEntry[] = [];
      const changedAt = Date.now();
      for (const entry of CLOUD_STORAGE) {
        const current = localStorage.getItem(entry.localKey);
        if (lastValues.get(entry.localKey) === current) continue;
        lastValues.set(entry.localKey, current);
        meta[entry.localKey] = changedAt;
        changed.push(entry);
      }
      if (changed.length) {
        writeMeta(activeUserId, meta);
        queueUpload(changed);
      } else if (dirtyKeys.size > 0) {
        void flushDirty().catch(() => undefined);
      }
    };

    const hasFlushableDirty = () =>
      CLOUD_STORAGE.some(entry => dirtyKeys.has(entry.localKey) && !isCloudUploadBlocked(entry));

    const flushAllLocalState = async () => {
      captureLocalChanges();
      if (!initialRestoreComplete || !ownsLocalState()) {
        throw new Error('Cloud restore is still reconnecting. Your progress is saved on this device. Try again when connected.');
      }
      while (hasFlushableDirty()) {
        await flushDirty();
        if (!ownsLocalState()) throw new Error('Your account changed. Reopen this screen.');
        captureLocalChanges();
      }
    };
    const unregisterFullFlush = registerFullCloudStateFlush(flushAllLocalState);
    const unregisterCloudStateCommitted = registerCloudStateCommitted((localKey, fingerprint) => {
      if (!ownsLocalState()) return;
      const raw = localStorage.getItem(localKey);
      if (raw === null || cloudStateFingerprint(raw) !== fingerprint) return;
      lastValues.set(localKey, raw);
      dirtyKeys.delete(localKey);
      writeDirty(activeUserId, dirtyKeys);
      if (localKey === 'ballknower_owner_career_v3') {
        try { window.dispatchEvent(new CustomEvent(OWNER_CLOUD_SYNC_EVENT, { detail: JSON.parse(raw) })); } catch {}
      }
      meta[localKey] = Date.now();
      if (activeUserId) writeMeta(activeUserId, meta);
    });

    const pullRemote = async (initial = false, applyUpdates = false) => {
      const readUserId = activeUserId;
      const readEpoch = identityEpoch;
      const rows = await loadUserStates<unknown>(CLOUD_STORAGE.map(entry => entry.cloudKey), readUserId);
      if (!ownsLocalState(readUserId, readEpoch)) return;
      // A local decision may have completed while the network request was in flight.
      captureLocalChanges();
      const byKey = new Map(rows.map(row => [row.state_key, row]));
      const upload: StorageEntry[] = [];
      let restoredMountedState = false;
      let pendingRemoteState = false;
      const restore = (entry: StorageEntry, row: UserStateRow<unknown>) => {
        if (shellMounted && !applyUpdates && applyRemote(entry, row.value, true)) {
          pendingRemoteState = true;
          return;
        }
        restoredMountedState = applyRemote(entry, row.value) || restoredMountedState;
        meta[entry.localKey] = Date.parse(row.updated_at) || 0;
      };

      for (const entry of CLOUD_STORAGE) {
        if (isCloudUploadBlocked(entry)) continue;
        const row = byKey.get(entry.cloudKey) as UserStateRow<unknown> | undefined;
        const localRaw = localStorage.getItem(entry.localKey);
        if (entry.directJson) {
          const localRevision = directJsonRevision(entry, localRaw);
          const remoteRevision = row ? directJsonRevision(entry, row.value) : 0;
          if (dirtyKeys.has(entry.localKey)) {
            upload.push(entry);
          } else if (row && (localRaw === null || remoteRevision > localRevision)) {
            restore(entry, row);
          } else if (
            localRaw !== null &&
            (!row || remoteRevision < localRevision || directJsonPayload(row.value) !== directJsonPayload(localRaw))
          ) {
            upload.push(entry);
          }
          continue;
        }

        const localChangedAt = meta[entry.localKey] || 0;
        const remoteChangedAt = row ? Date.parse(row.updated_at) || 0 : 0;
        if (dirtyKeys.has(entry.localKey)) {
          upload.push(entry);
        } else if (initial && localRaw !== null && localChangedAt === 0) {
          meta[entry.localKey] = Date.now();
          upload.push(entry);
        } else if (row && (localRaw === null || remoteChangedAt >= localChangedAt)) {
          restore(entry, row);
        } else if (localRaw !== null) {
          meta[entry.localKey] = Date.now();
          upload.push(entry);
        }
      }

      writeMeta(activeUserId, meta);
      for (const entry of CLOUD_STORAGE) lastValues.set(entry.localKey, localStorage.getItem(entry.localKey));
      if (upload.length) queueUpload(upload);
      if (!stopped) setUpdatesAvailable(pendingRemoteState);
      if (!initial && applyUpdates && restoredMountedState && !stopped) setSyncRevision(revision => revision + 1);
      if (!stopped && (initial || restoredMountedState)) window.dispatchEvent(new Event(CAREER_STORAGE_REFRESHED));
    };

    // Coalesce focus/reconnect/poll requests. Explicit restores wait for an
    // active poll and re-fetch, without building a backlog while offline.
    let refreshRunning: Promise<void> | null = null;
    const refresh = (applyUpdates = false): Promise<void> => {
      if (refreshRunning) return applyUpdates
        ? refreshRunning.catch(() => undefined).then(() => refresh(true))
        : refreshRunning;
      const next = (async () => {
        if (stopped || identitySwitchRunning) return;
        if (!initialRestoreComplete) {
          await bootstrap();
          return;
        }
        await flushAllLocalState();
        await pullRemote(false, applyUpdates);
        await flushDirty();
        if (!stopped && dirtyKeys.size === 0) setStatus('online');
      })();
      refreshRunning = next.finally(() => { refreshRunning = null; });
      return refreshRunning;
    };
    let loadingRequested = false;
    loadUpdates.current = async () => {
      if (loadingRequested || stopped) return;
      loadingRequested = true;
      setLoadingUpdates(true);
      try { await refresh(true); }
      catch (error) {
        console.warn('Ball Knower cloud restore failed', error);
        if (!stopped) setStatus('error');
      } finally {
        loadingRequested = false;
        if (!stopped) setLoadingUpdates(false);
      }
    };

    const startTimers = () => {
      if (!localTimer) localTimer = window.setInterval(captureLocalChanges, 800);
      if (!remoteTimer) remoteTimer = window.setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        void refresh()
          .catch(error => {
            console.warn('Ball Knower cloud refresh failed', error);
            if (!stopped) setStatus('error');
          });
      }, 30_000);
    };

    const claimGuestStateOrContinue = async (user: User) => {
      if (!hasPendingGuestAccountMerge()) return;
      try {
        await claimPendingGuestAccountMerge(user);
      } catch (error) {
        // A terminal claim clears its pending token. Continue with the
        // permanent account normally; retryable failures keep the token and
        // must stop the identity switch so guest state is never discarded.
        if (hasPendingGuestAccountMerge()) throw error;
        console.warn('Guest progress claim can no longer be retried; continuing permanent-account sync', error);
      }
    };

    const bootstrap = async () => {
      if (!ownerEstablished) {
        captureLocalChanges();
        const epoch = identityEpoch;
        const user = await ensureOnlineSession();
        if (stopped || epoch !== identityEpoch || identitySwitchRunning || identityInvalidated) return;
        if (latestAuthUser !== undefined && latestAuthUser?.id !== user.id) {
          await handleIdentityChange(latestAuthUser || undefined);
          return;
        }
        bootstrapUserId = user.id;
        captureLocalChanges();
        const previousOwner = localStorage.getItem(OWNER_KEY);
        migrateLegacyWatchlist(previousOwner);
        if (!user.is_anonymous) await claimGuestStateOrContinue(user);
        if (stopped || epoch !== identityEpoch || identitySwitchRunning || identityInvalidated) return;
        // The shell may already be playable after an offline start. A real
        // ownership change still uses the deliberate account-isolation reload.
        if (shellMounted && previousOwner && previousOwner !== user.id) {
          await handleIdentityChange(user);
          return;
        }
        activeUserId = user.id;
        if (previousOwner && previousOwner !== activeUserId) clearSyncedLocalState();
        localStorage.setItem(OWNER_KEY, activeUserId);
        meta = readMeta(activeUserId);
        for (const localKey of readDirty(activeUserId)) dirtyKeys.add(localKey);
        for (const entry of CLOUD_STORAGE) lastValues.set(entry.localKey, localStorage.getItem(entry.localKey));
        ownerEstablished = true;
      }
      if (!shellMounted && !shellTimer) shellTimer = window.setTimeout(() => {
        shellTimer = 0;
        if (!ownsLocalState() || shellMounted) return;
        shellMounted = true;
        setReady(true);
        setStatus('error');
        startTimers();
      }, 8_000);
      await pullRemote(true);
      if (!ownsLocalState()) return;
      initialRestoreComplete = true;
      await flushDirty();
      if (ownsLocalState()) setStatus(dirtyKeys.size === 0 ? 'online' : 'error');
    };

    const handleIdentityChange = async (nextUser?: User) => {
        if (stopped || identitySwitchRunning) return;
        identitySwitchRunning = true;
        identityInvalidated = true;
        identityEpoch += 1;
        invalidateCareerStorageOwner();
        window.clearTimeout(retryTimer);
        try {
          if (nextUser) await claimGuestStateOrContinue(nextUser);
          clearSyncedLocalState();
          if (nextUser) localStorage.setItem(OWNER_KEY, nextUser.id);
          else localStorage.removeItem(OWNER_KEY);
        } catch (error) {
          console.warn('Guest progress could not be attached to the permanent account yet', error);
          if (!stopped) setStatus('error');
        } finally {
          if (!stopped) window.location.reload();
        }
    };
    const { data } = supabase!.auth.onAuthStateChange((_event, session) => {
        latestAuthUser = session?.user || null;
        const nextUserId = session?.user?.id || '';
        const expectedUserId = activeUserId || bootstrapUserId;
        if (!expectedUserId || nextUserId === expectedUserId) return;
        // Stop stale responses immediately, before the deferred claim/reload.
        identityInvalidated = true;
        identityEpoch += 1;
        invalidateCareerStorageOwner();
        // Supabase warns against awaiting client calls inside the auth callback.
        // Defer the claim so token refresh/OAuth callbacks cannot deadlock.
        window.setTimeout(() => { void handleIdentityChange(session?.user); }, 0);
    });
    authSubscription = data.subscription;

    const reconnect = () => {
      if (stopped || document.visibilityState === 'hidden') return;
      void refresh().catch(error => {
        console.warn('Ball Knower cloud reconnect failed', error);
        if (!stopped && !identitySwitchRunning) setStatus('error');
      });
    };
    const visibilityChanged = () => {
      captureLocalChanges();
      if (document.visibilityState !== 'hidden') reconnect();
    };
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    window.addEventListener('ballknower:resume', reconnect);
    window.addEventListener('pagehide', captureLocalChanges);
    document.addEventListener('visibilitychange', visibilityChanged);

    void refresh()
      .then(() => {
        if (stopped) return;
        window.clearTimeout(shellTimer);
        setStatus(dirtyKeys.size === 0 ? 'online' : 'error');
        shellMounted = true;
        setReady(true);
        startTimers();
      })
      .catch(error => {
        console.warn('Ball Knower cloud bootstrap failed', error);
        if (!stopped) {
          window.clearTimeout(shellTimer);
          setStatus('error');
          shellMounted = true;
          setReady(true);
          // Local capture may continue, but uploads require both an established
          // owner and a successful restore. Reconnection retries that restore.
          startTimers();
        }
      });

    return () => {
      stopped = true;
      window.clearInterval(localTimer);
      window.clearInterval(remoteTimer);
      window.clearTimeout(retryTimer);
      window.clearTimeout(shellTimer);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
      window.removeEventListener('ballknower:resume', reconnect);
      window.removeEventListener('pagehide', captureLocalChanges);
      document.removeEventListener('visibilitychange', visibilityChanged);
      authSubscription?.unsubscribe();
      unregisterCloudStateCommitted();
      unregisterFullFlush();
    };
  }, []);

  if (!ready) {
    return <div className="grid min-h-[100dvh] place-items-center bg-[#07090d] px-6 text-center text-white">
      <div>
        <div className="mx-auto h-9 w-9 animate-spin text-[#D4AF37]"><Loader2 className="h-full w-full" /></div>
        <div className="mt-4 text-xs font-black uppercase tracking-[.24em] text-[#D4AF37]">Connecting your Ball Knower cloud</div>
        <p className="mt-2 text-xs text-zinc-500">Restoring leagues, careers, preferences, and saved seasons.</p>
      </div>
    </div>;
  }

  return <CloudSyncContext.Provider value={status}>
    <AccountDeletionRecoveryNotice />
    <React.Fragment key={syncRevision}>{children}</React.Fragment>
    {updatesAvailable && <aside aria-label="Cloud save available" className="fixed bottom-[calc(5rem+env(safe-area-inset-bottom))] left-3 right-3 z-[110] mx-auto flex max-w-lg flex-wrap items-center gap-3 rounded-xl border border-[#D4AF37]/40 bg-[#11151c] p-3 text-sm text-white shadow-xl">
      <p className="min-w-0 flex-1">Cloud updates are available. Loading them returns you to Home. Finish your game first.</p>
      <button type="button" disabled={loadingUpdates} onClick={() => { void loadUpdates.current(); }} className="min-h-11 rounded-lg bg-[#D4AF37] px-4 font-bold text-black disabled:opacity-50">{loadingUpdates ? 'Loading…' : 'Load cloud save'}</button>
    </aside>}
  </CloudSyncContext.Provider>;
};

export const CloudSyncBadge: React.FC = () => {
  const status = useCloudSyncStatus();
  const online = status === 'online';
  const Icon = online ? Cloud : status === 'connecting' ? Loader2 : CloudOff;
  const label = online ? 'CLOUD SYNCED' : status === 'connecting' ? 'SYNCING' : status === 'error' ? 'SYNC RETRYING' : 'LOCAL ONLY';
  return <span className={`flex items-center gap-1 text-[10px] font-black ${online ? 'text-green-400' : 'text-amber-300'}`}>
    <span className={status === 'connecting' ? 'animate-spin' : ''}><Icon size={14} /></span> {label}
  </span>;
};
