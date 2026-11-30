import assert from 'node:assert/strict';
import { buyPack, initialLegends, openStarter } from '../bkLegends';
import { CAREER_STORAGE_OWNER_KEY, hasCareerCheckpointData, legendsSaveKey, recordCareerPlay } from '../careerStorageIdentity';
import { readHomePlayingCheckpoint } from '../homeContinuePlaying';
import { buildSoloTeamRoster } from '../soloFranchiseEngine';
import { SOLO_FRANCHISE_SAVE_KEYS } from '../soloSaveKeys';
import { SOLO_TEAM_THEMES } from '../soloUniverse';

const values = new Map<string, string>();
const storage = {
  getItem: (key: string) => values.get(key) ?? null,
  setItem: (key: string, value: string) => values.set(key, value),
  removeItem: (key: string) => values.delete(key),
} as unknown as Storage;
const write = (key: string, value: unknown) => storage.setItem(key, JSON.stringify(value));
const guest = { id: 'user-default-1', isAnonymous: true };
const signedIn = { id: 'account-a', isAnonymous: false };
const other = { id: 'account-b', isAnonymous: false };

assert.equal(hasCareerCheckpointData(storage, guest), false);
assert.equal(readHomePlayingCheckpoint(storage, guest), null);
write(legendsSaveKey(guest.id), initialLegends());
write(SOLO_FRANCHISE_SAVE_KEYS.real, {});
write(SOLO_FRANCHISE_SAVE_KEYS.fantasy, { version: 3, seasonStarted: true });
assert.equal(readHomePlayingCheckpoint(storage, guest), null, 'Empty or malformed saves are not checkpoints');

const team = SOLO_TEAM_THEMES[0];
const roster = buildSoloTeamRoster(team.abbr);
write(SOLO_FRANCHISE_SAVE_KEYS.real, { version: 5, teamAbbr: team.abbr, roster });
write(`${SOLO_FRANCHISE_SAVE_KEYS.real}:season`, {
  version: 1, teamAbbr: team.abbr, year: 2027, stage: 'regular', weeks: [], injuries: [], playoffs: [],
});
let checkpoint = readHomePlayingCheckpoint(storage, guest);
assert(checkpoint?.mode === 'real' && checkpoint.resumeSeason);
assert.match(checkpoint.detail, /2027 · Week 1/);
assert.equal(checkpoint.lastPlayedAt, 0, 'A legacy native save remains playable without inventing recency');
assert.equal(readHomePlayingCheckpoint(storage, null), null, 'An explicitly signed out profile cannot use the previous local guest career cache');

const earlier = Date.now() - 1000;
const later = Date.now() - 500;
recordCareerPlay(storage, 'real', earlier);
const starter = openStarter(initialLegends());
write(legendsSaveKey(guest.id), { ...starter, lastPlayedAt: later });
assert.equal(readHomePlayingCheckpoint(storage, guest)?.mode, 'legends');
recordCareerPlay(storage, 'real', Date.now());
assert.equal(readHomePlayingCheckpoint(storage, guest)?.mode, 'real');

storage.setItem(CAREER_STORAGE_OWNER_KEY, signedIn.id);
write('ballknower_user_v1', signedIn);
write(legendsSaveKey(signedIn.id), { ...buyPack({ ...starter, coins: 10000 }, 'WR'), lastPlayedAt: later });
assert.equal(readHomePlayingCheckpoint(storage, guest), null);
assert.equal(readHomePlayingCheckpoint(storage, other), null);
assert.equal(readHomePlayingCheckpoint(storage, null), null);
checkpoint = readHomePlayingCheckpoint(storage, signedIn);
assert(checkpoint?.mode === 'legends' && checkpoint.detail === 'Saved pack');

write(SOLO_FRANCHISE_SAVE_KEYS.real, { version: 5, teamAbbr: team.abbr, roster: [{ id: 'broken', name: 'Broken' }] });
storage.setItem(legendsSaveKey(signedIn.id), '{');
assert.equal(readHomePlayingCheckpoint(storage, signedIn), null);
console.log('Continue Playing checks passed for legacy saves, real checkpoint ranking, malformed data, and account isolation.');
