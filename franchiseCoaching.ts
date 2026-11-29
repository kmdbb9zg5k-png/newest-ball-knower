import type { TeamRatings } from './types';

export const COACH_CANDIDATES = [
  { id: 'bennett', name: 'Marcus Bennett', scheme: 'Vertical offense', offense: 2, defense: -1, development: 91, leadership: 88, salaryM: 8.5, years: 4 },
  { id: 'carter', name: 'Danielle Carter', scheme: 'Pressure defense', offense: -1, defense: 2, development: 85, leadership: 92, salaryM: 7.5, years: 3 },
  { id: 'rivera', name: 'Adrian Rivera', scheme: 'Balanced football', offense: 1, defense: 1, development: 88, leadership: 90, salaryM: 6, years: 3 },
] as const;
export type CoachId = typeof COACH_CANDIDATES[number]['id'];
export type CoachTenure = { id: CoachId; hiredYear: number; hiredWeek: number; throughYear: number; wins: number; losses: number };
export type CoachingState = { active?: CoachTenure; history: (CoachTenure & { endedYear: number; endedWeek: number; reason: 'replaced' | 'expired' })[]; lastHire?: { year: number; week: number } };
export const coachCandidate = (id: string) => COACH_CANDIDATES.find(candidate => candidate.id === id);
export function cleanCoaching(value?: CoachingState): CoachingState {
  const valid = (coach: CoachTenure | undefined): coach is CoachTenure => !!coach && !!coachCandidate(coach.id) &&
    [coach.hiredYear, coach.hiredWeek, coach.throughYear, coach.wins, coach.losses].every(Number.isSafeInteger) &&
    coach.wins >= 0 && coach.losses >= 0 && coach.throughYear >= coach.hiredYear;
  return { active: valid(value?.active) ? value.active : undefined,
    history: Array.isArray(value?.history) ? value.history.filter(entry => valid(entry) && Number.isSafeInteger(entry.endedYear) && Number.isSafeInteger(entry.endedWeek) && ['replaced','expired'].includes(entry.reason)) : [],
    lastHire: Number.isSafeInteger(value?.lastHire?.year) && Number.isSafeInteger(value?.lastHire?.week) ? value?.lastHire : undefined };
}
export function advanceCoaching(value: CoachingState | undefined, year: number): CoachingState {
  const state = cleanCoaching(value);
  if (!state.active || state.active.throughYear >= year) return state;
  return { ...state, active: undefined, history: [...state.history, { ...state.active, endedYear: state.active.throughYear, endedWeek: 18, reason: 'expired' as const }] };
}
export function hireFranchiseCoach(value: CoachingState | undefined, id: string, year: number, week: number): CoachingState | undefined {
  const candidate = coachCandidate(id);
  if (!candidate || !Number.isSafeInteger(year) || year < 2026 || !Number.isInteger(week) || week < 1 || week > 17) return;
  const state = advanceCoaching(value, year);
  if (state.active?.id === id || (state.lastHire?.year === year && state.lastHire.week >= week)) return;
  return { active: { id: candidate.id, hiredYear: year, hiredWeek: week, throughYear: year + candidate.years - 1, wins: 0, losses: 0 },
    history: state.active ? [...state.history, { ...state.active, endedYear: year, endedWeek: week, reason: 'replaced' as const }] : state.history,
    lastHire: { year, week } };
}
export const franchiseCoachTenureKey = (coach: CoachTenure) => `${coach.id}:${coach.hiredYear}:${coach.hiredWeek}`;

export type FranchiseCoachReplacement = {
  year: number; week: number; coachId: string; coachName: string; incomingCoachName: string; reason: string;
};

export function franchiseCoachReplacement(coaching?: CoachingState): FranchiseCoachReplacement | undefined {
  const previous = coaching?.history.at(-1);
  const active = coaching?.active;
  if (!previous || previous.reason !== 'replaced' || !active ||
      previous.endedYear !== active.hiredYear || previous.endedWeek !== active.hiredWeek) return;
  const outgoing = coachCandidate(previous.id);
  const incoming = coachCandidate(active.id);
  if (!outgoing || !incoming) return;
  return {
    year: active.hiredYear,
    week: active.hiredWeek,
    coachId: franchiseCoachTenureKey(previous),
    coachName: outgoing.name,
    incomingCoachName: incoming.name,
    reason: `${incoming.name} signed a ${incoming.years}-year contract to take over as head coach.`,
  };
}

export function rewindFranchiseCoachingSeason(
  value: CoachingState | undefined, year: number, games: { week: number; won: boolean }[],
): CoachingState | undefined {
  if (!value) return;
  const state = cleanCoaching(value);
  const previous = state.history.find(tenure => tenure.hiredYear < year && tenure.endedYear === year && tenure.throughYear >= year);
  const continuing = state.active && state.active.hiredYear < year ? state.active : undefined;
  const incumbent = previous ?? continuing;
  const history = state.history.filter(tenure => tenure.endedYear < year);
  if (!incumbent) return { history };

  const recordedGames = previous ? games.filter(game => game.week < previous.endedWeek) : games;
  const wins = recordedGames.filter(game => game.won).length;
  return {
    history,
    active: {
      id: incumbent.id, hiredYear: incumbent.hiredYear, hiredWeek: incumbent.hiredWeek, throughYear: incumbent.throughYear,
      wins: Math.max(0, incumbent.wins - wins),
      losses: Math.max(0, incumbent.losses - (recordedGames.length - wins)),
    },
  };
}

export function recordCoachGame(value: CoachingState | undefined, won: boolean): CoachingState | undefined {
  if (!value) return value;
  const state = cleanCoaching(value);
  return state.active ? { ...state, active: { ...state.active, wins: state.active.wins + Number(won), losses: state.active.losses + Number(!won) } } : state;
}
export function coachRatings(ratings: TeamRatings, value?: CoachingState): TeamRatings {
  const coach = value?.active && coachCandidate(value.active.id);
  if (!coach) return ratings;
  const clamp = (value: number) => Math.max(0, Math.min(99, value));
  return { ...ratings, offense: clamp(ratings.offense + coach.offense), defense: clamp(ratings.defense + coach.defense),
    passing: clamp(ratings.passing + coach.offense), rushing: clamp(ratings.rushing + coach.offense),
    passRush: clamp(ratings.passRush + coach.defense), coverage: clamp(ratings.coverage + coach.defense) };
}
