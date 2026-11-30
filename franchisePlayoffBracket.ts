import { isValidFranchisePlayoffField } from './soloFranchiseEngine';
import { SOLO_TEAM_THEMES } from './soloUniverse';
import type { TeamTheme } from './teamTheme';

type Conference = 'AFC' | 'NFC';
export type PlayoffSeed = { abbr: string; name: string; conference: Conference; seed: number; wins: number; losses: number; differential: number };
type PlayoffMatchup = { round: 'WILD CARD' | 'DIVISIONAL' | 'CONFERENCE CHAMPIONSHIP' | 'LEGACY BOWL'; opponentAbbr: string; opponentSeed: number };

const EASTERN_CONFERENCE = new Set(SOLO_TEAM_THEMES.slice(0, 16).map(team => team.abbr));
const conferenceFor = (abbr: string): Conference => EASTERN_CONFERENCE.has(abbr) ? 'AFC' : 'NFC';
const stableNumber = (value: string) => Array.from(value).reduce((total, character) => Math.imul(total ^ character.charCodeAt(0), 16777619), 2166136261) >>> 0;
const pairWinner = (first: PlayoffSeed, second: PlayoffSeed, userAbbr: string) => first.abbr === userAbbr ? first : second.abbr === userAbbr ? second : first.seed < second.seed ? first : second;

export function buildFranchisePlayoffField(userTeam: TeamTheme, userWins: number, userDifferential: number, teamOverall: (team: TeamTheme) => number, year = 2026): PlayoffSeed[] {
  const rows = SOLO_TEAM_THEMES.map(team => {
    const overall = teamOverall(team);
    const variation = (stableNumber(`${team.abbr}:${year}-playoffs`) % 5) - 2;
    const wins = team.abbr === userTeam.abbr ? userWins : Math.max(3, Math.min(14, Math.round(8 + (overall - 78) / 3 + variation)));
    const differential = team.abbr === userTeam.abbr ? userDifferential : (overall - 78) * 18 + variation * 11;
    return { abbr: team.abbr, name: team.name, conference: conferenceFor(team.abbr), wins, losses: 17 - wins, differential, seed: 0 };
  });
  return (['AFC', 'NFC'] as Conference[]).flatMap(conference => rows
    .filter(team => team.conference === conference)
    .sort((first, second) => second.wins - first.wins || second.differential - first.differential || first.abbr.localeCompare(second.abbr))
    .slice(0, 7)
    .map((team, index) => ({ ...team, seed: index + 1 })));
}

export function buildFranchisePlayoffPath(field: PlayoffSeed[], userAbbr: string): PlayoffMatchup[] {
  if (!isValidFranchisePlayoffField(field)) return [];
  const user = field.find(team => team.abbr === userAbbr);
  if (!user) return [];
  const conference = field.filter(team => team.conference === user.conference).sort((a, b) => a.seed - b.seed);
  const seed = (number: number) => conference.find(team => team.seed === number)!;
  const wildPairs = [[2, 7], [3, 6], [4, 5]] as const;
  const wildWinners = wildPairs.map(([first, second]) => pairWinner(seed(first), seed(second), userAbbr));
  const divisionalTeams = [seed(1), ...wildWinners].sort((a, b) => a.seed - b.seed);
  const divisionalPairs = [[divisionalTeams[0], divisionalTeams[3]], [divisionalTeams[1], divisionalTeams[2]]] as const;
  const userWildOpponent = user.seed === 1 ? null : seed(9 - user.seed);
  const userDivisionalPair = divisionalPairs.find(pair => pair.some(team => team.abbr === userAbbr));
  const userDivisionalOpponent = userDivisionalPair?.find(team => team.abbr !== userAbbr);
  const divisionalWinners = divisionalPairs.map(([first, second]) => pairWinner(first, second, userAbbr));
  const conferenceOpponent = divisionalWinners.find(team => team.abbr !== userAbbr);
  const otherConference = field.filter(team => team.conference !== user.conference).sort((a, b) => a.seed - b.seed);
  const otherChampion = otherConference[0];
  return [
    ...(userWildOpponent ? [{ round: 'WILD CARD' as const, opponentAbbr: userWildOpponent.abbr, opponentSeed: userWildOpponent.seed }] : []),
    ...(userDivisionalOpponent ? [{ round: 'DIVISIONAL' as const, opponentAbbr: userDivisionalOpponent.abbr, opponentSeed: userDivisionalOpponent.seed }] : []),
    ...(conferenceOpponent ? [{ round: 'CONFERENCE CHAMPIONSHIP' as const, opponentAbbr: conferenceOpponent.abbr, opponentSeed: conferenceOpponent.seed }] : []),
    ...(otherChampion ? [{ round: 'LEGACY BOWL' as const, opponentAbbr: otherChampion.abbr, opponentSeed: otherChampion.seed }] : []),
  ];
}
