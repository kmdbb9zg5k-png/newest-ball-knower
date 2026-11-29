import { GmArtwork } from './GmArtwork';
import { GM_MEETING_SCENES } from './gmSceneArtwork';
import { SoloCareerDecision } from './SoloCareerDecision';
import { SectionArtwork } from './SectionArtwork';
import {CareerSection,CareerTabLink} from './CareerTabs';
import {syncMyPlayerRole} from './myPlayerOpportunity';
import {applyCareerRatings} from './myPlayerCareer';
import type {CareerWeekContext} from './MyPlayerCareer.tsx';
import {myPlayerStatOpportunity,mergeMyPlayerProgress,type MyPlayerRole} from './myPlayerOpportunity';
import {SoloPortrait,useSoloRecords} from './solo/SoloPresentation';
import { FranchiseCombine } from './combine/CombineLauncher';
import {BroadcastStage,BroadcastMasthead} from './BroadcastScene';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Play, RotateCcw, Trophy, Users } from 'lucide-react';
import { calculateTeamRatings } from './evaluation';
import { simulateGame } from './simulation';
import {
  buildAwards,
  generatePlayerLines,
  InjuryEvent,
  playoffSnapshot,
  ratingsWithInjuries,
  simulateInjuries,
  SoloDifficulty,
  SoloWeek,
} from './soloSeasonEngine';
import { buildFranchiseRookieClass, buildSoloTeamRoster, franchisePlayoffHomeField, isValidFranchisePlayoffField, FranchiseRookieProspect, franchiseSchedule, makeFranchiseOpponent, replaceFranchisePlayersWithRookies, SOLO_FRANCHISE_SAVE_KEYS } from './soloFranchiseEngine';
import { TeamTheme } from './teamTheme';
import { SOLO_TEAM_THEMES, soloTeamLogoUrl } from './soloUniverse';
import { LeagueMember, Player, TeamRatings } from './types';
import { ensureFranchiseDraftYear, FranchiseDraftPick, ownedFranchiseDraftRounds } from './franchiseDraftPicks';
import { FranchiseInteractionCenter } from './FranchiseInteractionCenter';
import { FranchiseCoachingPanel } from './FranchiseCoachingPanel';
import { hireFranchiseCoach } from './franchiseCoaching';
import { GmEventAlerts, type GmImportantEvent } from './GmEventAlerts';
import {
  createFranchiseInteractions,
  advanceFranchiseInteractionSeason,
  applyFranchiseOpportunities,
  ensureFranchiseWeek,
  isFranchiseInteractionState,
  respondToFranchiseScenario,
  resolveFranchiseWeek,
  ratingsWithFranchiseMorale,
  syncFranchiseInteractions,
  upgradeFranchisePlayer,
  type FranchiseInteractionState,
  type UpgradeFocus,
} from './franchiseInteractions';

type PlayoffResult = { round: string; opponent: string; you: number; them: number; won: boolean };
type CompletedSeason = { year: number; wins: number; losses: number; finish: string; champion: boolean; leaders: ReturnType<typeof buildAwards> };
type SeasonStage = 'regular' | 'playoffs' | 'finished' | 'draft';
type RookieProspect = FranchiseRookieProspect;
type Conference = 'AFC' | 'NFC';
type PlayoffSeed = { abbr: string; name: string; conference: Conference; seed: number; wins: number; losses: number; differential: number };
type PlayoffMatchup = { round: 'WILD CARD' | 'DIVISIONAL' | 'CONFERENCE CHAMPIONSHIP' | 'LEGACY BOWL'; opponentAbbr: string; opponentSeed: number };

type Props = {
  title: string;
  userTeam: TeamTheme;
  userLogoUrl?: string;
  userLocation?: string;
  roster: Player[];
  saveKey: string;
  onBack: () => void;
  opponentRosters?: Record<string, Player[]>;
  difficulty?: SoloDifficulty;
  myPlayerId?: string;
  myPlayerRole?: MyPlayerRole;
  myPlayerProgress?: Pick<Player,'ovr'|'speed'|'strength'|'awareness'>;
  onMyPlayerGame?: (fantasyScore: number, won: boolean,progress?:Player,careerKey?:string,opponentAbbr?:string) => void;
  careerStartYear?: number;
  onCareerSeasonYearChange?: (year:number)=>void;
  careerOffseason?: (year:number,wins:number,champion:boolean)=>React.ReactNode;
  careerTabbed?: boolean;
  careerPanel?: (context:CareerWeekContext)=>React.ReactNode;
  careerReady?: (key:string)=>boolean;
  careerBoost?: (key:string)=>number;
  onRosterChange?: (roster: Player[]) => void;
  gamePlan?: string;
  draftPickAssets?: FranchiseDraftPick[];
  onDraftPickAssetsChange?: (picks: FranchiseDraftPick[]) => void;
  onSeasonYearChange?: (year: number) => void;
  gmEvents?: GmImportantEvent[];
  gmAlertScopeKey?: string;
  onGmWeekChange?: (week: number, year: number) => void;
};

const EASTERN_CONFERENCE = new Set(SOLO_TEAM_THEMES.slice(0, 16).map(team => team.abbr));
const conferenceFor = (abbr: string): Conference => EASTERN_CONFERENCE.has(abbr) ? 'AFC' : 'NFC';
const stableNumber = (value: string) => Array.from(value).reduce((total, character) => Math.imul(total ^ character.charCodeAt(0), 16777619), 2166136261) >>> 0;
const pairWinner = (first: PlayoffSeed, second: PlayoffSeed, userAbbr: string) => first.abbr === userAbbr ? first : second.abbr === userAbbr ? second : first.seed < second.seed ? first : second;
const romanNumeral = (value: number) => {
  const numerals: Array<[number, string]> = [[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  let remaining = value;
  return numerals.map(([amount, numeral]) => {
    const count = Math.floor(remaining / amount);
    remaining %= amount;
    return numeral.repeat(count);
  }).join('');
};

export function applyFranchiseGamePlan(ratings: TeamRatings, gamePlan: string): TeamRatings {
  const adjust = (value: number, delta: number) => Math.max(60, Math.min(99, value + delta));
  const changes: Partial<Record<keyof TeamRatings, number>> = gamePlan === 'Attack through the air'
    ? { offense: 2, passing: 5, passProtection: 2, rushing: -2 }
    : gamePlan === 'Control the clock'
      ? { offense: 1, rushing: 5, runBlocking: 3, passing: -2 }
      : gamePlan === 'Bring heavy pressure'
        ? { defense: 2, passRush: 5, coverage: -2 }
        : gamePlan === 'Protect against big plays'
          ? { defense: 2, coverage: 5, passRush: -2 }
          : gamePlan === 'Play aggressive'
            ? { offense: 2, defense: -1, passing: 2, passRush: 3, coverage: -1 }
            : {};
  if (!Object.keys(changes).length) return ratings;
  const next = { ...ratings };
  const numericNext = next as unknown as Record<string, number>;
  for (const [key, delta] of Object.entries(changes) as Array<[keyof TeamRatings, number]>) {
    const value = ratings[key];
    if (typeof value === 'number') numericNext[key] = adjust(value, delta);
  }
  next.overall = Math.round((next.offense + next.defense) / 2);
  return next;
}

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

function restoreSeason(key: string) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || ![1, 2].includes(saved.version) || !['regular', 'playoffs', 'finished', 'draft'].includes(saved.stage)) return null;
    if (!Array.isArray(saved.weeks) || saved.weeks.length > 17 || saved.weeks.some((week: any) => !week?.game || !Number.isFinite(Number(week.game.homeScore)) || !Number.isFinite(Number(week.game.awayScore)) || !Array.isArray(week.playerLines))) return null;
    if (!Array.isArray(saved.playoffs) || saved.playoffs.length > 4 || !Array.isArray(saved.injuries)) return null;
    return saved;
  } catch {
    return null;
  }
}

export const FranchiseSeason: React.FC<Props> = ({
  title,
  userTeam,
  userLogoUrl,
  userLocation,
  roster,
  saveKey,
  onBack,
  opponentRosters,
  difficulty = 'pro',
  myPlayerId,
  myPlayerRole,
  myPlayerProgress,
  onMyPlayerGame,
  careerTabbed,careerPanel,careerReady,careerBoost,careerStartYear,careerOffseason,onCareerSeasonYearChange,
  onRosterChange,
  gamePlan = 'Balanced attack',
  draftPickAssets,
  onDraftPickAssetsChange,
  onSeasonYearChange,
  gmEvents,
  gmAlertScopeKey,
  onGmWeekChange,
}) => {
  const seasonKey = `${saveKey}:season`;
  const decisionMode = saveKey === SOLO_FRANCHISE_SAVE_KEYS.player ? 'player'
    : saveKey === SOLO_FRANCHISE_SAVE_KEYS.real ? 'real'
    : saveKey === SOLO_FRANCHISE_SAVE_KEYS.fantasy ? 'fantasy' : null;
  const savedSeason=useMemo(()=>restoreSeason(seasonKey),[seasonKey,careerStartYear,userTeam.abbr]);
  const restored=careerStartYear&&((savedSeason?.year||2026)!==careerStartYear||savedSeason?.teamAbbr&&savedSeason.teamAbbr!==userTeam.abbr)?null:savedSeason;
  const carriedRoster=careerStartYear&&savedSeason?.year===careerStartYear-1&&savedSeason?.teamAbbr===userTeam.abbr?savedSeason.roster:undefined;
  const savedRoster: Player[] = Array.isArray(restored?.roster)&&restored.roster.length?restored.roster:Array.isArray(carriedRoster)&&carriedRoster.length?carriedRoster:roster;
  // Older Fantasy saves could append rookies to the original draft roster on reload.
  const seedRosterRaw = decisionMode === 'fantasy' && savedRoster.length > roster.length
    ? replaceFranchisePlayersWithRookies(roster.map(player => savedRoster.find(saved => saved.id === player.id) ?? player), savedRoster.filter(player => player.id.startsWith('franchise-rookie-')))
    : savedRoster;
  const seedRoster=careerStartYear?seedRosterRaw.map(p=>p.id===myPlayerId?{...p,salary:roster.find(r=>r.id===myPlayerId)?.salary??p.salary,ratingSeason:careerStartYear}:p):seedRosterRaw;
  const restoredYear = Number.isInteger(restored?.year) && restored.year >= 2026 ? restored.year : careerStartYear||2026;
  const restoredClassIds = new Set(buildFranchiseRookieClass(restoredYear + 1).map(prospect => prospect.id));
  const restoredDraftIsCurrent = Array.isArray(restored?.draftedProspects)
    && restored.draftedProspects.every((prospect: RookieProspect) => restoredClassIds.has(prospect.id));
  const [stage, setStage] = useState<SeasonStage>(() => restored?.stage ?? 'regular');
  const [weeks, setWeeks] = useState<SoloWeek[]>(() => restored?.weeks ?? []);
  const [playoffs, setPlayoffs] = useState<PlayoffResult[]>(() => restored?.playoffs ?? []);
  const [completedSeasons, setCompletedSeasons] = useState<CompletedSeason[]>(() =>
    Array.isArray(restored?.completedSeasons) ? restored.completedSeasons.filter((season: CompletedSeason) =>
      season && Number.isInteger(season.year) && season.year < restoredYear && season.wins + season.losses === 17 &&
      typeof season.finish === 'string' && typeof season.champion === 'boolean' && Array.isArray(season.leaders) &&
      season.leaders.every(leader => leader && typeof leader.award === 'string' && typeof leader.winner === 'string'),
    ) : [],
  );
  const [injuries, setInjuries] = useState<InjuryEvent[]>(() => restored?.injuries ?? []);
  const [message, setMessage] = useState(() => restored?.message ?? 'Week 1 is ready.');
  const [draftRound, setDraftRound] = useState<number>(() => restoredDraftIsCurrent ? restored?.draftRound ?? 1 : 1);
  const [draftedProspects, setDraftedProspects] = useState<RookieProspect[]>(() => restoredDraftIsCurrent ? restored?.draftedProspects ?? [] : []);
  const [seasonRoster, setSeasonRoster] = useState<Player[]>(() => seedRoster);
  const [interactionState, setInteractionState] = useState<FranchiseInteractionState>(() => {
    const restoredInteractions = restored?.interactions;
    if (isFranchiseInteractionState(restoredInteractions)) return syncFranchiseInteractions({ ...restoredInteractions, season: restoredYear }, seedRoster);
    if (careerStartYear && savedSeason?.year === careerStartYear - 1 && savedSeason?.teamAbbr === userTeam.abbr && isFranchiseInteractionState(savedSeason?.interactions)) return advanceFranchiseInteractionSeason(savedSeason.interactions, seedRoster, careerStartYear, myPlayerId);
    return { ...createFranchiseInteractions(seedRoster, (restored?.weeks?.length ?? 0) + 1, myPlayerId, (restored?.stage ?? 'regular') === 'regular' && (restored?.weeks?.length ?? 0) < 17), season: restoredYear };
  });
  const [playoffField, setPlayoffField] = useState<PlayoffSeed[]>(() => isValidFranchisePlayoffField(restored?.playoffField) ? restored.playoffField : []);
  const [year, setYear] = useState<number>(restoredYear);
  const reportedCareerYear=useRef(restoredYear);
  const combineProspects = useMemo(() => buildFranchiseRookieClass(year + 1).map(p => ({ ...p, id: `franchise-rookie-${year + 1}-${p.id}` })), [year]);
  const [isSimulating, setIsSimulating] = useState(false);
  const simulationLock = useRef(false);
  const schedule = useMemo(() => {
    const base = franchiseSchedule(userTeam.abbr);
    const offset = ((year - 2026) * 7) % base.length;
    return [...base.slice(offset), ...base.slice(0, offset)];
  }, [userTeam.abbr, year]);
  useEffect(() => {
    // After the draft, the saved season owns the Fantasy roster and its cuts.
    if (decisionMode === 'fantasy') return;
    setSeasonRoster(current => {
      const rookies = current.filter(player => player.id.startsWith('franchise-rookie-'));
      if(careerPanel&&rookies.length)return current.length===roster.length?current:replaceFranchisePlayersWithRookies(roster.map(p=>current.find(c=>c.id===p.id)||p),rookies);
      const next = gmEvents !== undefined ? roster : [...roster, ...rookies.filter(rookie => !roster.some(player => player.id === rookie.id))];
      const sameMembers=next.length===current.length&&next.every(player=>current.some(saved=>saved.id===player.id));
      return (careerPanel?sameMembers:JSON.stringify(next.map(player => player.id)) === JSON.stringify(current.map(player => player.id))) ? current : next;
    });
  }, [decisionMode, roster]);
  const livingCareer=Boolean(careerPanel);
  const activeRoster = useMemo(()=>{const roster=mergeMyPlayerProgress(seasonRoster,myPlayerId,myPlayerProgress);return livingCareer?syncMyPlayerRole(roster,myPlayerId,myPlayerRole):roster;},[seasonRoster,myPlayerId,myPlayerProgress,myPlayerRole,livingCareer]);
  const gmAlertsEnabled = gmEvents !== undefined;
  useEffect(() => {
    onGmWeekChange?.(stage === 'regular' ? weeks.length + 1 : 18, year);
  }, [onGmWeekChange, stage, weeks.length, year]);
  useEffect(() => {
    if (gmAlertsEnabled) setInteractionState(current => syncFranchiseInteractions(current, activeRoster));
  }, [gmAlertsEnabled, activeRoster]);
  useSoloRecords(activeRoster,weeks,interactionState,year);
  const ratings = useMemo(() => ratingsWithFranchiseMorale(calculateTeamRatings(activeRoster), interactionState, activeRoster), [activeRoster, interactionState]);
  const wins = weeks.filter(week => week.won).length;
  const losses = weeks.length - wins;
  const finalPointDifferential = weeks.reduce((total, week) => total + (
    week.game.homeMemberId === 'franchise-user'
      ? week.game.homeScore - week.game.awayScore
      : week.game.awayScore - week.game.homeScore
  ), 0);
  const finalPlayoffOdds = weeks.length === 17
    ? (wins > 9 || (wins === 9 && finalPointDifferential >= 0) ? 100 : 0)
    : weeks.at(-1)?.playoffOdds ?? 50;
  const activeInjuries = injuries.filter(injury => injury.weeks > 0);
  const currentOpponent = schedule[Math.min(weeks.length, schedule.length - 1)];
  const allLines = weeks.flatMap(week => week.playerLines ?? []);
  const awards = useMemo(() => buildAwards(allLines), [weeks]);
  const ownedDraftRounds = useMemo(() => draftPickAssets === undefined
    ? [1, 2, 3, 4, 5, 6, 7]
    : ownedFranchiseDraftRounds(draftPickAssets, userTeam.abbr, year + 1), [draftPickAssets, userTeam.abbr, year]);

  useEffect(() => {
    if (!onDraftPickAssetsChange || draftPickAssets === undefined) return;
    const next = ensureFranchiseDraftYear(draftPickAssets, year + 1, SOLO_TEAM_THEMES.map(team => team.abbr));
    if (next.length !== draftPickAssets.length) onDraftPickAssetsChange(next);
  }, [draftPickAssets, onDraftPickAssetsChange, year]);

  useEffect(() => {
    try {
      localStorage.setItem(seasonKey, JSON.stringify({ version: 2, teamAbbr:userTeam.abbr, stage, weeks, playoffs, completedSeasons, injuries, message, draftRound, draftedProspects, roster: seasonRoster, playoffField, year, interactions: interactionState }));
    } catch (error) {
      console.warn('Unable to save franchise season', error);
    }
  }, [seasonKey, stage, weeks, playoffs, completedSeasons, injuries, message, draftRound, draftedProspects, seasonRoster, playoffField, year, interactionState]);

  useEffect(() => {
    const applyMoment = (event: Event) => {
      const detail = (event as CustomEvent<{seasonKey:string;week:number}>).detail;
      if (detail?.seasonKey !== seasonKey || detail.week !== weeks.length) return;
      const saved = restoreSeason(seasonKey);
      if (!saved || saved.weeks.length !== detail.week || saved.year !== year || saved.teamAbbr !== userTeam.abbr) return;
      setWeeks(saved.weeks);
      setMessage(saved.message || 'Playable moment completed.');
      if (isFranchiseInteractionState(saved.interactions)) setInteractionState(saved.interactions);
    };
    window.addEventListener('bk-play-moment-applied', applyMoment);
    return () => window.removeEventListener('bk-play-moment-applied', applyMoment);
  }, [seasonKey, weeks.length, year, userTeam.abbr]);

  useEffect(()=>{if(reportedCareerYear.current!==year){reportedCareerYear.current=year;onCareerSeasonYearChange?.(year);}},[year,onCareerSeasonYearChange]);

  const careerKey=`${year}:${stage==='playoffs'?'playoffs':'regular'}:${stage==='playoffs'?playoffs.length+1:weeks.length+1}`;
  const careerBlocked=Boolean(careerReady&&!careerReady(careerKey));
  const rosterFor = (team: TeamTheme) => opponentRosters?.[team.abbr] ?? buildSoloTeamRoster(team.abbr);
  const unlockSimulation = () => window.setTimeout(() => {
    simulationLock.current = false;
    setIsSimulating(false);
  }, 400);

  const generateMyPlayerLines=(roster:Player[],game:Parameters<typeof generatePlayerLines>[1],home:boolean,week:number)=>{
    const opportunity=myPlayerStatOpportunity(roster,myPlayerId,myPlayerRole,week);
    return generatePlayerLines(opportunity.roster,game,home,week,opportunity.focusPlayerId);
  };
  const playWeek = () => {
    const weekNumber = weeks.length + 1;
    if (weekNumber > 17 || simulationLock.current || interactionState.pendingScenario || careerBlocked) return;
    simulationLock.current = true;
    setIsSimulating(true);
    try {
    const opponentTeam = schedule[weekNumber - 1];
    const opponent = makeFranchiseOpponent(opponentTeam, rosterFor(opponentTeam), difficulty as SoloDifficulty, weekNumber);
    const myRatings = applyFranchiseGamePlan(ratingsWithFranchiseMorale(ratingsWithInjuries(activeRoster, activeInjuries), interactionState, activeRoster), gamePlan);
    const me: LeagueMember = {
      id: 'franchise-user',
      userId: 'franchise-user',
      userName: userTeam.name,
      isCommissioner: true,
      status: 'ready',
      roster: activeRoster,
      teamRatings: applyCareerRatings(myRatings,careerBoost?.(careerKey)),
    };
    const userHome = weekNumber % 2 === 1;
    const game = userHome ? simulateGame(weekNumber, me, opponent) : simulateGame(weekNumber, opponent, me);
    const won = game.winnerId === 'franchise-user';
    const nextWins = wins + (won ? 1 : 0);
    const nextLosses = losses + (won ? 0 : 1);
    const snapshot = playoffSnapshot(nextWins, nextLosses, weekNumber);
    const newInjuries = simulateInjuries(activeRoster, weekNumber, 'normal', activeInjuries);
    const playerLines = applyFranchiseOpportunities(interactionState, activeRoster, generateMyPlayerLines(activeRoster,game,userHome,weekNumber), weekNumber);
    const interactionOutcome = resolveFranchiseWeek(interactionState, activeRoster, playerLines, weekNumber, newInjuries, won);
    const nextInteractions = weekNumber < 17
      ? ensureFranchiseWeek(interactionOutcome.state, interactionOutcome.roster, weekNumber + 1, myPlayerId)
      : interactionOutcome.state;
    setInteractionState(nextInteractions);
    setSeasonRoster(interactionOutcome.roster);
    onRosterChange?.(interactionOutcome.roster);
    setWeeks(previous => [...previous, {
      week: weekNumber,
      opponent: opponentTeam.name,
      game,
      won,
      playerLines,
      injuries: newInjuries,
      playoffSeed: snapshot.seed,
      playoffOdds: snapshot.odds,
      record: `${nextWins}-${nextLosses}`,
    }]);
    setInjuries(previous => [...previous.map(injury => ({ ...injury, weeks: Math.max(0, injury.weeks - 1) })), ...newInjuries]);
    const myLine = myPlayerId ? playerLines.find(line => line.playerId === myPlayerId) : null;
    if (myPlayerId && onMyPlayerGame) onMyPlayerGame(myLine?.fantasyScore ?? 2, won,interactionOutcome.roster.find(player=>player.id===myPlayerId),careerKey,currentOpponent.abbr);
    setMessage(newInjuries.length
      ? `${newInjuries[0].playerName} suffered a ${newInjuries[0].severity.toLowerCase()} injury.`
      : `${won ? 'WIN' : 'LOSS'} — ${nextWins}-${nextLosses}`);
    } finally {
      unlockSimulation();
    }
  };

  const enterPlayoffs = () => {
    const differential = weeks.reduce((total, week) => total + (
      week.game.homeMemberId === 'franchise-user'
        ? week.game.homeScore - week.game.awayScore
        : week.game.awayScore - week.game.homeScore
    ), 0);
    const field = buildFranchisePlayoffField(userTeam, wins, differential, team => calculateTeamRatings(rosterFor(team)).overall, year);
    setPlayoffField(field);
    const userSeed = field.find(team => team.abbr === userTeam.abbr);
    if (!userSeed) {
      setStage('finished');
      setMessage(`Season complete at ${wins}-${losses}. You missed the playoffs.`);
      return;
    }
    if (playoffs.some(game => !game.won) || playoffs.length >= buildFranchisePlayoffPath(field, userTeam.abbr).length) {
      setStage('finished');
      setMessage('Saved postseason results restored. Your season is complete.');
      return;
    }
    setStage('playoffs');
    setMessage(userSeed.seed === 1 ? `#1 seed clinched at ${wins}-${losses}. You earned a Wild Card bye.` : `#${userSeed.seed} seed clinched at ${wins}-${losses}.`);
  };

  const playoffPath = useMemo(() => buildFranchisePlayoffPath(playoffField, userTeam.abbr), [playoffField, userTeam.abbr]);
  const nextPlayoffMatchup = playoffPath[playoffs.length] ?? null;
  const round = nextPlayoffMatchup?.round ?? null;

  const playRound = () => {
    if (!round || simulationLock.current || careerBlocked) return;
    simulationLock.current = true;
    setIsSimulating(true);
    try {
    const opponentTeam = SOLO_TEAM_THEMES.find(team => team.abbr === nextPlayoffMatchup?.opponentAbbr);
    if (!opponentTeam) return;
    const opponent = makeFranchiseOpponent(opponentTeam, rosterFor(opponentTeam), difficulty as SoloDifficulty, `playoff-${playoffs.length}`);
    const me: LeagueMember = {
      id: 'franchise-user',
      userId: 'franchise-user',
      userName: userTeam.name,
      isCommissioner: true,
      status: 'ready',
      roster: activeRoster,
      teamRatings: applyCareerRatings(applyFranchiseGamePlan(ratingsWithFranchiseMorale(ratingsWithInjuries(activeRoster, activeInjuries), interactionState, activeRoster), gamePlan),careerBoost?.(careerKey)),
    };
    const userHome = franchisePlayoffHomeField(playoffField.find(team => team.abbr === userTeam.abbr)?.seed ?? 7, nextPlayoffMatchup!.opponentSeed, round, playoffs.length);
    const game = userHome ? simulateGame(18 + playoffs.length, me, opponent) : simulateGame(18 + playoffs.length, opponent, me);
    const you = userHome ? game.homeScore : game.awayScore;
    const them = userHome ? game.awayScore : game.homeScore;
    const won = game.winnerId === 'franchise-user';
    const playerLines = applyFranchiseOpportunities(interactionState, activeRoster, generateMyPlayerLines(activeRoster,game,userHome,18+playoffs.length), 18 + playoffs.length);
    const interactionOutcome = resolveFranchiseWeek(interactionState, activeRoster, playerLines, 18 + playoffs.length, [], won);
    setInteractionState(interactionOutcome.state);
    setSeasonRoster(interactionOutcome.roster);
    onRosterChange?.(interactionOutcome.roster);
    if (myPlayerId && onMyPlayerGame) {
      const myLine = playerLines.find(line => line.playerId === myPlayerId);
      onMyPlayerGame(myLine?.fantasyScore ?? 3, won,interactionOutcome.roster.find(player=>player.id===myPlayerId),careerKey,nextPlayoffMatchup?.opponentAbbr);
    }
    const next = [...playoffs, { round, opponent: opponentTeam.name, you, them, won }];
    setPlayoffs(next);
    setInjuries(previous => previous.map(injury => ({ ...injury, weeks: Math.max(0, injury.weeks - 1) })));
    if (!won) {
      setStage('finished');
      setMessage(`${round}: ${you}-${them}. Your run ends here.`);
    } else if (round === 'LEGACY BOWL') {
      setStage('finished');
      setMessage(`WORLD CHAMPION — ${userTeam.name} won Legacy Bowl ${romanNumeral(1 + year - 2026)} ${you}-${them}.`);
    } else {
      setMessage(`${round} WIN ${you}-${them}. Keep going.`);
    }
    } finally {
      unlockSimulation();
    }
  };

  const resetSeason = () => {
    if (simulationLock.current || (weeks.length > 0 && !window.confirm(`Restart the ${year} season? This clears its games and playoff results.`))) return;
    setStage('regular');
    setWeeks([]);
    setPlayoffs([]);
    setInjuries([]);
    setMessage('Week 1 is ready.');
    setPlayoffField([]);
    setInteractionState({ ...createFranchiseInteractions(roster, 1, myPlayerId), season: year });
  };

  const startDraft = () => {
    if (!ownedDraftRounds.length) {
      finishDraft([]);
      return;
    }
    setDraftRound(ownedDraftRounds[0]);
    setDraftedProspects([]);
    setStage('draft');
    setMessage(`Your scouts are ready. You own ${ownedDraftRounds.length} pick${ownedDraftRounds.length === 1 ? '' : 's'} in this draft.`);
  };

  const finishDraft = (selected: RookieProspect[]) => {
    const nextYear = year + 1;
    const rookies = selected.map((player, index) => rookieToPlayer(player, userTeam, ownedDraftRounds[index] ?? index + 1, nextYear));
    const nextRoster = replaceFranchisePlayersWithRookies(seasonRoster, rookies);
    if (weeks.length === 17) {
      const lastRound = playoffs.at(-1);
      const champion = lastRound?.round === 'LEGACY BOWL' && lastRound.won;
      const finish = champion ? 'Legacy Bowl champion' : lastRound ? `${lastRound.round} · ${lastRound.you}–${lastRound.them} vs ${lastRound.opponent}` : 'Missed the playoffs';
      setCompletedSeasons(current => [{ year, wins, losses, finish, champion, leaders: awards }, ...current.filter(season => season.year !== year)]);
    }
    setSeasonRoster(nextRoster);
    onRosterChange?.(nextRoster);
    setWeeks([]);
    setPlayoffs([]);
    setInjuries([]);
    setPlayoffField([]);
    setYear(nextYear);
    setInteractionState(advanceFranchiseInteractionSeason(interactionState, nextRoster, nextYear, myPlayerId));
    onSeasonYearChange?.(nextYear);
    if (draftPickAssets !== undefined) onDraftPickAssetsChange?.(ensureFranchiseDraftYear(draftPickAssets, nextYear + 1, SOLO_TEAM_THEMES.map(team => team.abbr)));
    setStage('regular');
    setDraftRound(1);
    setMessage(selected.length
      ? `Draft complete — ${selected.map(player => player.name).join(', ')} join your franchise. The ${nextYear} season is ready.`
      : `You did not own a pick in the ${nextYear} draft. The ${nextYear} season is ready.`);
  };

  const selectProspect = (prospect: RookieProspect) => {
    const next = [...draftedProspects, prospect];
    setDraftedProspects(next);
    const pickIndex = draftedProspects.length;
    if (pickIndex >= ownedDraftRounds.length - 1) {
      finishDraft(next);
      return;
    }
    setDraftRound(ownedDraftRounds[pickIndex + 1]);
    setMessage(`${prospect.name} is the pick. CPU teams simulated forward to your next selection.`);
  };

  const hireCoach = (id: string) => {
    if (simulationLock.current || isSimulating || stage !== 'regular' || weeks.length >= 17 || myPlayerId) return;
    setInteractionState(current => {
      const coaching = hireFranchiseCoach(current.coaching, id, year, weeks.length + 1);
      return coaching ? { ...current, coaching } : current;
    });
  };
  const respondToScenario = (choiceId: string) => {
    setInteractionState(current => respondToFranchiseScenario(current, choiceId, activeRoster));
  };
  const applyUpgrade = (playerId: string, focus: UpgradeFocus) => {
    const outcome = upgradeFranchisePlayer(interactionState, activeRoster, playerId, focus);
    setInteractionState(outcome.state);
    setSeasonRoster(outcome.roster);
    onRosterChange?.(outcome.roster);
  };
  const readAllNotifications = () => setInteractionState(current => ({
    ...current,
    notifications: current.notifications.map(notification => ({ ...notification, read: true })),
  }));

  const gmDecisionEvents: GmImportantEvent[] = [...(gmEvents ?? [])];
  const pendingMeeting = interactionState.pendingScenario;
  if (pendingMeeting && activeRoster.some(player => player.id === pendingMeeting.playerId)) {
    const player = activeRoster.find(item => item.id === pendingMeeting.playerId)!;
    gmDecisionEvents.push({
      id: `meeting:${pendingMeeting.id}`,
      scene: GM_MEETING_SCENES[pendingMeeting.kind],
      eyebrow: `${pendingMeeting.relatedTo ? 'Follow-up' : 'Player meeting'} · Week ${pendingMeeting.week}`,
      tone: pendingMeeting.kind === 'breakout' || pendingMeeting.kind === 'mentor' ? 'development' : 'relationship',
      people: [{ player, label: `${player.position} · ${player.ovr} OVR` }],
      facts: [{ label: 'Trust', value: `${interactionState.relationships?.[player.id]?.trust ?? 65}/100` }, { label: 'Morale', value: `${interactionState.development[player.id]?.morale ?? 75}/99` }, ...(pendingMeeting.goal ? [{ label: 'This week’s goal', value: pendingMeeting.goal.description }] : [])],
      title: pendingMeeting.title,
      detail: `${pendingMeeting.message}\n\n${player.name} · ${player.position} · ${player.ovr} OVR · Morale ${interactionState.development[player.id]?.morale ?? 75}`,
      choices: pendingMeeting.choices.map(choice => ({ ...choice, onSelect: () => respondToScenario(choice.id) })),
    });
  }
  for (const notice of interactionState.notifications) {
    if (notice.read || !(notice.kind === 'injury' || (notice.kind === 'morale' && notice.id.startsWith('promise-')))) continue;
    gmDecisionEvents.push({
      id: `notice:${notice.id}`,
      scene: notice.kind === 'injury' ? 'medical' : 'trust',
      eyebrow: `${notice.kind === 'injury' ? 'Medical update' : 'Locker room update'} · Week ${notice.week}`,
      title: notice.title,
      tone: notice.kind === 'injury' ? 'injury' : 'relationship',
      detail: notice.body,
      choices: [{ id: 'acknowledge', label: 'Acknowledge update', detail: 'Keep this report in your team inbox.', onSelect: () => setInteractionState(current => ({ ...current, notifications: current.notifications.map(item => item.id === notice.id ? { ...item, read: true } : item) })) }],
    });
  }

  useEffect(() => {
    if (stage !== 'draft') return;
    if (draftedProspects.length >= ownedDraftRounds.length) {
      finishDraft(draftedProspects.slice(0, ownedDraftRounds.length));
      return;
    }
    const nextOwnedRound = ownedDraftRounds[draftedProspects.length];
    if (nextOwnedRound !== undefined && draftRound !== nextOwnedRound) setDraftRound(nextOwnedRound);
  }, [stage, draftedProspects.length, ownedDraftRounds.length]);

  return (
    <BroadcastStage scene="field" page="season" quiet={true} className="min-h-[100dvh] bg-transparent px-4 pb-10 pt-4 text-white sm:px-8">
      <div className="mx-auto max-w-6xl" data-bk-moment-season={careerPanel ? undefined : seasonKey} data-bk-moment-user="franchise-user" data-bk-moment-year={year}>
        <CareerSection tab="career"><div className="mb-4 flex items-center justify-between gap-3">
          <button type="button" onClick={onBack} className="grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#111]" aria-label="Back to Solo Franchise Hub">
            <ArrowLeft size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[10px] font-black tracking-[.24em] text-[var(--bk-team-accent)]">{title}</div>
            <div className="truncate text-xl font-black">{userTeam.name} · {year}</div>{userLocation ? <div className="truncate text-[10px] font-bold text-zinc-500">{userLocation}</div> : null}
          </div>
          <button type="button" onClick={resetSeason} disabled={Boolean(careerOffseason)} title={careerOffseason?'Career progress is permanent. Use New Player to start over.':undefined} className="disabled:opacity-30 grid h-11 w-11 place-items-center rounded-full border border-white/10 bg-[#111]" aria-label="Restart season">
            <RotateCcw size={18} />
          </button>
        </div>

        <FranchiseCombine prospects={combineProspects} roster={activeRoster} context={`${seasonKey}:${userTeam.abbr}:combine:${year + 1}`} year={year + 1} />
        {message ? <div className="mb-4 rounded-2xl border border-[var(--bk-team-accent)]/25 bg-[var(--bk-team-accent)]/10 px-4 py-3 text-sm font-bold text-[var(--bk-team-accent)]">{message}</div> : null}

        </CareerSection>{careerPanel&&((stage==='regular'&&weeks.length<17)||(stage==='playoffs'&&round))?careerPanel({key:careerKey,label:stage==='playoffs'?String(round):`Week ${weeks.length+1}`,week:stage==='playoffs'?18+playoffs.length:weeks.length+1,opponentAbbr:stage==='playoffs'?nextPlayoffMatchup?.opponentAbbr:currentOpponent.abbr,opponent:stage==='playoffs'?(SOLO_TEAM_THEMES.find(t=>t.abbr===nextPlayoffMatchup?.opponentAbbr)?.name||'Playoff opponent'):currentOpponent.name}):null}
        {careerTabbed&&<CareerSection tab="story">{(!careerBlocked||stage==='finished'||stage==='draft'||(stage==='regular'&&weeks.length>=17)||(stage==='playoffs'&&!round))&&<div className="career-scene"><h3>{stage==='finished'?'Season complete':stage==='regular'?`Week ${Math.min(weeks.length+1,17)} · Game day`:'Playoff game day'}</h3><p>Your next team game, conversations and season results are in the Career tab.</p><CareerTabLink tab="career">CONTINUE TO CAREER</CareerTabLink></div>}</CareerSection>}
        {gmAlertsEnabled && <GmEventAlerts scopeKey={`${gmAlertScopeKey ?? `${saveKey}:${userTeam.abbr}`}:${year}`} events={gmDecisionEvents} />}
        <CareerSection tab="career">
          {decisionMode && ((stage === 'regular' && weeks.length < 17) || (stage === 'playoffs' && round)) && (
            <SoloCareerDecision key={careerKey} mode={decisionMode} timing={{ season: year, week: weeks.length + 1 }} />
          )}
          {!myPlayerId && !livingCareer && (stage === 'regular' || stage === 'playoffs' || stage === 'finished') && <FranchiseCoachingPanel value={interactionState.coaching} year={year} week={stage === 'regular' ? weeks.length + 1 : 18} disabled={isSimulating || stage !== 'regular'} onHire={hireCoach} />}
          {stage === 'regular' || stage === 'playoffs' ? <FranchiseInteractionCenter state={interactionState} roster={activeRoster} onRespond={respondToScenario} onUpgrade={applyUpgrade} onReadAll={readAllNotifications} fullScreenDecisions={gmAlertsEnabled} /> : null}

        {stage === 'regular' ? (
          <div className="grid gap-5 lg:grid-cols-[1.35fr_.65fr]">
            <div>
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <SeasonStat label="WEEK" value={`${Math.min(weeks.length + 1, 17)}/17`} />
                <SeasonStat label="RECORD" value={`${wins}-${losses}`} />
                <SeasonStat label={weeks.length === 17 ? 'PLAYOFF STATUS' : 'SEED'} value={weeks.length === 17 ? 'SELECTION' : `#${weeks.at(-1)?.playoffSeed ?? '—'}`} />
                <SeasonStat label="PLAYOFF ODDS" value={weeks.length === 17 ? 'PENDING' : `${finalPlayoffOdds}%`} />
                <SeasonStat label="TEAM OVR" value={`${ratings.overall}`} />
              </div>

              {weeks.length < 17 ? (
                <div className="rounded-[2rem] border border-white/10 bg-[#10151d]/95 p-5 sm:p-7">
                  <div className="text-[10px] font-black tracking-[.25em] text-[var(--bk-team-accent)]">WEEK {weeks.length + 1} • GAMEDAY</div>
                  <div className="mt-1 text-[9px] font-black uppercase tracking-wider text-zinc-500">Game plan: {gamePlan}</div>
                  <div className="mt-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
                    <TeamMatchup team={userTeam} label={`${ratings.overall} OVR`} logoUrl={userLogoUrl} />
                    <div className="text-2xl font-black text-zinc-600">VS</div>
                    <TeamMatchup team={currentOpponent} label="CPU" />
                  </div>
                  <button type="button" onClick={playWeek} disabled={isSimulating || Boolean(interactionState.pendingScenario) || careerBlocked} aria-busy={isSimulating} className="mt-6 w-full rounded-2xl bg-[var(--bk-team-accent)] py-4 text-lg font-black text-[var(--bk-on-accent)] disabled:cursor-wait disabled:opacity-60">
                    <Play className="mr-2 inline" size={20} /> {isSimulating ? 'SIMULATING…' : careerBlocked?'COMPLETE YOUR CAREER WEEK':interactionState.pendingScenario ? 'RESPOND TO TEAM FIRST' : `${careerPanel?'RESOLVE':'SIMULATE'} WEEK ${weeks.length + 1}`}
                  </button>
                </div>
              ) : (
                <button type="button" onClick={enterPlayoffs} className="w-full rounded-2xl bg-[var(--bk-team-accent)] py-5 text-lg font-black text-[var(--bk-on-accent)]">
                  SELECTION SUNDAY <ChevronRight className="inline" />
                </button>
              )}

              <div className="mt-6">
                <h3 className="mb-3 text-xl font-black">SEASON LOG</h3>
                <div className="space-y-2">
                  {[...weeks].reverse().map(week => {
                    const home = week.game.homeMemberId === 'franchise-user';
                    const you = home ? week.game.homeScore : week.game.awayScore;
                    const them = home ? week.game.awayScore : week.game.homeScore;
                    return (
                      <div key={week.week} className="grid grid-cols-[auto_1fr_auto] gap-3 rounded-2xl border border-white/10 bg-[#111] p-4 text-sm">
                        <b className={week.won ? 'text-green-400' : 'text-red-400'}>{week.won ? 'W' : 'L'}</b>
                        <span className="min-w-0 truncate"><b>WEEK {week.week}</b> vs {week.opponent}</span>
                        <b>{you}-{them}</b>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <aside className="space-y-3">
              <SeasonPanel title="INJURY REPORT">
                {activeInjuries.length ? activeInjuries.map(injury => (
                  <div key={injury.playerId} className="border-b border-white/5 py-2 text-sm">
                    <b>{injury.playerName}</b>
                    <div className="text-xs text-zinc-500">{injury.position} • {injury.weeks} week(s)</div>
                  </div>
                )) : <p className="text-sm text-zinc-500">Healthy roster.</p>}
              </SeasonPanel>
              <SeasonPanel title="TEAM LEADERS">
                {awards.slice(0, 3).map(award => (
                  <div key={award.award} className="border-b border-white/5 py-2">
                    <div className="text-[9px] font-black tracking-wider text-zinc-500">{award.award}</div>
                    <b>{award.winner}</b>
                  </div>
                ))}
              </SeasonPanel>
            </aside>
          </div>
        ) : null}

        {stage === 'playoffs' ? (
          <div className="rounded-[2rem] border border-white/10 bg-[#10151d] p-5 text-center sm:p-8">
            {gmAlertsEnabled ? <GmArtwork scene="playoffs" /> : <SectionArtwork kind={decisionMode === 'fantasy' ? "soloPlayoffs" : "trophy"} compact eyebrow="The postseason"/>}
            <Trophy className="mx-auto text-[var(--bk-team-accent)]" size={58} />
            <h3 className="mt-3 text-4xl font-black">BK LEAGUE PLAYOFFS</h3>
            <div className="mt-6 grid gap-2 sm:grid-cols-4">
              {['WILD CARD', 'DIVISIONAL', 'CONFERENCE CHAMPIONSHIP', 'LEGACY BOWL'].map(label => {
                const result = playoffs.find(game => game.round === label);
                const scheduled = playoffPath.find(game => game.round === label);
                const bye = label === 'WILD CARD' && playoffField.find(team => team.abbr === userTeam.abbr)?.seed === 1;
                const opponent = scheduled ? SOLO_TEAM_THEMES.find(team => team.abbr === scheduled.opponentAbbr) : null;
                return <div key={label} className="rounded-2xl border border-white/10 bg-black/20 p-3 text-left"><div className="text-[9px] font-black text-[var(--bk-team-accent)]">{label === 'CONFERENCE CHAMPIONSHIP' ? 'CONFERENCE' : label}</div><div className="mt-2 font-black">{bye ? 'FIRST-ROUND BYE' : result ? `${result.won ? 'WIN' : 'LOSS'} ${result.you}-${result.them}` : scheduled ? `VS #${scheduled.opponentSeed}` : 'TBD'}</div>{result ? <div className="truncate text-xs text-zinc-500">{result.opponent}</div> : opponent ? <div className="truncate text-xs text-zinc-500">{opponent.name}</div> : null}</div>;
              })}
            </div>
            {!round && <div className="mt-5 rounded-2xl border border-amber-400/30 bg-amber-400/5 p-4" role="status"><p className="text-sm leading-6 text-zinc-300">Your saved playoff bracket is incomplete. Rebuild it from your season record to continue. Completed games and player progress stay saved.</p><button type="button" onClick={enterPlayoffs} className="mt-3 min-h-12 rounded-xl bg-[var(--bk-team-accent)] px-5 py-3 font-black text-[var(--bk-on-accent)]">REBUILD PLAYOFF BRACKET</button></div>}
            {round ? <button type="button" onClick={playRound} disabled={isSimulating || careerBlocked} aria-busy={isSimulating} className="mt-6 w-full rounded-2xl bg-[var(--bk-team-accent)] py-4 text-lg font-black text-[var(--bk-on-accent)] disabled:cursor-wait disabled:opacity-60">{isSimulating ? 'SIMULATING…' : careerBlocked?'COMPLETE YOUR CAREER WEEK':`PLAY ${round}`}</button> : null}
          </div>
        ) : null}

        {stage === 'finished' ? (careerOffseason?careerOffseason(year,wins,message.includes('WORLD CHAMPION')):
          <div className="rounded-[2rem] border border-[var(--bk-team-accent)]/30 bg-[#10151d] p-7 text-center">
            {gmAlertsEnabled ? <GmArtwork scene={message.includes('WORLD CHAMPION') ? 'champion' : 'review'} /> : <SectionArtwork kind="trophy" compact eyebrow="Your season legacy"/>}
            <Trophy className="mx-auto text-[var(--bk-team-accent)]" size={64} />
            <h3 className="mt-4 text-4xl font-black">{message.includes('WORLD CHAMPION') ? 'LEGACY BOWL CHAMPION' : 'SEASON COMPLETE'}</h3>
            <p className="mx-auto mt-3 max-w-xl text-zinc-400">{message}</p>
            <button type="button" onClick={startDraft} className="mt-6 rounded-2xl bg-[var(--bk-team-accent)] px-6 py-4 font-black text-[var(--bk-on-accent)]">ENTER OFFSEASON DRAFT</button>
          </div>
        ) : null}

        {stage === 'draft' ? <>{gmAlertsEnabled && <GmArtwork scene="draft" />}{decisionMode === 'fantasy' && <SectionArtwork kind="draftNight" compact eyebrow="Offseason rookie draft" />}<OffseasonDraft year={year + 1} round={draftRound} wins={wins} selected={draftedProspects} ownedRounds={ownedDraftRounds} onSelect={selectProspect} /></> : null}
        {completedSeasons.length > 0 && <details className="mt-5 rounded-2xl border border-white/10 bg-[#10151d] px-4">
          <summary className="min-h-12 cursor-pointer py-3.5 font-black">Season history</summary>
          <ul className="space-y-3 pb-4">
            {completedSeasons.map(season => <li key={season.year} className="rounded-xl border border-white/10 p-3">
              <strong className="text-sm">{season.year} · {season.wins}–{season.losses}</strong>
              <p className={`mt-1 text-sm ${season.champion ? 'text-[var(--bk-team-accent)]' : 'text-zinc-300'}`}>{season.finish}</p>
              <dl className="mt-2 space-y-1 text-xs text-zinc-300">
                {season.leaders.map(leader => <div key={leader.award} className="flex flex-wrap gap-x-2"><dt>{leader.award}</dt><dd className="font-bold text-white">{leader.winner}</dd></div>)}
              </dl>
            </li>)}
          </ul>
        </details>}
      </CareerSection></div>
    </BroadcastStage>
  );
};

const TeamMatchup = ({ team, label, logoUrl }: { team: TeamTheme; label: string; logoUrl?: string }) => (
  <div className="min-w-0">
    <img src={logoUrl ?? soloTeamLogoUrl(team.abbr)} alt="" aria-hidden="true" className="mx-auto h-14 w-14 rounded-2xl bg-white object-contain p-1 sm:h-20 sm:w-20" />
    <div className="mt-2 text-lg font-black leading-tight sm:text-2xl">{team.name}</div>
    <div className="text-xs font-bold text-zinc-500">{label}</div>
  </div>
);

const SeasonStat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-2xl border border-white/10 bg-[#111] p-3">
    <div className="text-[9px] font-black tracking-widest text-zinc-500">{label}</div>
    <div className="mt-1 text-xl font-black">{value}</div>
  </div>
);

const SeasonPanel = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="rounded-2xl border border-white/10 bg-[#111] p-4">
    <h4 className="mb-3 text-xs font-black tracking-widest text-[var(--bk-team-accent)]">{title}</h4>
    {children}
  </div>
);

const rookieToPlayer = (prospect: RookieProspect, team: TeamTheme, round: number, year: number): Player => {
  const overall = Math.max(68, Math.min(84, prospect.grade - 10));
  return {
    id: `franchise-rookie-${year}-${prospect.id}`,
    playerId: `franchise-rookie-${year}-${prospect.id}`,
    teamId: team.abbr,
    team: team.abbr,
    teamAbbreviation: team.abbr,
    teamCity: team.name.split(' ').slice(0, -1).join(' '),
    teamName: team.name,
    name: prospect.name,
    fullName: prospect.name,
    position: prospect.position as Player['position'],
    age: 22,
    experience: 0,
    starter: false,
    active: true,
    ovr: overall,
    overall: overall,
    overallRating: overall,
    ratingSource: 'Ball Knower Rookie Draft',
    ratingSeason: year,
    salary: Number(Math.max(.9, 5.8 - round * .7).toFixed(1)),
    salaryType: 'estimated',
    archetype: `${prospect.school} rookie`,
    attributes: { athleticism: overall, footballIQ: Math.max(64, overall - 3) },
  };
};

const rookieArtPlayer = (prospect:RookieProspect, year:number) => ({
  id:`franchise-rookie-${year}-${prospect.id}`,
  name:prospect.name,
  position:prospect.position,
  team:'FA',
  teamName:'Ball Knower Draft Class',
  age:22,
});

const OffseasonDraft = ({ year, round, wins, selected, ownedRounds, onSelect }: { year: number; round: number; wins: number; selected: RookieProspect[]; ownedRounds: number[]; onSelect: (prospect: RookieProspect) => void }) => {
  const draftSlot = Math.max(1, Math.min(32, 4 + wins * 2));
  const available = buildFranchiseRookieClass(year).filter(prospect => !selected.some(player => player.id === prospect.id));
  const cpuBefore = Math.max(0, draftSlot - 1);
  return <div className="grid gap-4 lg:grid-cols-[1fr_19rem]"><section className="rounded-[2rem] border border-[var(--bk-team-accent)]/25 bg-[#10151d] p-5 sm:p-7"><div className="flex items-center gap-3 text-[var(--bk-team-accent)]"><Users/><span className="text-[10px] font-black tracking-[.24em]">LIVE 32-TEAM ROOKIE DRAFT</span></div><h2 className="mt-2 text-4xl font-black">YOU'RE ON THE CLOCK</h2><p className="mt-2 text-sm text-zinc-400">Round {round}, Pick {draftSlot}. The {cpuBefore} teams ahead of you have already simulated their selections. Your owned rounds: {ownedRounds.join(', ')}.</p><div className="mt-5 grid gap-2 sm:grid-cols-2">{available.map(prospect => <button key={prospect.id} onClick={() => onSelect(prospect)} className="flex min-h-20 items-center justify-between gap-3 rounded-2xl border border-white/10 bg-black/20 p-3 text-left hover:border-[var(--bk-team-accent)]/50"><SoloPortrait player={rookieArtPlayer(prospect,year)}/><div className="min-w-0 flex-1"><div className="truncate text-base font-black">{prospect.name}</div><div className="text-[10px] font-bold text-zinc-500">{prospect.position} · {prospect.school}</div></div><div className="text-right"><div className="text-xl font-black text-[var(--bk-team-accent)]">{prospect.grade}</div><div className="text-[8px] font-black text-zinc-600">SCOUT GRADE</div></div></button>)}</div></section><aside className="space-y-3"><SeasonPanel title="YOUR DRAFT CLASS">{selected.length ? selected.map((prospect, index) => <div key={prospect.id} className="flex items-center gap-2 border-b border-white/5 py-2 text-sm"><SoloPortrait player={rookieArtPlayer(prospect,year)} size="avatar"/><div><b>R{ownedRounds[index]}: {prospect.name}</b><div className="text-xs text-zinc-500">{prospect.position} · {prospect.school}</div></div></div>) : <p className="text-sm text-zinc-500">No picks yet.</p>}</SeasonPanel><SeasonPanel title="CPU PICK SIMULATION"><p className="text-sm text-zinc-400">Rounds you traded away are owned and used by the acquiring team. The board advances only to selections your franchise still owns.</p></SeasonPanel></aside></div>;
};
