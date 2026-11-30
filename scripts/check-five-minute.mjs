import assert from 'node:assert/strict';
import {rememberOffense,adaptiveDefenseIndex,calledRunSide,createDefenseScout,scoutingFeedback} from '../public/play-moment-3d/adaptive-defense.js';
const priorRuns=Array(8).fill('run'), priorPasses=Array(8).fill('pass'), balanced=['run','pass','run','pass','run','pass','run','pass'];
const scoutDrive={ball:40,down:1,toGo:10,clock:150,plays:6};
assert.equal(adaptiveDefenseIndex(priorRuns,scoutDrive,'rookie',4),4);
assert.equal(adaptiveDefenseIndex(priorRuns.slice(0,5),scoutDrive,'pro',4),4);
assert.equal(adaptiveDefenseIndex(balanced,scoutDrive,'all-pro',4),4);
assert.ok([1,3,0].includes(adaptiveDefenseIndex(priorRuns,scoutDrive,'pro',4)));
assert.ok([2,0,5].includes(adaptiveDefenseIndex(priorPasses,scoutDrive,'pro',4)));
assert.notEqual(adaptiveDefenseIndex(priorRuns,scoutDrive,'pro',4),adaptiveDefenseIndex(priorPasses,scoutDrive,'pro',4));
assert.equal(adaptiveDefenseIndex(priorRuns,{...scoutDrive,down:3,toGo:9},'all-pro',4),4);
assert.equal(adaptiveDefenseIndex(priorPasses,{...scoutDrive,ball:90},'all-pro',4),4);
assert.equal(adaptiveDefenseIndex(priorRuns,{...scoutDrive,plays:8},'all-pro',4),4);
for (const situation of [{ball:80}, {clock:35}, {down:3,toGo:3}, {down:3,toGo:7}]) {
  assert.equal(adaptiveDefenseIndex(priorRuns,{...scoutDrive,...situation},'all-pro',4),4);
}
assert.deepEqual(rememberOffense(priorRuns,'pass'),[...priorRuns.slice(1),'pass']);
assert.equal(priorRuns.length,8);assert.equal(rememberOffense(priorRuns,'kick'),priorRuns);
assert.equal(adaptiveDefenseIndex([],scoutDrive,'all-pro',4),4);
const conceptHistory=(mode,playId,count)=>Array.from({length:count},()=>({mode,playId}));
const mix=(playId)=>[...conceptHistory('pass',playId,4),...conceptHistory('run','zone',2)];
assert.equal(adaptiveDefenseIndex(mix('verts'),scoutDrive,'pro',4),2);
assert.equal(adaptiveDefenseIndex(mix('mesh'),scoutDrive,'pro',4),0);
assert.equal(adaptiveDefenseIndex([...conceptHistory('run','stretch',4),...conceptHistory('pass','mesh',2)],scoutDrive,'pro',5),4);
assert.equal(adaptiveDefenseIndex([...conceptHistory('pass','verts',3),{mode:'run',playId:'zone'}],scoutDrive,'all-pro',4),2);
assert.equal(adaptiveDefenseIndex([...conceptHistory('pass','verts',3),{mode:'run',playId:'zone'}],scoutDrive,'pro',4),4);
assert.equal(adaptiveDefenseIndex(mix('verts'),{...scoutDrive,plays:8},'all-pro',4),4);
assert.deepEqual(rememberOffense([], 'pass','mesh'),[{mode:'pass',playId:'mesh'}]);
assert.equal(rememberOffense(conceptHistory('run','zone',8),'pass','mesh').length,8);

// The next drive holds a learned mix briefly even after subsequent snaps alter the rolling trend.
const opening = {ball:30,down:1,toGo:10,clock:235,plays:6};
const read = (scout, overrides={}, opts={}) => scout.chooseCall({...opening,...overrides},4,{openHuddle:true,overtime:0,...opts});
const scout = createDefenseScout('all-pro');
assert.deepEqual(read(scout),{index:4,frontShift:0,report:null});
for (const playId of ['stretch','stretch','stretch','zone']) scout.recordSnap('run',playId,270);
assert.equal(read(scout).report.source,'recent');
scout.beginPossession();
assert.deepEqual(read(scout),{index:4,frontShift:0,report:{mode:'run',playId:'stretch',source:'possession'}});
assert.equal(scoutingFeedback(read(scout).report,'STRETCH'), 'New drive scouting · Defense noticed repeated STRETCH. Switch concepts.');
scout.recordSnap('pass','mesh',230);
scout.recordSnap('pass','mesh',225);
assert.equal(read(scout).report.source,'possession');
scout.recordSnap('pass','mesh',220);
assert.equal(read(scout).report,null);
assert.equal(read(scout,{clock:150},{openHuddle:false}).report,null,'Do not change the plan while breaking a huddle');
assert.equal(read(scout,{clock:150}).report,null,'Half with a balanced offense leaves the regular call');

const half = createDefenseScout('pro');
for (let n=0;n<12;n++) half.recordSnap('pass','verts',300-n);
for (let n=0;n<6;n++) half.recordSnap('run','zone',149);
half.beginPossession();
assert.equal(read(half,{clock:150},{openHuddle:false}).report?.source,'possession');
const atHalftime=read(half,{clock:149});
assert.deepEqual(atHalftime,{index:2,frontShift:0,report:{mode:'pass',playId:'verts',source:'halftime'}});
assert.equal(read(half,{clock:149,plays:8}).index,4,'Every third call stays situational');
assert.equal(read(half,{clock:149,ball:80}).index,4,'Red-zone calls stay situational');
assert.equal(read(half,{clock:149,down:3,toGo:7}).index,4,'Long-yardage calls stay situational');
assert.equal(read(half,{clock:149,down:3,toGo:3}).index,4,'Short-yardage calls stay situational');
assert.equal(read(half,{clock:35}).index,4,'Late-clock calls stay situational');
half.recordSnap('run','zone',148);
half.recordSnap('run','zone',147);
half.recordSnap('run','zone',146);
assert.equal(read(half,{clock:145}).report.source,'recent','Expire halftime and stale possession plans');
assert.equal(read(half,{clock:145}).report.mode,'run');
half.beginPossession();
assert.equal(read(half,{clock:145}).report.source,'possession');
assert.equal(read(createDefenseScout('all-pro'),{clock:130}).report,null,'Rematch uses fresh history');
const rookie = createDefenseScout('rookie');
for (let n=0;n<10;n++) rookie.recordSnap('pass','mesh',280);
rookie.beginPossession();
assert.deepEqual(read(rookie,{clock:140}),{index:4,frontShift:0,report:null});

const runsRight = createDefenseScout('pro');
const runsLeft = createDefenseScout('pro');
const runsBalanced = createDefenseScout('pro');
const stretchPlay = {path:[[0,0],[1,0],[11,3]]};
assert.equal(calledRunSide(stretchPlay,1),1);
assert.equal(calledRunSide(stretchPlay,-1),-1);
assert.equal(calledRunSide({...stretchPlay,option:true},1),0);
assert.equal(calledRunSide({...stretchPlay,path:[...stretchPlay.path,[-4,6]]},1),0);
for(let i=0;i<6;i++){
  runsRight.recordSnap('run','stretch',250,1);
  runsLeft.recordSnap('run','stretch',250,-1);
  runsBalanced.recordSnap('run','stretch',250,i%2===0?1:-1);
}
assert.equal(read(runsRight).frontShift,.85);
assert.equal(read(runsLeft).frontShift,-.85);
assert.equal(read(runsBalanced).frontShift,0);
assert.equal(read(runsRight,{plays:8}).frontShift,0);
assert.equal(read(runsLeft,{ball:80}).frontShift,0);
assert.equal(read(runsRight,{clock:35}).frontShift,0);
assert.match(scoutingFeedback(read(runsRight).report,'STRETCH'),/outside runs in the same direction/);

import {fullInitialDrive,fullSession,fullContinue,fullPossessionEnd,fullExpired,fullOffenseEnd,fullCpuPlay,fullKick,fullRecord} from '../public/play-moment-3d/five-minute.js';
import {miniGameFromSearch,miniSnap,miniBetweenPlays,miniSpike} from '../public/play-moment-3d/mini-games.js';
const config=miniGameFromSearch('?mode=five-minute&team=JCY&opponent=OKC&difficulty=pro');
assert.equal(config.mode,'five-minute');
let s=fullSession(),d=fullInitialDrive();assert.equal(d.clock,300);assert.equal(d.score,0);
miniBetweenPlays(s,d,'pre',20);assert.equal(d.clock,300);miniSnap(s);miniBetweenPlays(s,d,'pre',10);assert.equal(d.clock,290);
d.score=6;fullOffenseEnd(s,d,'TOUCHDOWN');assert.equal(d.score,7);assert.equal(s.pending,'away');fullContinue(s,d);assert.equal(s.cpu.ball,25);
// Kicks: field position, scores, range, touchbacks, and idempotency during transitions.
s=fullSession();d=fullInitialDrive();assert(!fullKick(s,d,'home','field-goal',config.matchup.home,()=>0));d.ball=80;assert(fullKick(s,d,'home','field-goal',config.matchup.home,()=>0));assert.equal(d.score,3);assert.equal(s.stats.home.fieldGoals,1);assert(!fullKick(s,d,'home','field-goal',config.matchup.home,()=>0));
s=fullSession();d={...fullInitialDrive(),ball:65};fullKick(s,d,'home','field-goal',config.matchup.home,()=>.999);fullContinue(s,d);assert.equal(s.cpu.ball,42);
s=fullSession();d={...fullInitialDrive(),ball:80};fullKick(s,d,'home','punt',config.matchup.home,()=>.9);fullContinue(s,d);assert.equal(s.cpu.ball,20);
s=fullSession();d=fullInitialDrive();fullOffenseEnd(s,d,'INTERCEPTED',{interceptionSpot:60,quarterback:config.matchup.home.lineup[5]});fullContinue(s,d);assert.equal(s.cpu.ball,40);assert.equal(s.stats.home.turnovers,1);
s=fullSession();d=fullInitialDrive();fullOffenseEnd(s,d,'SAFETY');assert.equal(s.awayScore,2);assert.equal(s.nextBall,35);
// Regulation expiration permits a final live TD then decides final/OT.
s=fullSession();d={...fullInitialDrive(),clock:0,score:6};fullOffenseEnd(s,d,'TOUCHDOWN');assert(s.result.won);assert.equal(d.score,7);
s=fullSession();d={...fullInitialDrive(),clock:0};fullExpired(s,d);assert.equal(s.overtime,1);assert.equal(s.pending,'home');fullContinue(s,d);assert.equal(d.ball,75);miniSnap(s);miniBetweenPlays(s,d,'pre',5);assert.equal(s.pending,null);miniSpike(s,d,'pre');assert.equal(d.clock,0);assert.equal(d.down,2);assert(!fullKick(s,d,'home','punt',config.matchup.home));
d.score=6;fullOffenseEnd(s,d,'TOUCHDOWN');assert(!s.result);assert.equal(s.pending,'away');fullContinue(s,d);s.awayScore=7;fullPossessionEnd(s,d,'away');assert.equal(s.overtime,2);assert.equal(s.pending,'away');fullContinue(s,d);s.awayScore+=3;fullPossessionEnd(s,d,'away');assert(!s.result);fullContinue(s,d);fullPossessionEnd(s,d,'home');assert.equal(s.result.won,false);
// Late CPU field goal, desperation fourth down, a deterministic interception.
s=fullSession();d={...fullInitialDrive(),clock:6,score:0};s.possession='away';s.cpu={ball:80,down:2,toGo:6};fullCpuPlay(s,d,config,()=>0);assert.equal(s.awayScore,3);
s=fullSession();d={...fullInitialDrive(),clock:40,score:7};s.possession='away';s.cpu={ball:30,down:4,toGo:8};fullCpuPlay(s,d,config,()=>0);assert(s.log.some(p=>p.reason==='INTERCEPTED'));assert.equal(s.stats.away.turnovers,1);assert.equal(s.pending,'home');
// Completed passes, rushes, sacks, and incomplete passes stay separate.
s=fullSession();fullRecord(s,'home',{gain:12,pass:true,quarterback:config.matchup.home.lineup[5],runner:config.matchup.home.lineup[7]});fullRecord(s,'home',{gain:5,runner:config.matchup.home.lineup[6]});fullRecord(s,'home',{gain:-4,sack:true,quarterback:config.matchup.home.lineup[5]});fullRecord(s,'home',{incomplete:true,pass:true,quarterback:config.matchup.home.lineup[5]});assert.equal(s.stats.home.yards,13);assert.equal(s.stats.home.passYards,8);assert.equal(s.stats.home.attempts,2);assert.equal(s.stats.home.completions,1);assert.equal(s.stats.home.sacks,1);
// Deterministic full CPU games across levels never produce invalid spots/down/clock.
for(const mode of ['two-minute','five-minute'])for(const difficulty of ['rookie','pro','all-pro'])for(let seed=1;seed<=30;seed++){
 let n=seed;const random=()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296};
 s=fullSession(mode);d=fullInitialDrive(mode);s.possession='away';const c={...config,mode,level:{...config.level,id:difficulty}};
 for(let i=0;i<250&&!s.result;i++){
  if(s.pending)fullContinue(s,d);
  if(s.possession==='home'){d.clock=Math.max(0,d.clock-18);d.ball=80;fullKick(s,d,'home','field-goal',config.matchup.home,random);}
  else fullCpuPlay(s,d,c,random);
  assert(d.clock>=0&&d.clock<=(mode==='two-minute'?120:300));assert(s.cpu.ball>=0&&s.cpu.ball<=100);assert(s.cpu.down>=1&&s.cpu.down<=5);
 }
 assert(s.result,'Game must complete');assert.notEqual(d.score,s.awayScore);assert(s.log.length>0);
}
console.log('PASS full-game regulation, scoring, possession spots, FG/punts, timeouts/OT clocks, paired overtime, CPU decisions, player stats and 180 seeded complete two- and five-minute games.');

import {allowFiveMinuteFilmRoom, buildFiveMinuteFilmRoom} from '../public/play-moment-3d/five-minute-film-room.js';
import {fullConversion, fullCpuResult, fullKickoffResult, fullPuntResult} from '../public/play-moment-3d/five-minute.js';

assert.equal(allowFiveMinuteFilmRoom(config), true);
assert.equal(allowFiveMinuteFilmRoom({...config, legendsTitle:'Rushing Session'}), false);
assert.equal(allowFiveMinuteFilmRoom(config, true), false);
for (const mode of ['two-minute', 'arena']) assert.equal(allowFiveMinuteFilmRoom({mode}), false);

const recap = (state, drive) => buildFiveMinuteFilmRoom(state.log, state.stats, { home: drive.score, away: state.awayScore });
s = fullSession('five-minute', true); d = fullInitialDrive();
assert.deepEqual(recap(s, d), { moments: [], tip: null });
fullRecord(s, 'home', { gain: -6, sack: true });
assert.match(recap(s, d).tip, /took a sack/);
assert.equal(recap(s, d).moments.length, 0);

s = fullSession('five-minute', true); d = { ...fullInitialDrive(), ball: 78, clock: 243 };
assert(fullKick(s, d, 'home', 'field-goal', config.matchup.home, () => 0, true));
assert.deepEqual(s.log[0].film, { kind: 'field-goal', side: 'home', points: 3, home: 3, away: 0 });
s.kickoff = null; fullContinue(s, d); s.cpu.ball = 0;
assert(fullCpuResult(s, d, config, { reason: 'SACKED' }));
assert.deepEqual(s.log[1].film, { kind: 'safety', side: 'home', points: 2, home: 5, away: 0 });
assert.equal(s.log[1].side, 'away', 'The film scorer is distinct from the offense recorded in the original log');
fullContinue(s, d);
d.clock = 20;
assert(fullPuntResult(s, d, { kicking: 'home', touchdown: true, reason: 'PUNT RETURN TOUCHDOWN' }));
assert.deepEqual(s.log[2].film, { kind: 'touchdown', side: 'away', points: 6, home: 5, away: 6 });
assert(fullConversion(s, d, 'extra-point', true));
assert.equal(s.awayScore, 7);
assert(fullKickoffResult(s, d, { touchdown: true }));
assert.deepEqual(s.log[4].film, { kind: 'touchdown', side: 'home', points: 6, home: 11, away: 7 });
assert(fullConversion(s, d, 'extra-point', true));
const finish = recap(s, d);
assert.deepEqual(finish.moments.map(moment => [moment.label, moment.side]), [
  ['Go-ahead score', 'home'], ['Lead change', 'away'], ['Lead that held', 'home'],
]);
assert.match(finish.tip, /scored on a return/);
assert.ok(finish.moments.every(moment => !moment.entry.reason.startsWith('EXTRA POINT')), 'A point that extends the lead is not a turning point');

s = fullSession('five-minute', true); d = { ...fullInitialDrive(), score: 6, clock: 18 };
s.awayScore = 7;
s.log.push({ side: 'home', reason: 'TACKLED', gain: 25, clock: 18, ball: 25, overtime: 0 });
fullOffenseEnd(s, d, 'TOUCHDOWN'); // Same actual snap precedes its terminal result in the play-by-play.
fullConversion(s, d, 'two-point', true);
assert.deepEqual(recap(s, d).moments.map(moment => [moment.label, moment.scores.home]), [['Touchdown', 6], ['Lead that held', 8]]);
assert.equal(recap(s, { ...d, score: 15 }).moments.at(-1).label, 'Lead change', 'A score absent from the log cannot be attributed to a recorded play');

s = fullSession('five-minute', true); d = { ...fullInitialDrive(), score: 6, clock: 42, ball: 65 };
s.awayScore = 7;
assert(fullKick(s, d, 'home', 'field-goal', config.matchup.home, () => 1, false));
assert.equal(recap(s, d).moments[0].label, 'Missed field goal');
assert.match(recap(s, d).tip, /power meter/);
fullContinue(s, d);
fullCpuResult(s, d, config, { pass:true, interception:true, reason:'INTERCEPTED' });
assert.equal(recap(s, d).moments.at(-1).side, 'away');

s = fullSession('five-minute', true); d = { ...fullInitialDrive(), clock: 5 };
s.possession = 'away'; s.cpu.ball = 80;
fullKick(s, d, 'away', 'field-goal', config.matchup.away, () => 0);
assert(s.result);
assert.equal(recap(s, d).moments[0].label, 'Lead that held');
assert.match(recap(s, d).tip, /opponent scored a field goal/);

s = fullSession('arena', true); d = { ...fullInitialDrive('arena'), ball: 80 };
fullKick(s, d, 'home', 'field-goal', config.matchup.home, () => 0);
assert.ok(s.log.every(entry => !entry.film), 'Arena replay and result entries keep their existing shape');
s = fullSession('five-minute', true, false); d = { ...fullInitialDrive(), ball: 80 };
fullKick(s, d, 'home', 'field-goal', config.matchup.home, () => 0);
assert.ok(s.log.every(entry => !entry.film), 'Legends and community challenge sessions omit Film Room metadata');
console.log('PASS Film Room: recorded score crossings, scorer identity, PAT context, key-play cap and deduplication, grounded coaching, sparse recap, casual scope only.');
