import { OwnerArtwork } from './OwnerArtwork.tsx';
import { ownerSceneForDecision } from './ownerArtwork';
import { SoloCareerDecision } from './SoloCareerDecision';
import {SoloPlayerLink,SoloPortrait} from './solo/SoloPresentation';
import {ModeHelp} from './ModeHelp';
import {OwnerFinancialBrief,type OwnerCashStatement} from './OwnerFinancialBrief';
import {BroadcastStage,BroadcastMasthead} from './BroadcastScene';
import React,{useEffect,useLayoutEffect,useMemo,useRef,useState}from'react';
import{ArrowLeft,Building2,CalendarDays,ChevronRight,Crown,DollarSign,Gavel,Landmark,MapPin,Trophy,Users}from'lucide-react';
import{nextOwnerDecision,OWNER_DECISIONS,unseenOwnerStoryCount,type OwnerChoice,type OwnerDecision}from'./ownerStoryEngine';
import{OWNER_CLOUD_CONFLICT_EVENT,OWNER_CLOUD_SYNC_EVENT}from'./CloudSyncProvider';
import{advanceOwnerSeason,migrateOwnerLegacyWeek,normalizeOwnerAbbr,ownerCalendarWeek,ownerStageLabel,type OwnerSeasonStage}from'./ownerSeasonEngine';
import{advanceVerifiedOwnerStep,claimPendingVerifiedModeMilestones}from'./modeProgressionCloud';
import {supabase} from './supabase';
import{flushAllCloudState,markCloudStateCommitted}from'./cloudSyncCoordinator';
import{SOLO_OWNER_TEAMS,SOLO_PLAYERS_DATABASE,SOLO_TEAM_THEMES,SOLO_UNIVERSE_VERSION}from'./soloUniverse';
import{OWNER_PORTRAITS,staffPortraitPlayer,staffPortraitProfile}from'./solo/staffPortraits';
const SAVE_KEY='ballknower_owner_career_v3';
type Staff={id:string;name:string;role:string;football:number;culture:number;costM:number;tone:string};
type State={universeVersion:number;ownerName:string;portraitId:string;abbr:string;week:number;stage:OwnerSeasonStage;season:number;cashM:number;approval:number;staffMorale:number;leagueInfluence:number;legacy:number;wins:number;losses:number;careerWins:number;careerLosses:number;seasonsCompleted:number;playoffAppearances:number;conferenceTitles:number;championships:number;playoffSeed:number;seasonRevenueM:number;seasonExpensesM:number;seasonStaffCommitmentsM:number;careerRevenueM:number;careerExpensesM:number;gmHires:number;gmFires:number;coachHires:number;coachFires:number;stadium:number;fanTrust:number;ticketPrice:number;parkingPrice:number;facilityLevel:number;relocationMarket:string;relocationProgress:number;gm?:Staff;coach?:Staff;currentDecision?:number;usedDecisionIds:string[];lastOutcome?:string;history:string[];financeHistory?:OwnerCashStatement[];cloudRevision:number;updatedAt:number};
const TEAMS=SOLO_OWNER_TEAMS.map(team=>[team.abbr,team.name,team.stadium,team.capacity,team.marketValueB] as const);
const GMS:Staff[]=[{id:'cap',name:'Marcus Grant',role:'Cap Architect',football:78,culture:70,costM:7.5,tone:'from-sky-500 to-indigo-950'},{id:'scout',name:'Darius King',role:'Elite Scout',football:86,culture:61,costM:9.2,tone:'from-amber-500 to-red-950'},{id:'players',name:'Andre Collins',role:'Players’ Executive',football:74,culture:88,costM:8.4,tone:'from-emerald-500 to-slate-950'}];
const COACHES:Staff[]=[{id:'teacher',name:'Malik Hayes',role:'Culture Builder',football:78,culture:91,costM:10,tone:'from-violet-500 to-slate-950'},{id:'offense',name:'Cole Bennett',role:'Offensive Visionary',football:91,culture:66,costM:13,tone:'from-orange-500 to-red-950'},{id:'defense',name:'Raymond Stone',role:'Defensive Enforcer',football:88,culture:72,costM:12,tone:'from-cyan-500 to-blue-950'}];
const RELOCATION_MARKETS=['None','Austin, TX','Oklahoma City, OK','Orlando, FL','Portland, OR','San Antonio, TX','San Diego, CA','St. Louis, MO'];
const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const defaults:State={universeVersion:SOLO_UNIVERSE_VERSION,ownerName:'',portraitId:OWNER_PORTRAITS[0].id,abbr:SOLO_TEAM_THEMES[0].abbr,week:0,stage:'preseason',season:2026,cashM:350,approval:54,staffMorale:60,leagueInfluence:20,legacy:0,wins:0,losses:0,careerWins:0,careerLosses:0,seasonsCompleted:0,playoffAppearances:0,conferenceTitles:0,championships:0,playoffSeed:0,seasonRevenueM:0,seasonExpensesM:0,seasonStaffCommitmentsM:0,careerRevenueM:0,careerExpensesM:0,gmHires:0,gmFires:0,coachHires:0,coachFires:0,stadium:72,fanTrust:55,ticketPrice:125,parkingPrice:35,facilityLevel:1,relocationMarket:'None',relocationProgress:0,usedDecisionIds:[],history:[],cloudRevision:0,updatedAt:0};
const normalize=(v:any):State=>{const legacyUniverse=v?.universeVersion!==SOLO_UNIVERSE_VERSION;const legacyProgress=Math.max(0,Math.min(5,Number(v?.currentDecision)||0));const migratedIds=OWNER_DECISIONS.slice(0,legacyProgress).map(decision=>decision.id);const restoredMorale=Number(v?.staffMorale);const savedWeek=Math.max(0,Number(v?.week)||0);const abbr=normalizeOwnerAbbr(legacyUniverse?defaults.abbr:v?.abbr||defaults.abbr);const portraitId=staffPortraitProfile(v?.portraitId,'owner').id;const isLegacyCalendar=v?.stage==null&&savedWeek>0;const restoredWeek=isLegacyCalendar?migrateOwnerLegacyWeek(abbr,savedWeek):savedWeek;const restoredStage:OwnerSeasonStage=v?.stage||(restoredWeek>0?'regular':'preseason');const commitments=Number.isFinite(Number(v?.seasonStaffCommitmentsM))?Number(v.seasonStaffCommitmentsM):0;return{...defaults,...v,universeVersion:SOLO_UNIVERSE_VERSION,portraitId,abbr,week:restoredWeek,stage:restoredStage,playoffSeed:Number(v?.playoffSeed)||0,seasonStaffCommitmentsM:commitments,staffMorale:clamp(Math.round(Number.isFinite(restoredMorale)?restoredMorale:60)),usedDecisionIds:Array.isArray(v?.usedDecisionIds)?v.usedDecisionIds:migratedIds,history:legacyUniverse?[]:Array.isArray(v?.history)?v.history:[],financeHistory:!legacyUniverse&&Array.isArray(v?.financeHistory)?v.financeHistory.filter((entry:any)=>entry&&[entry.season,entry.openingCashM,entry.decisionCashM,entry.revenueM,entry.staffExpenseM,entry.closingCashM].every(Number.isFinite)&&typeof entry.period==='string'&&typeof entry.label==='string').slice(0,50):[],lastOutcome:legacyUniverse?undefined:v?.lastOutcome,cloudRevision:Math.max(0,Number(v?.cloudRevision)||0),updatedAt:Number(v?.updatedAt)||0};};
const restore=():State=>{try{const raw=localStorage.getItem(SAVE_KEY);if(!raw)return defaults;const parsed=JSON.parse(raw);const restored=normalize(parsed);if(parsed?.universeVersion!==SOLO_UNIVERSE_VERSION)localStorage.setItem(SAVE_KEY,JSON.stringify(restored));return restored;}catch{return defaults;}};
const persist=(s:State)=>{try{localStorage.setItem(SAVE_KEY,JSON.stringify(s));}catch{}};
const money=(n:number)=>`${n<0?'-':''}$${Math.abs(n).toFixed(0)}M`;
const Face=({p}:{p:Staff})=><SoloPortrait player={{id:'solo-staff-'+p.id,name:p.name,position:'WR',team:'BK',teamName:'Ball Knower Football Operations'}} className="bk-solo-staff-portrait"/>;
const Scene=({d,teamAbbr}:{d:OwnerDecision;teamAbbr:string})=>{
 const player=SOLO_PLAYERS_DATABASE.find(candidate=>candidate.team===teamAbbr&&candidate.position==='WR'&&candidate.starter)??SOLO_PLAYERS_DATABASE[0];
 return <><OwnerArtwork scene={ownerSceneForDecision(d.id)} />{d.visual==='trade'&&<div className="bk-owner-story-player"><SoloPortrait player={player} size="avatar"/><div><div className="text-[10px] font-black tracking-widest text-amber-300">PLAYER IN THE SPOTLIGHT</div><SoloPlayerLink player={player}/></div></div>}</>;
};

export const OwnerBusinessMode:React.FC<{onBack:()=>void}>=({onBack})=>{
 const initial=useMemo(restore,[]);
 const[state,setState]=useState(initial);
 const[intro,setIntro]=useState(initial.ownerName?3:0);
 const[name,setName]=useState(initial.ownerName);
 const[teamPick,setTeamPick]=useState(initial.abbr);
 const[portraitPick,setPortraitPick]=useState(initial.portraitId);
 const[tab,setTab]=useState<'decision'|'franchise'|'staff'|'history'>('decision');
 useLayoutEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[intro,tab,state.season,state.week,state.stage]);
 const[verifying,setVerifying]=useState(false);
 const decisionInFlight=useRef(false);
 const generation=useRef(0);
 const authOwner=useRef<string|null|undefined>(undefined);
 const[cloudConflict,setCloudConflict]=useState(false);
 const[cloudPaused,setCloudPaused]=useState(false);
 const[saveChanged,setSaveChanged]=useState(false);

 // Initial restoration and remote update staging belong to CloudSyncProvider.
 // Authoritative saves/conflicts below update this mode without restarting navigation.

 useEffect(()=>{
  const listener=supabase?.auth.onAuthStateChange((_event,session)=>{
   const owner=session?.user.id ?? null;
   if(authOwner.current!==undefined && authOwner.current!==owner)generation.current++;
   authOwner.current=owner;
  });
  const handleOwnerCloudSaved=(event:Event)=>{
   const synced=normalize((event as CustomEvent<unknown>).detail);
   setState(local=>{
    if(synced.cloudRevision<local.cloudRevision)return local;
    persist(synced);
    return synced;
   });
  };
  const handleOwnerCloudConflict=()=>setCloudConflict(true);
  window.addEventListener(OWNER_CLOUD_SYNC_EVENT,handleOwnerCloudSaved);
  window.addEventListener(OWNER_CLOUD_CONFLICT_EVENT,handleOwnerCloudConflict);
  return()=>{
   generation.current++;
   listener?.data.subscription.unsubscribe();
   window.removeEventListener(OWNER_CLOUD_SYNC_EVENT,handleOwnerCloudSaved);
   window.removeEventListener(OWNER_CLOUD_CONFLICT_EVENT,handleOwnerCloudConflict);
  };
 },[]);

 const team=TEAMS.find(t=>t[0]===state.abbr)||TEAMS[0];
 const d=nextOwnerDecision(state);
 const unseenStories=unseenOwnerStoryCount(state.usedDecisionIds);
 const save=(p:Partial<State>,trackCash=true)=>{
  if(decisionInFlight.current)return;
  const cashDelta=typeof p.cashM==='number'?p.cashM-state.cashM:0;
  const n:State={...state,...p,seasonRevenueM:trackCash&&cashDelta>0?state.seasonRevenueM+cashDelta:p.seasonRevenueM??state.seasonRevenueM,seasonExpensesM:trackCash&&cashDelta<0?state.seasonExpensesM-cashDelta:p.seasonExpensesM??state.seasonExpensesM,careerRevenueM:trackCash&&cashDelta>0?state.careerRevenueM+cashDelta:p.careerRevenueM??state.careerRevenueM,careerExpensesM:trackCash&&cashDelta<0?state.careerExpensesM-cashDelta:p.careerExpensesM??state.careerExpensesM,financeHistory:trackCash&&cashDelta? [{season:state.season,period:ownerStageLabel(state.stage,state.week),label:p.history?.[0]||'Organization transaction',openingCashM:state.cashM,decisionCashM:cashDelta,revenueM:0,staffExpenseM:0,closingCashM:state.cashM+cashDelta},...(state.financeHistory||[])].slice(0,50):p.financeHistory??state.financeHistory,updatedAt:Date.now()};
  setState(n);persist(n);
 };
 const hire=(role:'gm'|'coach',p:Staff)=>save({[role]:p,...(role==='gm'?{gmHires:state.gmHires+1}:{coachHires:state.coachHires+1}),seasonStaffCommitmentsM:state.seasonStaffCommitmentsM+p.costM,staffMorale:clamp(Math.round(state.staffMorale+p.culture/18)),history:[`Hired ${p.name} at ${money(p.costM)}/year.`,...state.history]});
 const fire=(role:'gm'|'coach')=>{const person=state[role];if(!person)return;save({[role]:undefined,...(role==='gm'?{gmFires:state.gmFires+1}:{coachFires:state.coachFires+1}),cashM:state.cashM-person.costM*.5,staffMorale:clamp(state.staffMorale-6),history:[`Fired ${person.name}; ${money(person.costM*.5)} buyout charged.`,...state.history]});};
 const invest=()=>{if(state.cashM<25)return;save({cashM:state.cashM-25,facilityLevel:state.facilityLevel+1,stadium:clamp(state.stadium+7),staffMorale:clamp(state.staffMorale+4),history:[`Invested $25M in organization facilities. Facility level is now ${state.facilityLevel+1}.`,...state.history]});};
 const studyRelocation=()=>{if(state.cashM<10||state.relocationMarket==='None'||state.relocationProgress>=100)return;const progress=Math.min(100,state.relocationProgress+25);save({cashM:state.cashM-10,relocationProgress:progress,leagueInfluence:clamp(state.leagueInfluence+2),fanTrust:clamp(state.fanTrust-3),history:[`Paid $10M to study relocation to ${state.relocationMarket}. Study is ${progress}% complete.`,...state.history]});};
 const choose=async(c:OwnerChoice)=>{
  if(decisionInFlight.current)return;
  decisionInFlight.current=true;setSaveChanged(false);setVerifying(true);
  const run=generation.current;
  const savedOwner=()=>{try{return localStorage.getItem('ballknower_cloud_owner_v1');}catch{return null;}};
  const owner=savedOwner();
  const initialAuth=authOwner.current;
  const isCurrent=()=>run===generation.current && owner===savedOwner()
   && (owner ? authOwner.current===undefined || authOwner.current===owner : authOwner.current===initialAuth);

  try{
   const currentState=state;
   try{
    await flushAllCloudState();
   }catch(error){
    console.warn('Owner baseline cloud save unavailable; decision paused',error);
    if(isCurrent())setCloudPaused(true);
    return;
   }
   if(!isCurrent())return;
   const baseline=restore();
   const comparableOwnerState=(value:State)=>JSON.stringify({...value,cloudRevision:0});
   if(comparableOwnerState(baseline)!==comparableOwnerState(currentState)){
    setState(baseline);persist(baseline);setCloudConflict(true);return;
   }
   const buildDecisionState=(won:boolean,verified:boolean,cloudRevision:number):State=>{
    const p:any={};Object.entries(c.effect).forEach(([k,v])=>p[k]=k==='cashM'?baseline.cashM+(v||0):clamp(Math.round((baseline as any)[k]+(v||0))));
    const isPreseason=baseline.stage==='preseason';
    const isBye=baseline.stage==='regular'&&Boolean(ownerCalendarWeek(baseline.abbr,baseline.week,baseline.season)?.isBye);
    const isRegularGame=baseline.stage==='regular'&&!isBye;
    const completedWins=isRegularGame?baseline.wins+(won?1:0):baseline.wins;
    const completedLosses=isRegularGame?baseline.losses+(won?0:1):baseline.losses;
    const advance=advanceOwnerSeason({abbr:baseline.abbr,season:baseline.season,week:baseline.week,stage:baseline.stage,wins:baseline.wins,losses:baseline.losses,cashM:baseline.cashM,ticketPrice:baseline.ticketPrice,parkingPrice:baseline.parkingPrice,fanTrust:baseline.fanTrust,stadium:baseline.stadium,gmCostM:baseline.seasonStaffCommitmentsM,coachCostM:0,playoffSeed:baseline.playoffSeed||undefined},won);
    const seasonEnded=advance.seasonEnded;const moment=ownerStageLabel(baseline.stage,baseline.week);
    const verificationNote=verified?' · VERIFIED':' · LOCAL';
    const decisionEntry=`${baseline.season} · ${moment} · ${d.title} — ${c.label}. ${isPreseason||isBye?'No regular-season game was played.':won?'The team won its next game.':'The team lost its next game.'}${verificationNote}`;
    const choiceCash=Number(c.effect.cashM)||0;const completedSeasonRevenue=baseline.seasonRevenueM+advance.revenueM+Math.max(0,choiceCash);const completedSeasonExpenses=baseline.seasonExpensesM+advance.expensesM+Math.max(0,-choiceCash);
    const seasonEntry=seasonEnded?`SEASON ${baseline.season} COMPLETE · ${completedWins}-${completedLosses}${advance.wonChampionship?' · LEGACY BOWL CHAMPIONS':''}. Revenue ${money(completedSeasonRevenue)}, expenses ${money(completedSeasonExpenses)}, profit ${money(completedSeasonRevenue-completedSeasonExpenses)}.${verified?' Verified universal progression eligible.':' Universal progression begins at the next verified season boundary.'}`:null;
    const baseCash=typeof p.cashM==='number'?p.cashM:baseline.cashM;
    Object.assign(p,{financeHistory:[{season:baseline.season,period:moment,label:c.label,openingCashM:baseline.cashM,decisionCashM:choiceCash,revenueM:advance.revenueM,staffExpenseM:advance.expensesM,closingCashM:baseCash+advance.profitM},...(baseline.financeHistory||[])].slice(0,50),cashM:baseCash+advance.profitM,week:advance.nextWeek,stage:advance.nextStage,season:seasonEnded?baseline.season+1:baseline.season,wins:seasonEnded?0:completedWins,losses:seasonEnded?0:completedLosses,careerWins:baseline.careerWins+(isRegularGame&&won?1:0),careerLosses:baseline.careerLosses+(isRegularGame&&!won?1:0),seasonsCompleted:baseline.seasonsCompleted+(seasonEnded?1:0),playoffAppearances:baseline.playoffAppearances+(baseline.stage==='regular'&&advance.playoffQualified?1:0),conferenceTitles:baseline.conferenceTitles+(baseline.stage==='conference'&&won?1:0),championships:baseline.championships+(advance.wonChampionship?1:0),playoffSeed:seasonEnded?0:(advance.playoffSeed??baseline.playoffSeed??0),seasonRevenueM:seasonEnded?0:completedSeasonRevenue,seasonExpensesM:seasonEnded?0:completedSeasonExpenses,seasonStaffCommitmentsM:seasonEnded?(baseline.gm?.costM||0)+(baseline.coach?.costM||0):baseline.seasonStaffCommitmentsM,careerRevenueM:baseline.careerRevenueM+advance.revenueM+Math.max(0,choiceCash),careerExpensesM:baseline.careerExpensesM+advance.expensesM+Math.max(0,-choiceCash),cloudRevision,legacy:clamp((typeof p.legacy==='number'?p.legacy:baseline.legacy)+(advance.wonChampionship?15:0)),usedDecisionIds:baseline.usedDecisionIds.includes(d.id)?baseline.usedDecisionIds:[...baseline.usedDecisionIds,d.id],lastOutcome:seasonEnded?`${c.label}. Final record: ${completedWins}-${completedLosses}${advance.wonChampionship?' and a Legacy Bowl championship':''}. A new season begins.`:isPreseason?`${c.label}. The regular season is ready for Week 1.`:isBye?`${c.label}. The team used its bye week to reset.`:`${c.label}. ${won?'The team answered with a win.':'The team took a loss, and the pressure moves forward.'}`,history:[...(seasonEntry?[seasonEntry]:[]),decisionEntry,...baseline.history]});
    return{...baseline,...p,updatedAt:Date.now()};
   };
   const footballStrength=((baseline.gm?.football||75)+(baseline.coach?.football||75))/2;
   const winChance=Math.max(.32,Math.min(.72,.47+(footballStrength-75)/220+(baseline.staffMorale-50)/500));
   const isPreseason=baseline.stage==='preseason';
   const isBye=baseline.stage==='regular'&&Boolean(ownerCalendarWeek(baseline.abbr,baseline.week,baseline.season)?.isBye);
   let won=!isPreseason&&!isBye&&Math.random()<winChance;
   let verified=false;
   let committedOwnerState:State|null=null;
   const ownerOutcomes={won:buildDecisionState(true,true,baseline.cloudRevision),lost:buildDecisionState(false,true,baseline.cloudRevision)};
   try{
    if(owner){
     const result=await advanceVerifiedOwnerStep({abbr:baseline.abbr,season:baseline.season,week:baseline.week,stage:baseline.stage,wins:baseline.wins,losses:baseline.losses,playoffSeed:baseline.playoffSeed||null},baseline,ownerOutcomes,baseline.gm?.id,baseline.coach?.id,owner);
     const committedState=result.ownerState&&typeof result.ownerState==='object'?result.ownerState as Record<string,unknown>:null;
     const committedRevision=Math.max(0,Number(committedState?.cloudRevision)||0);
     if(result.verified&&typeof result.won==='boolean'&&committedRevision>baseline.cloudRevision){won=result.won;verified=true;committedOwnerState=normalize(committedState);}
    }
   }catch(error){if(error instanceof DOMException && error.name==='AbortError')return;console.warn('Owner verified run unavailable; continuing local career without universal reward',error);}
   if(!isCurrent())return;
   const nextState=committedOwnerState??buildDecisionState(won,false,baseline.cloudRevision);
   const latest=restore();
   if(JSON.stringify(latest)!==JSON.stringify(baseline) && JSON.stringify(latest)!==JSON.stringify(nextState)){
    setState(latest);setSaveChanged(true);return;
   }
   setState(nextState);persist(nextState);
   if(committedOwnerState)markCloudStateCommitted(SAVE_KEY,JSON.stringify(nextState));
   if(verified){
    try{
     await claimPendingVerifiedModeMilestones();
    }catch(error){console.warn('Owner milestone claim deferred; the atomic server milestone remains replayable',error);}
   }
   try{navigator.vibrate?.(won?[35,45,70]:[80]);}catch{}
  }finally{decisionInFlight.current=false;setVerifying(false);}
 };

 if(intro<3)return <BroadcastStage scene="suite" page="owner" quiet={verifying} className="min-h-[100dvh] bg-[#05070b] p-5 text-white"><button onClick={onBack} className="min-h-11 rounded-full border border-white/10 px-4 text-xs font-black"><ArrowLeft className="mr-2 inline" size={16}/>BACK</button><div className="mx-auto max-w-3xl"><BroadcastMasthead compact eyebrow="Front office / business" title="Owner Office" subtitle="Your franchise. Your decisions. Your legacy."/></div><div className="mx-auto mt-3 max-w-3xl rounded-3xl border border-amber-300/25 bg-[#0c1018] p-6">{intro<2?<><OwnerArtwork scene="suite" caption="Your franchise starts here"/><div className="text-xs font-black tracking-widest text-amber-300">OWNER CAREER · {OWNER_DECISIONS.length} AUTHORED STORYLINES</div><h1 className="mt-3 text-4xl font-black">{intro===0?'YOU BOUGHT EVERY PROBLEM.':'EVERY CHOICE COMES BACK.'}</h1><p className="mt-4 text-sm leading-7 text-zinc-400">Handle stars, staff, stadium money, angry fans, league politics and years of consequences. Completed situations stay completed across every season.</p><button onClick={()=>setIntro(intro+1)} className="mt-6 min-h-12 w-full rounded-2xl bg-amber-300 font-black text-black">CONTINUE</button></>:<><h1 className="text-3xl font-black">WHO OWNS THE ROOM?</h1><input value={name} onChange={e=>setName(e.target.value)} aria-label="Owner name" placeholder="Owner name" className="mt-5 min-h-12 w-full rounded-2xl bg-black/40 px-4"/><select aria-label="Owner franchise" value={teamPick} onChange={e=>setTeamPick(e.target.value)} className="mt-3 min-h-12 w-full rounded-2xl bg-black px-4">{TEAMS.map(t=><option key={t[0]} value={t[0]}>{t[1]}</option>)}</select><div className="mt-5 text-[10px] font-black tracking-[.2em] text-amber-300">CHOOSE YOUR OWNER PORTRAIT</div><div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">{OWNER_PORTRAITS.map(profile=><button key={profile.id} type="button" aria-pressed={portraitPick===profile.id} onClick={()=>setPortraitPick(profile.id)} className={`overflow-hidden rounded-2xl border p-2 text-left ${portraitPick===profile.id?'border-amber-300 bg-amber-300/10':'border-white/10 bg-black/25'}`}><SoloPortrait player={staffPortraitPlayer(profile,name.trim()||profile.name)} size="card" className="!h-auto !w-full aspect-[4/5] !rounded-xl"/><b className="mt-2 block text-xs">{profile.name}</b></button>)}</div><button disabled={!name.trim()} onClick={()=>{save({ownerName:name.trim(),portraitId:portraitPick,abbr:teamPick});setIntro(3)}} className="mt-5 min-h-12 w-full rounded-2xl bg-amber-300 font-black text-black disabled:opacity-30">BEGIN MY LEGACY</button></>}</div></BroadcastStage>;
 const grade=Math.round(clamp((state.approval+state.staffMorale+state.fanTrust+state.leagueInfluence)/4+state.legacy*.2));
 const ownerPortrait=staffPortraitProfile(state.portraitId,'owner');
 const franchiseValue=Math.max(.5,Number(team[4])+state.legacy*.025+(state.careerWins-state.careerLosses)*.008+(state.facilityLevel-1)*.12+(state.cashM-350)/2000);
 return <BroadcastStage scene="suite" page="owner" quiet={verifying} className="min-h-[100dvh] bg-[#06080d] p-4 text-white"><div className="mx-auto max-w-5xl"><BroadcastMasthead compact eyebrow="Front office / business" title="Owner Office" subtitle={`${state.ownerName} · ${team[1]}`}/><header className="flex items-center justify-between"><button onClick={onBack} className="min-h-11 rounded-full border border-white/10 px-4 text-xs font-black"><ArrowLeft className="mr-2 inline" size={16}/>SOLO</button><div className="flex items-center gap-3 text-right"><SoloPortrait player={staffPortraitPlayer(ownerPortrait,state.ownerName)} size="avatar" className="!h-12 !w-12 !rounded-xl"/><b className="text-xs text-amber-300">{state.season} · {ownerStageLabel(state.stage,state.week)}</b></div></header>{cloudPaused&&<div className="mt-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4 text-xs font-bold leading-5 text-amber-100">Your Owner progress could not reach the cloud, so this decision was not applied. Check your connection and choose again.<button onClick={()=>setCloudPaused(false)} className="mt-3 min-h-11 w-full rounded-xl border border-amber-300/30 px-4 text-[10px] font-black uppercase text-amber-200">DISMISS</button></div>}{cloudConflict&&<div className="mt-3 rounded-2xl border border-amber-300/25 bg-amber-300/10 p-4 text-xs font-bold leading-5 text-amber-100">Another device saved newer Owner progress first. The cloud version was restored, and this device’s conflicting action was kept as a local backup instead of overwriting it.<button onClick={()=>setCloudConflict(false)} className="mt-3 min-h-11 w-full rounded-xl border border-amber-300/30 px-4 text-[10px] font-black uppercase text-amber-200">DISMISS</button></div>}<nav aria-label="Owner career sections" className="bk-owner-tabs sticky top-0 z-20 -mx-4 mt-3 flex gap-1 overflow-x-auto border-y border-white/10 bg-[#06080d]/95 px-4 py-2">{(['decision','franchise','staff','history']as const).map(x=><button key={x} aria-pressed={tab===x} onClick={()=>setTab(x)} className={`min-h-11 shrink-0 rounded-xl px-4 text-xs font-black uppercase ${tab===x?'bg-amber-300 text-black':'bg-white/5 text-zinc-400'}`}>{x}</button>)}</nav>
 <div className="mt-3"><ModeHelp mode="owner"/></div>
 {saveChanged&&<p role="status" className="mt-3 text-sm text-amber-200">Your Owner save changed while the decision was pending. Your latest progress is open.</p>}
 {verifying&&<p role="status" className="mt-3 text-sm text-amber-200">Saving your decision. Franchise and staff changes will reopen when it finishes.</p>}
 <fieldset disabled={verifying} aria-label="Owner career actions" className="min-w-0 border-0 p-0">
 {tab==='decision'&&<div data-owner-decision={d.id}>{state.lastOutcome&&<div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-400/10 p-4"><div className="text-[10px] font-black tracking-widest text-emerald-300">LAST DECISION</div><p className="mt-1 text-xs font-bold leading-5 text-zinc-300">{state.lastOutcome}</p></div>}<div className="mt-4"><Scene d={d} teamAbbr={state.abbr}/></div><section className="mt-3 rounded-3xl border border-amber-300/20 bg-[#0d121b] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2 text-[10px] font-black tracking-widest text-amber-300"><CalendarDays size={15}/>{d.eyebrow}</div><div className="rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[9px] font-black text-zinc-400">{verifying?'VERIFYING RESULT…':unseenStories>0?`${unseenStories} NEW STORIES LEFT`:'ADAPTIVE LEGACY STORY'}</div></div><h1 className="mt-2 text-3xl font-black">{d.title}</h1><p className="mt-3 text-sm font-bold leading-6 text-zinc-300">{d.scene}</p><p className="mt-2 text-xs leading-5 text-zinc-500">{d.pressure}</p>{state.gm&&state.coach?<div className="mt-4 grid gap-2">{d.choices.map(c=><button key={c.label} disabled={verifying} onClick={()=>void choose(c)} className="flex min-h-16 items-center justify-between rounded-2xl border border-white/10 p-3 text-left active:border-amber-300/50 active:bg-amber-300/5 disabled:opacity-50"><span><b className="block">{c.label}</b><small className="text-zinc-500">{c.detail}</small></span><ChevronRight className="shrink-0 text-amber-300"/></button>)}</div>:<button onClick={()=>setTab('staff')} className="mt-4 min-h-12 w-full rounded-2xl bg-amber-300 font-black text-black">BUILD YOUR FRONT OFFICE FIRST</button>}</section>{state.gm&&state.coach&&<div className="mt-5"><SoloCareerDecision mode="owner" timing={{season:state.season,week:state.week}}/></div>}</div>}
 {tab==='franchise'&&<div className="mt-4 space-y-4"><OwnerFinancialBrief state={state}/><section className="rounded-3xl border border-white/10 bg-[#0d121b] p-5"><OwnerArtwork scene="stadium" caption="Stadium & franchise"/><Crown className="text-amber-300"/><h2 className="mt-2 text-3xl font-black">{team[1]}</h2><p className="text-xs text-zinc-500">{team[2]} · {Number(team[3]).toLocaleString()} seats</p><div className="mt-4 flex flex-wrap gap-2 text-xs font-black"><span className="rounded-full bg-white/5 p-2"><Trophy className="inline" size={13}/> SEASON {state.wins}-{state.losses}</span><span className="rounded-full bg-white/5 p-2"><Trophy className="inline" size={13}/> CAREER {state.careerWins}-{state.careerLosses}</span><span className="rounded-full bg-white/5 p-2"><DollarSign className="inline" size={13}/> {money(state.cashM)}</span><span className="rounded-full bg-white/5 p-2"><Landmark className="inline" size={13}/> ${franchiseValue.toFixed(2)}B VALUE</span></div><div className="mt-4 grid grid-cols-3 gap-2">{[['RATING',grade],['FANS',state.fanTrust],['STADIUM',state.stadium],['APPROVAL',state.approval],['STAFF',Math.round(state.staffMorale)],['POWER',state.leagueInfluence],['FACILITY',state.facilityLevel],['STORIES',state.usedDecisionIds.length],['LEGACY',state.legacy]].map(([l,v])=><div key={String(l)} className="min-w-0 rounded-xl bg-black/25 p-3"><small className="block truncate text-zinc-500">{l}</small><b className="text-xl">{v}</b></div>)}</div></section><section className="rounded-3xl border border-white/10 bg-[#0d121b] p-5"><DollarSign className="text-amber-300"/><h3 className="mt-2 text-xl font-black">STADIUM PRICES</h3><div className="mt-4 grid gap-3 sm:grid-cols-2"><label className="rounded-2xl bg-black/25 p-4 text-xs font-black">AVERAGE TICKET · ${state.ticketPrice}<input aria-label="Average ticket price" type="range" min="60" max="350" step="5" value={state.ticketPrice} onChange={e=>save({ticketPrice:Number(e.target.value),fanTrust:clamp(state.fanTrust+(Number(e.target.value)<state.ticketPrice?1:-1))})} className="mt-3 w-full accent-amber-300"/></label><label className="rounded-2xl bg-black/25 p-4 text-xs font-black">PARKING · ${state.parkingPrice}<input aria-label="Parking price" type="range" min="10" max="100" step="5" value={state.parkingPrice} onChange={e=>save({parkingPrice:Number(e.target.value),fanTrust:clamp(state.fanTrust+(Number(e.target.value)<state.parkingPrice?1:-1))})} className="mt-3 w-full accent-amber-300"/></label></div></section><section className="grid gap-4 md:grid-cols-2"><div className="rounded-3xl border border-white/10 bg-[#0d121b] p-5"><Building2 className="text-amber-300"/><h3 className="mt-2 text-xl font-black">INVEST IN THE ORGANIZATION</h3><p className="mt-2 text-xs leading-5 text-zinc-500">Upgrade training, medical and football operations. Each level raises stadium and staff strength.</p><button disabled={state.cashM<25} onClick={invest} className="mt-4 min-h-12 w-full rounded-xl bg-amber-300 text-xs font-black text-black disabled:opacity-30">INVEST $25M · LEVEL {state.facilityLevel+1}</button></div><div className="rounded-3xl border border-white/10 bg-[#0d121b] p-5"><MapPin className="text-amber-300"/><h3 className="mt-2 text-xl font-black">RELOCATION STUDY</h3><select aria-label="Relocation market" value={state.relocationMarket} onChange={e=>save({relocationMarket:e.target.value,relocationProgress:0})} className="mt-3 min-h-12 w-full rounded-xl bg-black px-3 text-xs font-black">{RELOCATION_MARKETS.map(city=><option key={city}>{city}</option>)}</select><div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-amber-300" style={{width:`${state.relocationProgress}%`}}/></div><p className="mt-2 text-[10px] text-zinc-500">{state.relocationProgress}% complete · studies affect money, fans and league influence but do not move the team automatically.</p><button disabled={state.cashM<10||state.relocationMarket==='None'||state.relocationProgress>=100} onClick={studyRelocation} className="mt-3 min-h-12 w-full rounded-xl border border-amber-300/30 text-xs font-black text-amber-200 disabled:opacity-30">FUND NEXT PHASE · $10M</button></div></section></div>}
 {tab==='staff'&&<section className="mt-4 rounded-3xl border border-white/10 bg-[#0d121b] p-5"><OwnerArtwork scene="staff" caption="Build your front office"/><Users className="text-amber-300"/><h2 className="mt-2 text-2xl font-black">FRONT OFFICE</h2>{!state.gm?<Board title="GENERAL MANAGER" people={GMS} hire={p=>hire('gm',p)}/>:<><Card p={state.gm}/><button onClick={()=>fire('gm')} className="mt-2 min-h-11 w-full rounded-xl border border-red-400/20 text-xs font-black text-red-300">FIRE / REPLACE GM · {money(state.gm.costM*.5)} BUYOUT</button></>} {!state.coach?<Board title="HEAD COACH" people={COACHES} hire={p=>hire('coach',p)}/>:<><Card p={state.coach}/><button onClick={()=>fire('coach')} className="mt-2 min-h-11 w-full rounded-xl border border-red-400/20 text-xs font-black text-red-300">FIRE / REPLACE COACH · {money(state.coach.costM*.5)} BUYOUT</button></>}</section>}
 {tab==='history'&&<div className="mt-4 space-y-4"><OwnerFinancialBrief state={state}/><section className="rounded-3xl border border-amber-300/20 bg-[#0d121b] p-5"><Crown className="text-amber-300"/><h2 className="mt-2 text-2xl font-black">OWNER RÉSUMÉ</h2><div className="mt-4"><OwnerArtwork scene="heritage" caption="The legacy you leave"/></div><div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">{[['SEASONS',state.seasonsCompleted],['CAREER',`${state.careerWins}-${state.careerLosses}`],['PLAYOFFS',state.playoffAppearances],['CONF. TITLES',state.conferenceTitles],['LEGACY BOWLS',state.championships],['REVENUE',money(state.careerRevenueM)],['GM HIRES/FIRES',`${state.gmHires}/${state.gmFires}`],['HC HIRES/FIRES',`${state.coachHires}/${state.coachFires}`]].map(([label,value])=><div key={String(label)} className="rounded-xl bg-black/25 p-3"><small className="block text-zinc-500">{label}</small><b className="text-lg">{value}</b></div>)}</div></section><section className="rounded-3xl border border-white/10 bg-[#0d121b] p-5"><Gavel className="text-amber-300"/><h2 className="mt-2 text-2xl font-black">LEGACY LEDGER</h2><p className="mt-1 text-xs text-zinc-500">{state.usedDecisionIds.length} unique ownership situations completed. Nothing in this ledger returns to the story deck.</p><div className="mt-4 space-y-2">{state.history.length?state.history.map((h,i)=><div key={i} className="rounded-xl bg-black/25 p-3 text-xs leading-5">{h}</div>):<p className="text-zinc-500">Your first decision will define the franchise.</p>}</div></section></div>}
 </fieldset></div></BroadcastStage>;
};
const Card=({p}:{p:Staff})=><div className="mt-3 flex items-center gap-3 rounded-2xl border border-emerald-400/20 p-3"><Face p={p}/><div><b>{p.name}</b><div className="text-xs text-zinc-500">{p.role}</div></div></div>;
const Board=({title,people,hire}:{title:string;people:Staff[];hire:(p:Staff)=>void})=><div className="mt-5"><small className="font-black tracking-widest text-zinc-500">HIRE A {title}</small><div className="mt-2 grid gap-2">{people.map(p=><button key={p.id} onClick={()=>hire(p)} className="flex min-h-20 items-center gap-3 rounded-2xl border border-white/10 p-3 text-left"><Face p={p}/><div className="min-w-0 flex-1"><b>{p.name}</b><div className="text-xs text-zinc-500">{p.role}</div><small>FB {p.football} · CULT {p.culture}</small></div><b className="text-xs text-emerald-300">{money(p.costM)}/YR</b></button>)}</div></div>;
export default OwnerBusinessMode;
