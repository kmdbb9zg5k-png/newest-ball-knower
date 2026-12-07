import { ATHLETE_POSITIONS } from './athleteBuild';
import { CAMPAIGN, getLegendsCheckpoint } from './bkLegends.ts';
import {
  activeCareerStorageOwner, CAREER_STORAGE_OWNER_KEY, readCareerRecency, legendsSaveKey,
  OWNER_CAREER_SAVE_KEY, AGENT_CAREER_SAVE_KEY, LEGACY_AGENT_CAREER_KEYS,
} from './careerStorageIdentity';
import { SOLO_CAREER_MODES, SOLO_MODE_META, type SoloCareerMode } from './soloCareerUniverse';
import { parseCapChallengeSave } from './soloCapSave';
import { parseFantasyFranchiseSave } from './soloFantasySave';
import { SOLO_FRANCHISE_SAVE_KEYS } from './soloSaveKeys';
import { assignPlayerToFranchiseTeam, validateFranchiseRoster } from './soloFranchiseEngine';
import { SOLO_TEAM_THEMES } from './soloUniverse';
import type { UserProfile } from './types';

export type HomePlayingCheckpoint = {
  owner: string;
  title: string;
  detail: string;
  lastPlayedAt: number;
} & (
  | { mode: SoloCareerMode; resumeSeason: boolean }
  | { mode: 'legends' }
);

function readObject(storage: Storage, key: string) {
  try {
    const value = JSON.parse(storage.getItem(key) ?? 'null');
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const validText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const trimmed = (value: string) => value.trim().slice(0, 80);
const knownTeam = (abbr: unknown) => SOLO_TEAM_THEMES.find(team => team.abbr === abbr);
const savedAt = (value: unknown) => Number.isSafeInteger(value) && Number(value) > 0 && Number(value) <= Date.now() ? Number(value) : 0;
const stageLabel = (stage: string) => stage.replaceAll('_', ' ').replace(/\b\w/g, letter => letter.toUpperCase());

function readFranchiseSeason(storage: Storage, mode: 'real' | 'fantasy' | 'player', teamAbbr?: string, year?: number) {
  const save = readObject(storage, `${SOLO_FRANCHISE_SAVE_KEYS[mode]}:season`);
  if (!save || ![1, 2].includes(save.version) || !['regular', 'playoffs', 'finished', 'draft'].includes(save.stage) ||
    (teamAbbr && save.teamAbbr && teamAbbr !== save.teamAbbr) || (year && save.year !== year)) return null;
  if (!Array.isArray(save.weeks) || save.weeks.length > 17 || !save.weeks.every((week: any) =>
    week?.game && Number.isFinite(Number(week.game.homeScore)) && Number.isFinite(Number(week.game.awayScore)) &&
    Array.isArray(week.playerLines)) || !Array.isArray(save.playoffs) || save.playoffs.length > 4 || !Array.isArray(save.injuries)) return null;
  return save;
}

function seasonDetail(season: { year?: number; stage: string; weeks: unknown[] }) {
  return [Number.isInteger(season.year) ? season.year : null,
    season.stage === 'regular' ? (season.weeks.length >= 17 ? 'Playoff selection' : `Week ${season.weeks.length + 1}`)
      : season.stage === 'finished' ? 'Season review' : stageLabel(season.stage),
  ].filter(Boolean).join(' · ');
}

function readSoloCheckpoint(storage: Storage, mode: SoloCareerMode, localGuest: boolean) {
  const detail = (label: string, updatedAt?: unknown, resumeSeason = false) => ({ detail: label, updatedAt: savedAt(updatedAt), resumeSeason });
  switch (mode) {
    case 'cap': {
      const raw = storage.getItem(SOLO_FRANCHISE_SAVE_KEYS.cap);
      const save = raw ? parseCapChallengeSave(raw) : null;
      if (!save || (!save.roster.length && !save.bench.length)) return null;
      return detail(save.stage === 'draft' ? 'Saved roster draft' : seasonDetail(save), save.updatedAt);
    }
    case 'fantasy': {
      const raw = storage.getItem(SOLO_FRANCHISE_SAVE_KEYS.fantasy);
      const save = raw ? parseFantasyFranchiseSave(raw) : null;
      if (!save) return null;
      const season = save.seasonStarted ? readFranchiseSeason(storage, mode) : null;
      return detail(`${trimmed(save.identity.teamName)} · ${season ? seasonDetail(season) : save.seasonStarted ? 'Season' : 'Draft room'}`);
    }
    case 'real': {
      const save = readObject(storage, SOLO_FRANCHISE_SAVE_KEYS.real);
      const team = knownTeam(save?.teamAbbr);
      if (!team || !Array.isArray(save.roster) || !save.roster.length || !save.roster.every((player: any) =>
        validText(player?.id) && validText(player?.name) && Number.isFinite(player?.ovr) && Number.isFinite(player?.salary))) return null;
      if (validateFranchiseRoster(save.roster.map(player => assignPlayerToFranchiseTeam(player, team.abbr))).length) return null;
      const season = readFranchiseSeason(storage, mode, team.abbr);
      const label = season ? `${team.name} · ${seasonDetail(season)}` : team.name;
      return detail(label, save.updatedAt, Boolean(season));
    }
    case 'player': {
      const save = readObject(storage, SOLO_FRANCHISE_SAVE_KEYS.player);
      if (save?.version !== 1 || !ATHLETE_POSITIONS.includes(save.position) ||
        !['creator', 'combine', 'drafted', 'camp', 'season'].includes(save.stage) ||
        (['drafted', 'camp', 'season'].includes(save.stage) && !knownTeam(save.teamAbbr))) return null;
      const season = save.stage === 'season' ? readFranchiseSeason(storage, mode, save.teamAbbr, save.careerArc?.year) : null;
      const name = validText(save.name) ? trimmed(save.name) : null;
      return detail([name, season ? seasonDetail(season) : stageLabel(save.stage)].filter(Boolean).join(' · '), save.updatedAt);
    }
    case 'owner': {
      const save = readObject(storage, OWNER_CAREER_SAVE_KEY);
      if (!validText(save?.ownerName)) return null;
      return detail([trimmed(save.ownerName), Number.isInteger(save.season) ? save.season : null].filter(Boolean).join(' · '), save.updatedAt);
    }
    case 'agent': {
      const save = readObject(storage, AGENT_CAREER_SAVE_KEY) ?? (localGuest
        ? LEGACY_AGENT_CAREER_KEYS.map(key => readObject(storage, key)).find(Boolean) : null);
      if (!validText(save?.profile?.name)) return null;
      return detail([trimmed(save.profile.name), Number.isInteger(save.seasonYear) ? save.seasonYear : null].filter(Boolean).join(' · '), save.updatedAt);
    }
  }
}

export function readHomePlayingCheckpoint(storage: Storage, user: Pick<UserProfile, 'id' | 'isAnonymous'> | null): HomePlayingCheckpoint | null {
  const owner = activeCareerStorageOwner(storage, user);
  if (!owner) return null;
  try {
    const recency = readCareerRecency(storage, owner);
    const localGuest = storage.getItem(CAREER_STORAGE_OWNER_KEY) === null;
    const options: HomePlayingCheckpoint[] = [];
    for (const mode of owner === 'guest' ? [] : SOLO_CAREER_MODES) {
      try {
        const playable = readSoloCheckpoint(storage, mode, localGuest);
        if (!playable) continue;
        options.push({ mode, owner, title: SOLO_MODE_META[mode].title, detail: playable.detail,
          resumeSeason: playable.resumeSeason, lastPlayedAt: Math.max(savedAt(recency[mode]), playable.updatedAt) });
      } catch { /* An invalid native save does not prevent other modes from resuming. */ }
    }

    const legends = getLegendsCheckpoint(storage, legendsSaveKey(owner));
    if (legends) {
      const description = legends.pack ? 'Saved pack' : CAMPAIGN[legends.complete]?.title ?? 'Campaign complete';
      options.push({ mode: 'legends', owner, title: 'BK Legends', detail: description, lastPlayedAt: savedAt(legends.lastPlayedAt) });
    }

    return options.sort((first, second) => second.lastPlayedAt - first.lastPlayedAt)[0] ?? null;
  } catch {
    return null;
  }
}
