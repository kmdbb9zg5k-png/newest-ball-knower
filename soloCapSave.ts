import { restoreSoloPlayer } from './legacySoloRestore';
import { countRosterGroups, validateRosterShape } from './rosterRules';
import { SOLO_PLAYER_BY_ID } from './soloUniverse';
import { getSoloOpponentTeam } from './soloSeasonEngine';
import { createFranchiseInteractions, isFranchiseInteractionState, syncFranchiseInteractions } from './franchiseInteractions';
import { DEFAULT_SALARY_CAP, ROSTER_REQUIREMENTS, TOTAL_ROSTER_SIZE, type Player } from './types';

const isPlayer=(value:unknown):value is Player=>{
 if(!value||typeof value!=='object')return false;
 const player=value as Partial<Player>;
 return typeof player.id==='string'&&typeof player.name==='string'&&Number.isFinite(Number(player.salary))&&Number.isFinite(Number(player.ovr));
};

// Parse without touching storage so Home can check compatibility without moving a save.
export function parseCapChallengeSave(raw: string) {
  const saved=JSON.parse(raw);
  if(!saved||!['draft','regular','playoffs','finished'].includes(saved.stage))throw new Error('Unsupported Solo stage');
  if(!Array.isArray(saved.roster)||saved.roster.length>TOTAL_ROSTER_SIZE||!saved.roster.every(isPlayer))throw new Error('Invalid Solo roster');
  if(!Array.isArray(saved.bench)||saved.bench.length>2||!saved.bench.every(isPlayer))throw new Error('Invalid Solo bench');
  const legacyRun=saved.independentSourceVersion!==1;
  const roster=saved.roster.map((player:Player)=>restoreSoloPlayer(player,SOLO_PLAYER_BY_ID.get(player.id),legacyRun));
  const bench=saved.bench.map((player:Player)=>restoreSoloPlayer(player,SOLO_PLAYER_BY_ID.get(player.id),legacyRun));
  if(roster.some((player:Player|undefined)=>!player)||bench.some((player:Player|undefined)=>!player))throw new Error('Saved Solo player is no longer active');
  const currentRoster=roster as Player[],currentBench=bench as Player[];
  const ids=[...currentRoster,...currentBench].map(player=>player.id);
  if(new Set(ids).size!==ids.length)throw new Error('Duplicate Solo player');
  const draftCounts=countRosterGroups(currentRoster);
  if((Object.entries(ROSTER_REQUIREMENTS) as Array<[keyof typeof ROSTER_REQUIREMENTS,number]>).some(([group,required])=>draftCounts[group]>required))throw new Error('Illegal Solo roster shape');
  if(saved.stage!=='draft'&&(currentRoster.length!==TOTAL_ROSTER_SIZE||validateRosterShape(currentRoster).length))throw new Error('Incomplete active Solo roster');
  if([...currentRoster,...currentBench].reduce((sum,player)=>sum+player.salary,0)>DEFAULT_SALARY_CAP+.001)throw new Error('Solo roster exceeds current salary cap');
  if(!Array.isArray(saved.weeks)||saved.weeks.length>17||saved.weeks.some((week:any)=>
    !week||typeof week!=='object'||!week.game||typeof week.game!=='object'||
    !Number.isFinite(Number(week.game.homeScore))||!Number.isFinite(Number(week.game.awayScore))||
    !Array.isArray(week.playerLines)
  ))throw new Error('Incompatible Solo season history');
  if(!Array.isArray(saved.injuries)||!Array.isArray(saved.playoffs))throw new Error('Invalid Solo season state');
  if(saved.stage==='finished'&&(saved.weeks.length!==17||typeof saved.message!=='string'||!saved.message))throw new Error('Invalid Solo result');
  const difficulty=['rookie','pro','all_pro','all_madden'].includes(saved.settings?.difficulty)?saved.settings.difficulty:'pro';
  const injurySetting=['off','normal','chaos'].includes(saved.settings?.injuries)?saved.settings.injuries:'normal';
  const weeks=saved.weeks.map((week:any,index:number)=>({...week,opponent:getSoloOpponentTeam(Number(week.week)||index+1).name}));
  const playoffs=saved.playoffs.map((result:any,index:number)=>({...result,opponent:getSoloOpponentTeam(25+index).name}));
  const interactions=isFranchiseInteractionState(saved.interactions)
    ?syncFranchiseInteractions(saved.interactions,currentRoster)
    :createFranchiseInteractions(currentRoster,weeks.length+1,undefined,saved.stage==='regular'&&weeks.length<17);
  return {...saved,roster:currentRoster,bench:currentBench,weeks,playoffs,settings:{difficulty,injuries:injurySetting},interactions};
}
