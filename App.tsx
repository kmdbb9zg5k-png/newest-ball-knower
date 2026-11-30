import {completeInviteJoin,watchInviteInteraction} from './inviteNavigation';
import LockerAccountSync from './LockerAccountSync';
import {First1000BadgeProvider} from './First1000Badge';
import {wantsNewsStrip} from './broadcastFocus';
import React,{lazy,Suspense,useCallback,useEffect,useRef,useState} from 'react';
import {BallKnowerProvider,useBallKnower} from './BallKnowerContext';
import {SoundtrackProvider,useSoundtrack} from './SoundtrackContext';
import {Navbar} from './Navbar';
import {CreateLeagueModal} from './CreateLeagueModal';
import {JoinLeagueModal} from './JoinLeagueModal';
import {CinematicIntro} from './CinematicIntro';
import {FavoriteTeamExperience} from './FavoriteTeamExperience';
import {FAVORITE_NFL_TEAM_BRANDING_ENABLED} from './releaseFeatures';
import {ScreenErrorBoundary} from './ScreenErrorBoundary';
import {AppErrorBoundary} from './AppErrorBoundary';
import {League,LeagueMember} from './types';
import {BALL_KNOWER_THEME,TeamTheme,applyTeamCssVariables,getSavedTeamTheme,teamLogoUrl} from './teamTheme';
import {CheckCircle2} from 'lucide-react';
import {trackBallKnowerEvent} from './analytics';
import {CloudSyncProvider} from './CloudSyncProvider';
import { activeCareerStorageOwner, CAREER_OWNER_INVALIDATED, CAREER_STORAGE_OWNER_KEY } from './careerStorageIdentity';
import type { HomePlayingCheckpoint } from './homeContinuePlaying';
import type {SoloExperience} from './SoloFranchiseHub';
import {LaunchCenter,LaunchFooter,type LaunchPanel} from './LaunchCenter';
import type {CommunityPerson} from './communityCloud';
import {pushTargetTab,type PushTarget} from './pushContracts';
import type {StoreCategory} from './storeCatalog';

const PushNotificationBridge=lazy(()=>import('./PushNotificationBridge'));
const AuthModal=lazy(()=>import('./AuthModal').then(module=>({default:module.AuthModal})));
const BKLegends=lazy(()=>import('./BKLegends.tsx'));
const PlayHub=lazy(()=>import('./PlayHub').then(module=>({default:module.PlayHub})));
const HomeDashboard=lazy(()=>import('./HomeDashboard').then(module=>({default:module.HomeDashboard})));
const SoloMode=lazy(()=>import('./SoloMode').then(module=>({default:module.SoloMode})));
const NewsHub=lazy(()=>import('./NewsHub').then(module=>({default:module.NewsHub})));
const FantasyHub=lazy(()=>import('./FantasyHub').then(module=>({default:module.FantasyHub})));
const SportsbookHub=lazy(()=>import('./SportsbookHub').then(module=>({default:module.SportsbookHub})));
const HallOfFame=lazy(()=>import('./HallOfFame').then(module=>({default:module.HallOfFame})));
const LeagueLobby=lazy(()=>import('./LeagueLobby').then(module=>({default:module.LeagueLobby})));
const DraftRoom=lazy(()=>import('./DraftRoom').then(module=>({default:module.DraftRoom})));
const MobileDraftRoom=lazy(()=>import('./MobileDraftRoom').then(module=>({default:module.MobileDraftRoom})));
const LeagueLiveDraftRoom=lazy(()=>import('./LeagueLiveDraftRoom').then(module=>({default:module.LeagueLiveDraftRoom})));
const SimulationView=lazy(()=>import('./SimulationView').then(module=>({default:module.SimulationView})));
const DatabaseVerificationModal=lazy(()=>import('./DatabaseVerificationModal').then(module=>({default:module.DatabaseVerificationModal})));
const MobileRosterBrowser=lazy(()=>import('./MobileRosterBrowser').then(module=>({default:module.MobileRosterBrowser})));
const ChallengesHub=lazy(()=>import('./ChallengesHub').then(module=>({default:module.ChallengesHub})));
const AskBkHub=lazy(()=>import('./AskBkHub').then(module=>({default:module.AskBkHub})));
const PlayerClothingLocker=lazy(()=>import('./PlayerClothingLocker'));
const StoreHub=lazy(()=>import('./StoreHub'));
const LockerHub=lazy(()=>import('./LockerHub').then(module=>({default:module.LockerHub})));
const PartnersPage=lazy(()=>import('./PartnersPage').then(module=>({default:module.PartnersPage})));
const FootballArenaScreen=lazy(()=>import('./FootballArenaScreen'));
const CommunityHub=lazy(()=>import('./CommunityHub').then(module=>({default:module.CommunityHub})));

export type AppTab='play'|'legends'|'football'|'home'|'solo'|'news'|'fantasy'|'sportsbook'|'legacy'|'challenges'|'community'|'ask'|'store'|'locker'|'wardrobe'|'partners'|'lobby'|'draft'|'simulation';

const INTRO_COMPLETED_KEY='ball-knower-intro-completed-v1';
// Version 1 completed onboarding. Version 2 also acknowledges the restored opening.
const INTRO_COMPLETED_VERSION='2';
const getIntroCompletion=()=>{try{return localStorage.getItem(INTRO_COMPLETED_KEY)}catch{return null}};
const introEligible=()=>getIntroCompletion()!==INTRO_COMPLETED_VERSION;
const detectMobileDraftViewport=()=>{try{return window.matchMedia('(max-width: 767px)').matches}catch{return false}};
const ScreenFallback=()=><div className="mx-auto flex min-h-[45dvh] max-w-5xl items-center justify-center px-4 text-center"><div><div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[var(--bk-team-accent)]"/><div className="mt-3 text-[10px] font-black uppercase tracking-[.22em] text-zinc-500">Loading Ball Knower</div></div></div>;

function BallKnowerApp(){
  const {activeLeague,currentUser,setActiveLeagueId,toastMessage,joinLeague}=useBallKnower();
  const {setIntroActive}=useSoundtrack();
  const setIntroActiveRef=useRef(setIntroActive);
  const [currentTab,setCurrentTabState]=useState<AppTab>(()=>{
    const params = new URLSearchParams(window.location.search);
    if (params.has('store_checkout')) return 'store';
    if (params.get('profile') === '1') return 'locker';
    if (params.has('locker_checkout')) return 'wardrobe';
    if (params.get('footballH2H') === '1') return 'football';
    return params.get('storeCharacters') === '1' ? 'store' : 'home';
  });
  const navigationRevision=useRef(0);
  const setCurrentTab=useCallback((next:React.SetStateAction<AppTab>)=>{navigationRevision.current++;setCurrentTabState(next);},[]);
  useEffect(()=>{const url=new URL(location.href);if(url.searchParams.has('footballH2H')||url.searchParams.has('storeCharacters')||url.searchParams.has('profile')){url.searchParams.delete('footballH2H');url.searchParams.delete('storeCharacters');url.searchParams.delete('profile');history.replaceState(history.state,'',url.pathname+url.search+url.hash);}},[]);
  const tabHistory=useRef<AppTab[]>([]);
  const goToTab=useCallback((tab:AppTab)=>{setCurrentTab(current=>{if(current===tab)return current;tabHistory.current.push(current);if(tabHistory.current.length>24)tabHistory.current.shift();return tab})},[]);
  const goBack=useCallback(()=>{setCurrentTab(current=>{let previous=tabHistory.current.pop();while(previous===current)previous=tabHistory.current.pop();return previous||'home'})},[]);
  const [fantasyView,setFantasyView]=useState<'leagues'|'cheatsheet'>('leagues');
  const [soloExperience,setSoloExperience]=useState<SoloExperience>('hub');
  const [continueEntry,setContinueEntry]=useState<HomePlayingCheckpoint|null>(null);
  const resumeOnCurrentTab=continueEntry && currentTab===(continueEntry.mode==='legends'?'legends':'solo') ? continueEntry : null;
  const continueEntryRef=useRef(resumeOnCurrentTab);
  continueEntryRef.current=resumeOnCurrentTab;
  const validContinueEntry=resumeOnCurrentTab && resumeOnCurrentTab.owner===activeCareerStorageOwner(window.localStorage,currentUser) ? resumeOnCurrentTab : null;
  useEffect(()=>{
    const resetContinue=()=>{
      if(!continueEntryRef.current)return;
      setContinueEntry(null);
      setSoloExperience('hub');
      setCurrentTab('home');
    };
    const cacheChanged=(event:StorageEvent)=>{
      if(event.key===null||event.key===CAREER_STORAGE_OWNER_KEY)resetContinue();
    };
    window.addEventListener(CAREER_OWNER_INVALIDATED,resetContinue);
    window.addEventListener('storage',cacheChanged);
    return()=>{
      window.removeEventListener(CAREER_OWNER_INVALIDATED,resetContinue);
      window.removeEventListener('storage',cacheChanged);
    };
  },[setCurrentTab]);
  useEffect(()=>{
    if(!continueEntry||validContinueEntry)return;
    setContinueEntry(null);
    if(resumeOnCurrentTab){setSoloExperience('hub');setCurrentTab('home');}
  },[continueEntry,resumeOnCurrentTab,validContinueEntry,setCurrentTab]);
  const [storeEntry,setStoreEntry]=useState<{category?: StoreCategory | 'characters'; revision:number}>(()=>({
    category: new URLSearchParams(window.location.search).get('storeCharacters') === '1' ? 'characters' : undefined,
    revision: 0,
  }));
  const [isAuthOpen,setIsAuthOpen]=useState(false);
  const [isLaunchAuth,setIsLaunchAuth]=useState(false);
  const [isCreateLeagueOpen,setIsCreateLeagueOpen]=useState(false);
  const [isJoinLeagueOpen,setIsJoinLeagueOpen]=useState(false);
  const [isDatabaseModalOpen,setIsDatabaseModalOpen]=useState(false);
  const [launchPanel,setLaunchPanel]=useState<LaunchPanel|null>(null);
  const [viewedLockerMember,setViewedLockerMember]=useState<LeagueMember|null>(null);
  const [lockerReturnTab,setLockerReturnTab]=useState<AppTab>('home');
  const [isIntroOpen,setIsIntroOpen]=useState(introEligible);
  const shouldLaunchAuthAfterIntroRef=useRef(!getIntroCompletion());
  const [isMobileDraftViewport,setIsMobileDraftViewport]=useState(detectMobileDraftViewport);
  const [favoriteTheme,setFavoriteTheme]=useState<TeamTheme>(()=>FAVORITE_NFL_TEAM_BRANDING_ENABLED?getSavedTeamTheme():BALL_KNOWER_THEME);
  const [showFavoriteTeam,setShowFavoriteTeam]=useState(()=>{if(!FAVORITE_NFL_TEAM_BRANDING_ENABLED)return false;try{const params=new URLSearchParams(window.location.search);return params.get('teamsetup')==='1'||!localStorage.getItem('ball-knower-team-setup-v2')}catch{return false}});
  const isDraftOrderGame=Boolean(activeLeague&&activeLeague.settings?.draftOrderMethod==='game'&&!activeLeague.seasonResult?.draftOrder?.length&&!activeLeague.liveDraft);

  useEffect(()=>{setIntroActiveRef.current=setIntroActive},[setIntroActive]);
  useEffect(()=>{setIntroActiveRef.current(isIntroOpen||showFavoriteTeam);try{const savedTheme=FAVORITE_NFL_TEAM_BRANDING_ENABLED?getSavedTeamTheme():BALL_KNOWER_THEME;setFavoriteTheme(savedTheme);applyTeamCssVariables(savedTheme);}catch(e){console.error(e)}},[]);
  useEffect(()=>{
    const code=new URLSearchParams(window.location.search).get('join');
    if(!code)return;
    let mounted=true;
    const startedAt=navigationRevision.current;
    const interaction=watchInviteInteraction(window);
    void completeInviteJoin({code,join:joinLeague,isCurrent:()=>mounted&&interaction.isUntouched()&&currentTab==='home'&&navigationRevision.current===startedAt,onReady:league=>{setActiveLeagueId(league.id);setCurrentTab('lobby');}}).catch(error=>console.error('Invite join failed',error)).finally(interaction.dispose);
    return()=>{mounted=false;interaction.dispose();};
  },[]);
  useEffect(()=>{let media:MediaQueryList|null=null;try{media=window.matchMedia('(max-width: 767px)');const sync=()=>setIsMobileDraftViewport(media?.matches??false);sync();media.addEventListener?.('change',sync);return()=>media?.removeEventListener?.('change',sync)}catch{return undefined}},[]);
  useEffect(()=>{try{const previous=window.history.scrollRestoration;window.history.scrollRestoration='manual';return()=>{window.history.scrollRestoration=previous}}catch{return undefined}},[]);
  useEffect(()=>{if(['lobby','draft','simulation'].includes(currentTab))return;const resetHomeScroll=()=>window.scrollTo({top:0,left:0,behavior:'auto'});resetHomeScroll();const frame=window.requestAnimationFrame(resetHomeScroll);const timer=window.setTimeout(resetHomeScroll,200);return()=>{window.cancelAnimationFrame(frame);window.clearTimeout(timer)}},[currentTab]);
  useEffect(()=>{trackBallKnowerEvent('Mode Opened',{mode:currentTab,active_league:Boolean(activeLeague)})},[currentTab]);

  const openIntro=()=>{setIntroActive(true);setIsIntroOpen(true)};
  const closeIntro=useCallback((finished:boolean)=>{
    try{
      if(finished)localStorage.setItem(INTRO_COMPLETED_KEY,INTRO_COMPLETED_VERSION);
      else if(!getIntroCompletion())localStorage.setItem(INTRO_COMPLETED_KEY,'1');
    }catch{}
    setIsIntroOpen(false);
    const shouldOfferSignIn=shouldLaunchAuthAfterIntroRef.current&&currentUser?.isAnonymous!==false;
    shouldLaunchAuthAfterIntroRef.current=false;
    if(shouldOfferSignIn){setIsLaunchAuth(true);setIsAuthOpen(true);return}
    if(!showFavoriteTeam)setIntroActiveRef.current(false);
  },[currentUser?.isAnonymous,showFavoriteTeam]);
  const closeAuth=useCallback(()=>{setIsAuthOpen(false);setIsLaunchAuth(false);if(!showFavoriteTeam)setIntroActiveRef.current(false)},[showFavoriteTeam]);
  const finishFavoriteTeamSetup=(team:TeamTheme)=>{trackBallKnowerEvent('Favorite Team Selected',{team:team.abbr});setFavoriteTheme(team);applyTeamCssVariables(team);setShowFavoriteTeam(false);setIntroActive(false)};
  const handleSelectLeague=(league:League,tab:'lobby'|'draft'|'simulation')=>{setActiveLeagueId(league.id);goToTab(tab)};
  const handleLeagueCreated=(league:League)=>{setActiveLeagueId(league.id);goToTab('lobby')};
  const handleLeagueJoined=(league:League)=>{setActiveLeagueId(league.id);goToTab('lobby')};
  const openStore=useCallback((category?:StoreCategory)=>{
    setStoreEntry(entry=>({category,revision:entry.revision+1}));
    goToTab('store');
  },[goToTab]);
  const openGearStore=useCallback(()=>openStore('game-gear'),[openStore]);
  const navigateToTab=useCallback((tab:AppTab)=>{if(tab==='store'){openStore();return}if(tab==='fantasy')setFantasyView('leagues');if(tab==='solo'){setSoloExperience('hub');setContinueEntry(null)}if(tab==='legends')setContinueEntry(null);if(tab==='locker')setViewedLockerMember(null);goToTab(tab)},[goToTab,openStore]);
  const continuePlaying=(checkpoint:HomePlayingCheckpoint)=>{
    if (checkpoint.owner!==activeCareerStorageOwner(window.localStorage,currentUser)) return;
    setContinueEntry(checkpoint);
    if(checkpoint.mode==='legends'){goToTab('legends');return}
    setSoloExperience(checkpoint.mode);
    goToTab('solo');
  };
  const openMemberLocker=useCallback((member:LeagueMember)=>{if(member.isAi||!member.userId)return;setLockerReturnTab(currentTab);setViewedLockerMember(member.userId===currentUser?.id?null:member);goToTab('locker')},[currentTab,currentUser?.id,goToTab]);
  const openCommunityLocker=useCallback((person:CommunityPerson)=>openMemberLocker({id:`community-${person.userId}`,userId:person.userId,userName:person.displayName,isCommissioner:false,status:'ready'}),[openMemberLocker]);
  const closeMemberLocker=useCallback(()=>{setViewedLockerMember(null);setCurrentTab(lockerReturnTab)},[lockerReturnTab]);
  const openCheatSheet=useCallback(()=>{setFantasyView('cheatsheet');goToTab('fantasy')},[goToTab]);
  const returnToGameModes=()=>{const url=new URL(location.href);url.searchParams.set('miniGames','1');history.replaceState(history.state,'',url.pathname+url.search+url.hash);goToTab('home');};
  const showProductChrome=!isIntroOpen&&!showFavoriteTeam&&!isLaunchAuth;

  return <First1000BadgeProvider
    userId={currentUser && !currentUser.isAnonymous ? currentUser.id : undefined}
    canPrompt={showProductChrome && !isAuthOpen && !isCreateLeagueOpen && !isJoinLeagueOpen && !isDatabaseModalOpen && !launchPanel}
  ><div data-tab={currentTab} className="bk-app-shell relative min-h-[100dvh] overflow-x-clip text-white font-sans antialiased selection:bg-[var(--bk-team-accent)]/30 selection:text-[var(--bk-team-accent)]">
    <Suspense fallback={null}><PushNotificationBridge onOpen={(target:PushTarget)=>{setActiveLeagueId(target.leagueId);goToTab(pushTargetTab(target));}}/></Suspense>
    <div className="bk-cinematic-image" aria-hidden="true"/>
    <div className="bk-team-watermark fixed inset-0 z-[2] pointer-events-none overflow-hidden" aria-hidden="true">{FAVORITE_NFL_TEAM_BRANDING_ENABLED&&<div className="absolute -right-[22vw] top-[15vh] h-[72vw] w-[72vw] max-h-[900px] max-w-[900px] opacity-[.035] sm:opacity-[.045]" style={{filter:`drop-shadow(0 0 70px ${favoriteTheme.secondary}55)`}}><img src={teamLogoUrl(favoriteTheme.abbr)} alt="" className="h-full w-full object-contain"/></div>}<div className="absolute inset-y-0 right-0 w-[46vw] opacity-25" style={{background:`radial-gradient(circle at 100% 38%,${favoriteTheme.primary}55,transparent 64%)`}}/><div className="absolute inset-x-0 top-0 h-px" style={{background:`linear-gradient(90deg,transparent,${favoriteTheme.secondary}88,transparent)`}}/></div>

    {showProductChrome&&<Navbar newsEnabled={wantsNewsStrip(currentTab,fantasyView)} currentTab={currentTab} setCurrentTab={navigateToTab} onOpenAuth={()=>setIsAuthOpen(true)} onOpenCreateLeague={()=>setIsCreateLeagueOpen(true)} onOpenJoinLeague={()=>setIsJoinLeagueOpen(true)} onOpenIntro={openIntro} onOpenDatabaseModal={()=>setIsDatabaseModalOpen(true)}/>}
    {showProductChrome&&<main className={`relative z-[3] w-full pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-[env(safe-area-inset-bottom)] ${currentTab==='draft'?'bk-live-draft-viewport':''}`}>
      <ScreenErrorBoundary key={currentTab} navigationLabel={currentTab==='home'?'Go to Play':'Return home'} onNavigate={()=>navigateToTab(currentTab==='home'?'play':'home')}>
      {currentTab==='home'&&<Suspense fallback={<ScreenFallback/>}><HomeDashboard teamTheme={favoriteTheme} onNavigate={navigateToTab} onContinuePlaying={continuePlaying} onOpenCheatSheet={openCheatSheet} onOpenCreateLeague={()=>setIsCreateLeagueOpen(true)} onOpenJoinLeague={()=>setIsJoinLeagueOpen(true)} onSelectLeague={handleSelectLeague} onViewMemberLocker={openMemberLocker}/></Suspense>}
      <Suspense fallback={<ScreenFallback/>}>
        {currentTab==='play'&&<PlayHub onNavigate={navigateToTab}/>}
        {currentTab==='legends'&&(!continueEntry||validContinueEntry)&&<BKLegends key={currentUser?.id??'guest'} owner={currentUser?.id??'guest'} onBack={goBack} resumeCheckpoint={validContinueEntry?.mode==='legends'}/>}
        {currentTab==='solo'&&(!continueEntry||validContinueEntry)&&<SoloMode initialExperience={soloExperience} onShopGear={openGearStore} resumeSeason={validContinueEntry?.mode==='real'&&validContinueEntry.resumeSeason}/>}
        {currentTab==='news'&&<NewsHub/>}
        {currentTab==='fantasy'&&<FantasyHub view={fantasyView} onViewChange={setFantasyView} onOpenCreateLeague={()=>setIsCreateLeagueOpen(true)} onOpenJoinLeague={()=>setIsJoinLeagueOpen(true)} onSelectLeague={handleSelectLeague}/>}
        {currentTab==='sportsbook'&&<SportsbookHub/>}
        {currentTab==='legacy'&&<HallOfFame/>}
        {currentTab==='challenges'&&<ChallengesHub onOpenPicks={()=>goToTab('sportsbook')}/>}
        {currentTab==='football'&&<FootballArenaScreen onOpenAuth={()=>setIsAuthOpen(true)} onBack={returnToGameModes}/>}
        {currentTab==='community'&&<CommunityHub onOpenAuth={()=>setIsAuthOpen(true)} onOpenTrivia={()=>goToTab('challenges')} onViewLocker={openCommunityLocker}/>}
        {currentTab==='ask'&&<AskBkHub/>}
        {currentTab==='store'&&<StoreHub key={storeEntry.revision} initialCategory={storeEntry.category} onOpenLocker={()=>goToTab('wardrobe')} onOpenGauntlet={()=>goToTab('challenges')} onOpenAuth={()=>setIsAuthOpen(true)} onOpenProfile={()=>goToTab('locker')}/>}
        {currentTab==='wardrobe'&&<PlayerClothingLocker onCreatePlayer={()=>{setContinueEntry(null);setSoloExperience('player');goToTab('solo');}} onShopGear={openGearStore}/>}
        {currentTab==='locker'&&<LockerHub onOpenAuth={()=>setIsAuthOpen(true)} viewedMember={viewedLockerMember} onBack={viewedLockerMember?closeMemberLocker:undefined}/>}
        {currentTab==='partners'&&<PartnersPage onBack={()=>setCurrentTab('home')}/>}
        {(currentTab==='lobby'||currentTab==='simulation')&&!activeLeague&&<div className="mx-auto flex min-h-[50dvh] max-w-xl items-center justify-center px-4 text-center"><div className="rounded-2xl border border-white/10 bg-[#0d141f] p-6"><h2 className="text-2xl font-black">Choose a league to continue</h2><p className="mt-3 text-sm leading-6 text-zinc-400">Your league lobby and results are available inside Fantasy.</p><button type="button" onClick={()=>navigateToTab('fantasy')} className="mt-5 min-h-12 w-full rounded-xl bg-[#D9B43B] px-5 text-sm font-bold text-black">Open Fantasy</button></div></div>}
        {currentTab==='lobby'&&activeLeague&&<LeagueLobby league={activeLeague} onBack={goBack} onGoToDraft={()=>goToTab('draft')} onGoToSimulation={()=>goToTab('simulation')} onViewMemberLocker={openMemberLocker}/>}
        {currentTab==='draft'&&(activeLeague?(isDraftOrderGame?(isMobileDraftViewport?<MobileDraftRoom onBackToLobby={()=>setCurrentTab('lobby')} onSubmitSuccess={()=>setCurrentTab('simulation')}/>:<DraftRoom onBackToLobby={()=>setCurrentTab('lobby')} onSubmitSuccess={()=>setCurrentTab('simulation')}/>):<LeagueLiveDraftRoom onBackToLobby={()=>setCurrentTab('lobby')}/>):<div className="mx-auto flex min-h-[60dvh] max-w-xl items-center justify-center px-4 text-center"><div className="rounded-2xl border border-white/10 bg-[#0d1015] p-6"><h2 className="text-2xl font-black uppercase">Choose A Fantasy League First</h2><p className="mt-2 text-sm text-zinc-500">League drafts live inside League HQ. Select a league before opening its draft room.</p><button onClick={()=>setCurrentTab('fantasy')} className="mt-5 min-h-12 w-full rounded-xl bg-[var(--bk-team-accent)] px-5 text-xs font-black uppercase text-[var(--bk-on-accent)]">Go To Fantasy</button></div></div>)}
        {currentTab==='simulation'&&activeLeague&&<SimulationView league={activeLeague} onBackToLobby={()=>setCurrentTab('lobby')} onOpenDraft={()=>setCurrentTab('draft')}/>}
      </Suspense>
      </ScreenErrorBoundary>
    </main>}

    {showProductChrome&&currentTab!=='draft'&&<LaunchFooter onOpen={setLaunchPanel} onOpenPartners={()=>setCurrentTab('partners')}/>}

    {isIntroOpen&&<CinematicIntro onClose={closeIntro}/>}
    {FAVORITE_NFL_TEAM_BRANDING_ENABLED&&showFavoriteTeam&&!isIntroOpen&&!isLaunchAuth&&<FavoriteTeamExperience onDone={finishFavoriteTeamSetup}/>}
    {isAuthOpen&&<Suspense fallback={null}><AuthModal isOpen presentation={isLaunchAuth?'launch':'modal'} onClose={closeAuth} onOpenLegal={panel=>{closeAuth();setLaunchPanel(panel)}}/></Suspense>}
    <CreateLeagueModal isOpen={isCreateLeagueOpen} onClose={()=>setIsCreateLeagueOpen(false)} onLeagueCreated={handleLeagueCreated}/>
    <JoinLeagueModal isOpen={isJoinLeagueOpen} onClose={()=>setIsJoinLeagueOpen(false)} onLeagueJoined={handleLeagueJoined}/>
    {isDatabaseModalOpen&&<Suspense fallback={null}>{isMobileDraftViewport?<MobileRosterBrowser isOpen={isDatabaseModalOpen} onClose={()=>setIsDatabaseModalOpen(false)}/>:<DatabaseVerificationModal isOpen={isDatabaseModalOpen} onClose={()=>setIsDatabaseModalOpen(false)}/>}</Suspense>}
    {toastMessage&&<div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 right-4 z-50 flex items-center gap-2.5 rounded-xl border border-[#D9B43B]/50 bg-[#121212] px-4 py-3 text-xs font-bold text-white shadow-2xl backdrop-blur-md sm:left-auto sm:right-6 md:bottom-[max(1.5rem,env(safe-area-inset-bottom))]"><CheckCircle2 className="h-4 w-4 shrink-0 text-[#D9B43B]"/><span>{toastMessage}</span></div>}
    <LaunchCenter panel={launchPanel} onClose={()=>setLaunchPanel(null)}/>
  </div></First1000BadgeProvider>;
}

export default function App(){return <AppErrorBoundary><CloudSyncProvider><LockerAccountSync/><SoundtrackProvider><BallKnowerProvider><BallKnowerApp/></BallKnowerProvider></SoundtrackProvider></CloudSyncProvider></AppErrorBoundary>}
