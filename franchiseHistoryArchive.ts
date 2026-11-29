import { coachCandidate, franchiseCoachTenureKey, type CoachingState } from './franchiseCoaching';
import type { PlayerLine, SoloWeek } from './soloSeasonEngine';
import type { Player } from './types';

export const franchiseStatLabels = {
  passYds: 'Passing yards',
  passTD: 'Passing touchdowns',
  rushYds: 'Rushing yards',
  rushTD: 'Rushing touchdowns',
  receptions: 'Receptions',
  recYds: 'Receiving yards',
  recTD: 'Receiving touchdowns',
  tackles: 'Tackles',
  sacks: 'Sacks',
  picks: 'Interceptions',
  fgMade: 'Field goals made',
  puntsInside20: 'Punts inside the 20',
} as const;

type Stat = keyof typeof franchiseStatLabels;
const STAT_KEYS = Object.keys(franchiseStatLabels) as Stat[];
type StatTotals = Partial<Record<Stat, number>>;

export type FranchiseSeasonSummary = {
  year: number;
  wins: number;
  losses: number;
  finish: string;
  champion: boolean;
  leaders: { award: string; winner: string; score?: number }[];
};

type PostseasonResult = { round: string; opponent: string; you: number; them: number; won: boolean };
type SeasonRecord = FranchiseSeasonSummary & {
  coachId?: string;
  coachName?: string;
  pointsFor?: number;
  pointsAgainst?: number;
  playoffWins?: number;
  playoffLosses?: number;
  titleGame?: PostseasonResult;
};
type PlayerCareer = {
  name: string;
  position: string;
  firstYear: number;
  lastYear: number;
  seasons: number;
  games: number;
  peakOverall: number;
  standoutSeasons: number;
  championships: number;
  stats: StatTotals;
  retiredYear?: number;
  inductedYear?: number;
};
type PlayerRecord = { playerId: string; name: string; year: number; value: number };
export type FranchiseHistoryArchive = {
  version: 1;
  teamAbbr: string;
  seasons: SeasonRecord[];
  players: Record<string, PlayerCareer>;
  seasonRecords: Partial<Record<Stat, PlayerRecord>>;
};

const FIRST_NAMES = ['Andre', 'Camille', 'Daniel', 'Emery', 'Jesse', 'Jordan', 'Malik', 'Riley', 'Taylor', 'Val'];
const LAST_NAMES = ['Benson', 'Caldwell', 'Foster', 'Grant', 'Hollis', 'Jefferson', 'Leone', 'Morrow', 'Reed', 'Torres'];

const stableNumber = (value: string) => Array.from(value).reduce(
  (total, character) => Math.imul(total ^ character.charCodeAt(0), 16777619), 2166136261,
) >>> 0;

function fictionalName(teamAbbr: string, index: number) {
  const offset = (stableNumber(teamAbbr) + index * 37) % (FIRST_NAMES.length * LAST_NAMES.length);
  return `${FIRST_NAMES[offset % FIRST_NAMES.length]} ${LAST_NAMES[Math.floor(offset / FIRST_NAMES.length)]}`;
}

export function restoreFranchiseHistory(
  saved: unknown, teamAbbr: string, legacy: FranchiseSeasonSummary[],
): FranchiseHistoryArchive {
  const archive = saved as Partial<FranchiseHistoryArchive> | null | undefined;
  if (archive?.version === 1 && archive.teamAbbr === teamAbbr &&
      Array.isArray(archive.seasons) && archive.seasons.every(season => season && Number.isInteger(season.year) && Array.isArray(season.leaders)) &&
      archive.players && typeof archive.players === 'object' &&
      Object.values(archive.players).every(player => player && typeof player.name === 'string' && player.stats) &&
      archive.seasonRecords && typeof archive.seasonRecords === 'object') {
    return archive as FranchiseHistoryArchive;
  }
  return {
    version: 1,
    teamAbbr,
    seasons: [...legacy].sort((first, second) => second.year - first.year),
    players: {},
    seasonRecords: {},
  };
}

export function summarizeFranchiseSeason(year: number, weeks: SoloWeek[], playoffs: PostseasonResult[], leaders: FranchiseSeasonSummary['leaders']): FranchiseSeasonSummary {
  const lastRound = playoffs.at(-1);
  const champion = lastRound?.round === 'LEGACY BOWL' && lastRound.won;
  const wins = weeks.filter(week => week.won).length;
  const finish = champion ? 'Legacy Bowl champion' : lastRound
    ? `${lastRound.round} · ${lastRound.you}–${lastRound.them} vs ${lastRound.opponent}`
    : 'Missed the playoffs';
  return { year, wins, losses: weeks.length - wins, finish, champion, leaders };
}

function teamScore(week: SoloWeek) {
  const home = Number(week.game.homeScore);
  const away = Number(week.game.awayScore);
  return week.game.homeMemberId === 'franchise-user' ? { for: home, against: away } : { for: away, against: home };
}

function seasonPlayerStats(weeks: SoloWeek[]) {
  const players = new Map<string, { line: PlayerLine; games: number; stats: StatTotals; score: number }>();
  for (const week of weeks) {
    const seen = new Set<string>();
    for (const line of week.playerLines) {
      if (!line?.playerId || !line.name || seen.has(line.playerId)) continue;
      seen.add(line.playerId);
      const prior = players.get(line.playerId);
      const stats = prior?.stats ?? {};
      for (const stat of STAT_KEYS) {
        const value = line[stat];
        if (typeof value === 'number' && Number.isFinite(value)) stats[stat] = (stats[stat] ?? 0) + value;
      }
      players.set(line.playerId, {
        line,
        games: (prior?.games ?? 0) + 1,
        stats,
        score: (prior?.score ?? 0) + (Number.isFinite(line.fantasyScore) ? line.fantasyScore : 0),
      });
    }
  }
  return players;
}

export function recordFranchiseSeason(
  history: FranchiseHistoryArchive, summary: FranchiseSeasonSummary, weeks: SoloWeek[], playoffs: PostseasonResult[], roster: Player[], coaching?: CoachingState,
): FranchiseHistoryArchive {
  if (weeks.length !== 17 || history.seasons.some(season => season.year === summary.year)) return history;
  const scores = weeks.map(teamScore);
  const season: SeasonRecord = {
    ...summary,
    coachId: coaching?.active && franchiseCoachTenureKey(coaching.active),
    coachName: coaching?.active ? coachCandidate(coaching.active.id)?.name : 'Incumbent staff',
    pointsFor: scores.reduce((sum, score) => sum + score.for, 0),
    pointsAgainst: scores.reduce((sum, score) => sum + score.against, 0),
    playoffWins: playoffs.filter(result => result.won).length,
    playoffLosses: playoffs.filter(result => !result.won).length,
    titleGame: playoffs.find(result => result.round === 'LEGACY BOWL'),
  };
  const byPlayer = seasonPlayerStats(weeks);
  let topScorer: string | undefined;
  let topScore = 0;
  for (const [id, season] of byPlayer) {
    if (season.score > topScore) {
      topScorer = id;
      topScore = season.score;
    }
  }
  const players = { ...history.players };
  const seasonRecords = { ...history.seasonRecords };
  const rosterById = new Map(roster.map(player => [player.id, player]));
  for (const id of new Set([...rosterById.keys(), ...byPlayer.keys()])) {
    const player = rosterById.get(id);
    const output = byPlayer.get(id);
    const previous = players[id];
    const name = player?.name ?? output!.line.name;
    const stats = { ...previous?.stats };
    for (const stat of STAT_KEYS) {
      const value = output?.stats[stat];
      if (value === undefined) continue;
      stats[stat] = (stats[stat] ?? 0) + value;
      if (value > (seasonRecords[stat]?.value ?? 0)) {
        seasonRecords[stat] = { playerId: id, name, year: summary.year, value };
      }
    }
    players[id] = {
      name,
      position: player?.position ?? output!.line.position,
      firstYear: previous?.firstYear ?? summary.year,
      lastYear: summary.year,
      seasons: (previous?.seasons ?? 0) + 1,
      games: (previous?.games ?? 0) + (output?.games ?? 0),
      peakOverall: Math.max(previous?.peakOverall ?? 0, player?.ovr ?? 0),
      standoutSeasons: (previous?.standoutSeasons ?? 0) + Number(topScorer === id || (player?.ovr ?? 0) >= 94),
      championships: (previous?.championships ?? 0) + Number(summary.champion && Boolean(player)),
      stats,
      retiredYear: previous?.retiredYear,
      inductedYear: previous?.inductedYear,
    };
  }
  return { ...history, seasons: [season, ...history.seasons], players, seasonRecords };
}

function shouldRetire(player: Player, year: number) {
  const age = player.age ?? 26;
  const minimumAge = ['K', 'P'].includes(player.position) ? 39 : ['RB', 'FB'].includes(player.position) ? 32 : 35;
  if (age < minimumAge) return false;
  return age >= minimumAge + 4 || stableNumber(`${player.id}:${year}:retirement`) % 100 < 17 + 16 * (age - minimumAge);
}

function reserveSigning(player: Player, year: number, slot: number): Player {
  const id = `franchise-reserve-${player.team}-${year}-${slot}`;
  const name = fictionalName(id, slot);
  const overall = 64 + stableNumber(id) % 5;
  return {
    id, playerId: id, name, fullName: name,
    team: player.team, teamId: player.teamId, teamAbbreviation: player.teamAbbreviation,
    teamCity: player.teamCity, teamName: player.teamName, conference: player.conference, division: player.division,
    position: player.position, positionGroup: player.positionGroup, age: 23, experience: 0, active: true,
    starter: player.starter, depthChartOrder: player.depthChartOrder,
    ovr: overall, overall, overallRating: overall, ratingSeason: year, ratingSource: 'Ball Knower offseason signing',
    salary: Math.min(.9, player.salary), salaryType: 'estimated', attributes: { athleticism: overall, footballIQ: overall },
  };
}

function deservesInduction(player: PlayerCareer) {
  return (player.seasons >= 6 && player.standoutSeasons >= 3) ||
    (player.seasons >= 7 && player.peakOverall >= 90 && player.championships >= 2);
}

export function advanceFranchiseHistory(history: FranchiseHistoryArchive, roster: Player[], year: number) {
  const players = { ...history.players };
  const nextRoster = roster.map((player, slot) => {
    const career = players[player.id];
    if (!career || !shouldRetire(player, year)) {
      return { ...player, age: (player.age ?? 26) + 1, experience: (player.experience ?? 0) + 1 };
    }
    players[player.id] = { ...career, retiredYear: year };
    return reserveSigning(player, year + 1, slot);
  });
  for (const [id, career] of Object.entries(players)) {
    if (career.retiredYear !== undefined && career.inductedYear === undefined &&
        year + 1 >= career.retiredYear + 5 && deservesInduction(career)) {
      players[id] = { ...career, inductedYear: year + 1 };
    }
  }
  return { history: { ...history, players }, roster: nextRoster };
}

export function franchiseCareerStatLeaders(history: FranchiseHistoryArchive) {
  return STAT_KEYS.flatMap(stat => {
    let leader: { id: string; name: string; value: number } | undefined;
    for (const [id, player] of Object.entries(history.players)) {
      const value = player.stats[stat] ?? 0;
      if (value > (leader?.value ?? 0)) leader = { id, name: player.name, value };
    }
    return leader && history.seasonRecords[stat] ? [{ stat, leader, seasonRecord: history.seasonRecords[stat] }] : [];
  });
}
