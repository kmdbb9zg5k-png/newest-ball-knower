import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Coins, Dumbbell, Gift, Lock, Shield, Trophy, X } from 'lucide-react';
import {
  BOSS_REWARD_BONUS, CAMP_BOSS, CAMP_BOSS_REWARDS, CAMP_BOSS_UNLOCK, CAMPAIGN, CARD_BY_ID, CHAPTERS, FIRST_CLEAR_COINS,
  GHOST_SCENARIO, GHOST_TRAIT_BONUS, GHOST_TRAIT_WINS, GHOST_TRAIT_YARDS,
  PASSING_CHEMISTRY_BONUS, PACK_POSITIONS, PACK_TIERS, PACK_TIER_IDS, POSITIONS, PREMIUM_PRICE, TRAINING, RUSH_SESSION_ID, WORKHORSE_YARDS, WORKHORSE_BONUS,
  boostPack, buyPack, chapterChoices, claimBossReward, claimChapter, claimPack, cleared, duplicates, equip, exchangeCard, exchangeCardId, exchangeCost, ghostTraitWins,
  gameSquad, goalText, initialLegends, isLegendsResult, linkedReceivers, loadLegends, openStarter, opponentName, packOptionCount, packTier, playerOverall, recordClear,
  revealPack, squadOverall, swapIncompletePack, trainCard, trainingOffer, workhorseProgress, type LegendsResult, type LegendsState, type PackTier, type Position, type Scenario,
} from './bkLegends';
import { legendsSaveKey } from './careerStorageIdentity';
import './bkLegends.css';

const format = new Intl.NumberFormat('en-US');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const driveTime = (ms: number) => (ms / 1000).toFixed(3) + 's';
function workhorseStatus(state: LegendsState, id: string) {
  const yards = workhorseProgress(state, id);
  return yards === WORKHORSE_YARDS ? `+${WORKHORSE_BONUS} break tackle, up to 97` : `${yards}/${WORKHORSE_YARDS} team rushing yards · best Rushing Session win`;
}
function chemistrySummary(state: LegendsState) {
  const names = linkedReceivers(state).map(id => CARD_BY_ID.get(id)!.name);
  return names.length ? names.join(', ') : 'No linked receivers';
}
const sections = ['Campaign', 'My Squad', 'Packs', 'Training', 'Exchange'] as const;
const groups = ['Offense', 'Defense', 'Special teams'] as const;
const rushingSession = TRAINING.find(drill => drill.id === RUSH_SESSION_ID)!;
const starterPreview = openStarter(initialLegends());
const formation = {
  Offense: [[0, 1, 2, 3, 4], [7, 8, 9, 10], [5, 6, 22]],
  Defense: [[11, 12, 13, 14], [15, 16, 17], [18, 19, 20, 21]],
  'Special teams': [[23, 24]],
};
const depthLabels = POSITIONS.map((position, index) => POSITIONS.filter(value => value === position).length > 1
  ? position + (POSITIONS.slice(0, index).filter(value => value === position).length + 1)
  : position);
const portraitOrder = formation.Offense.flat();
function DepthPortrait({ id }: { id: string }) {
  const starterIndex = starterPreview.lineup.indexOf(id);
  const offenseIndex = portraitOrder.indexOf(starterIndex);
  const frame = offenseIndex >= 0 ? offenseIndex : starterIndex >= 0 ? starterIndex % 12
    : Array.from(id).reduce((hash, letter) => (hash * 31 + letter.charCodeAt(0)) % 12, 0);
  return <span className="bkl-depth-portrait" aria-hidden="true" style={{
    backgroundPosition: (frame % 4 * 100 / 3) + '% ' + (Math.floor(frame / 4) * 50) + '%',
  }}/>;
}
type SaveStatus = 'saved' | 'unchanged' | 'unavailable';
type SquadTarget = { slot: number; id: string };
type Attempt = { token: string; scenario: Scenario; lineup: string[]; ghostTargetMs?: number; squadTarget?: SquadTarget };
const attemptKey = (token: string) => 'bk-legends-attempt:' + token;
const fieldUrl = (attempt: Attempt) => '/play-moment-3d-preview.html?' + new URLSearchParams({ bkLegends: attempt.token });

export default function BKLegends({ onBack, owner, resumeCheckpoint = false }: { onBack: () => void; owner: string; resumeCheckpoint?: boolean }) {
  const key = legendsSaveKey(owner);
  const [save, setSave] = useState(() => {
    try { return loadLegends(localStorage, key); } catch { return initialLegends(); }
  });
  const saveRef = useRef(save);
  const [section, setSection] = useState<typeof sections[number]>(() => resumeCheckpoint && save.pack ? 'Packs' : 'Campaign');
  const [chapter, setChapter] = useState(Math.min(7, Math.floor(save.complete / 10)));
  const [group, setGroup] = useState<typeof groups[number]>('Offense');
  const [slot, setSlot] = useState(5);
  const [position, setPosition] = useState<Position>('WR');
  const [selectedTier, setSelectedTier] = useState<PackTier>('good');
  const [payment, setPayment] = useState<'coins' | 'usd'>('coins');
  const [notice, setNotice] = useState('');
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [outcome, setOutcome] = useState<{
    result: LegendsResult; passed: boolean; saveStatus: SaveStatus | null; newBest?: boolean; receiverProgress?: { id: string; wins: number }[];
  } | null>(null);
  const [fieldFailed, setFieldFailed] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const leaveDialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLIFrameElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const gotResult = useRef(false);
  const pendingResult = useRef<LegendsResult | null>(null);

  function change(reducer: (state: LegendsState) => LegendsState, message?: string): SaveStatus {
    try {
      const latest = loadLegends(localStorage, key);
      const next = reducer(latest);
      if (next === latest) {
        saveRef.current = latest;
        setSave(latest);
        return 'unchanged';
      }
      const checkpoint = { ...next, lastPlayedAt: Date.now() };
      localStorage.setItem(key, JSON.stringify(checkpoint));
      saveRef.current = checkpoint;
      setSave(checkpoint);
      if (message) setNotice(message);
      return 'saved';
    } catch {
      setNotice('This device could not save your progress. Check that browser storage is available.');
      return 'unavailable';
    }
  }
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== key) return;
      try {
        saveRef.current = loadLegends(localStorage, key);
        setSave(saveRef.current);
      } catch { /* Keep the last visible squad while storage is unavailable. */ }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);

  function settleResult(played: Attempt, result: LegendsResult) {
    const passed = cleared(played.scenario, result);
    const ghost = played.scenario.id === GHOST_SCENARIO.id;
    let newBest = false;
    let receiverProgress: { id: string; wins: number }[] = [];
    const saveStatus = passed ? change(state => {
      const next = recordClear(state, played.scenario, result, played.lineup);
      if (ghost) {
        newBest = next.ghostBest !== state.ghostBest;
        receiverProgress = played.lineup.slice(7, 10).map(id => ({ id, wins: ghostTraitWins(next, id) }))
          .filter(({ id, wins }) => wins > ghostTraitWins(state, id));
      }
      return next;
    }) : null;
    pendingResult.current = saveStatus === 'unavailable' ? result : null;
    const persisted = saveStatus === 'saved';
    setNotice(saveStatus === 'unavailable'
      ? 'Your result is waiting to be saved. Keep this screen open and retry when device storage is available.'
      : '');
    setOutcome({ result, passed, saveStatus, newBest: persisted && newBest, receiverProgress: persisted ? receiverProgress : [] });
    if (persisted && played.scenario.id >= 0) setChapter(Math.min(7, Math.floor(saveRef.current.complete / 10)));
  }

  function requestLeave() {
    if (pendingResult.current || (!fieldFailed && !outcome)) setConfirmLeave(true);
    else setAttempt(null);
  }

  useEffect(() => {
    if (!confirmLeave) return;
    const modal = leaveDialog.current;
    modal?.showModal();
    // Focus belongs to the host while the prompt is open, so the field will
    // not receive a second blur if the player switches windows here.
    const pauseOnWindowBlur = () => field.current?.contentWindow?.dispatchEvent(new Event('bk-legends-host-blur'));
    window.addEventListener('blur', pauseOnWindowBlur);
    return () => {
      window.removeEventListener('blur', pauseOnWindowBlur);
      modal?.close();
      if (field.current && !field.current.inert && document.hasFocus()) field.current.focus({ preventScroll: true });
    };
  }, [confirmLeave]);

  function retryResultSave() {
    const result = pendingResult.current;
    if (!attempt || !result) return;
    pendingResult.current = null;
    settleResult(attempt, result);
  }

  useEffect(() => {
    if (!attempt) return;
    const activeAttempt = attempt;
    const token = activeAttempt.token;
    function finish(event: MessageEvent) {
      if (event.origin !== location.origin || event.source !== field.current?.contentWindow ||
          event.data?.token !== token) return;
      if (event.data.type === 'bk-legends-field-failed') { setConfirmLeave(false); setFieldFailed(true); return; }
      if (event.data.type !== 'bk-legends-result' || gotResult.current || !isLegendsResult(event.data.result)) return;
      gotResult.current = true;
      setConfirmLeave(false);
      const result: LegendsResult = event.data.result;
      settleResult(activeAttempt, result);
    }
    window.addEventListener('message', finish);
    dialog.current?.showModal();
    const modal = dialog.current;
    return () => {
      window.removeEventListener('message', finish);
      modal?.close();
      try { sessionStorage.removeItem(attemptKey(token)); } catch { /* Unavailable storage is handled when launching. */ }
    };
  }, [attempt, key]);

  function launch(scenario: Scenario, squadTarget?: SquadTarget) {
    try {
      const state = squadTarget ? loadLegends(localStorage, key) : saveRef.current;
      if (squadTarget) {
        saveRef.current = state;
        setSave(state);
        const receiver = scenario.id === GHOST_SCENARIO.id;
        const earned = receiver ? ghostTraitWins(state, squadTarget.id) >= GHOST_TRAIT_WINS
          : workhorseProgress(state, squadTarget.id) >= WORKHORSE_YARDS;
        if (state.lineup[squadTarget.slot] !== squadTarget.id || earned) {
          setAttempt(null);
          setNotice(receiver ? 'Your receiver or Clutch Receiver progress changed. Review My Squad before starting Ghost Drive.'
            : 'Your halfback or Workhorse progress changed. Review My Squad before starting the drill.');
          return;
        }
      }
      const boss = scenario.id === CAMP_BOSS.id;
      if (!state.starterOpened || (scenario.id >= 0 && scenario.id !== state.complete) ||
          (boss && state.complete < CAMP_BOSS_UNLOCK)) return;
      const token = crypto.randomUUID();
      sessionStorage.setItem(attemptKey(token), JSON.stringify({ scenario, squad: gameSquad(state), ghost: scenario.id === GHOST_SCENARIO.id, boss }));
      gotResult.current = false;
      pendingResult.current = null;
      setNotice('');
      setFieldFailed(false);
      setConfirmLeave(false);
      setOutcome(null);
      setAttempt({ token, scenario, lineup: [...state.lineup], squadTarget, ghostTargetMs: state.ghostBest?.elapsedMs });
    } catch {
      setNotice('The field could not start. Check that browser storage is available.');
    }
  }
  function selectSection(next: typeof section) {
    setNotice('');
    setSection(next);
  }
  const next = CAMPAIGN[save.complete];
  const unclaimedChapters = CHAPTERS.map((_, n) => n)
    .filter(n => save.complete >= (n + 1) * 10 && !save.chapterClaims.includes(n));
  const depthChart = save.starterOpened ? save : starterPreview;
  const selectedStarter = CARD_BY_ID.get(depthChart.lineup[slot])!;
  const currentCard = save.lineup[slot];
  const owned = save.owned[currentCard];
  const startingQB = CARD_BY_ID.get(save.lineup[POSITIONS.indexOf('QB')]);
  const showChemistry = save.starterOpened && (selectedStarter.position === 'QB' || selectedStarter.position === 'WR');
  const receiverWins = ghostTraitWins(save, currentCard);
  const ghostAttempt = attempt?.scenario.id === GHOST_SCENARIO.id;
  const targetReceiverEarned = ghostAttempt && attempt.squadTarget && ghostTraitWins(save, attempt.squadTarget.id) >= GHOST_TRAIT_WINS;
  const bossAttempt = attempt?.scenario.id === CAMP_BOSS.id;
  const bossReward = CAMP_BOSS_REWARDS.find(reward => reward.id === save.bossReward);
  const upgrade = trainingOffer(save, slot);
  const candidateIds = Object.keys(save.owned).filter(id => CARD_BY_ID.get(id)?.position === POSITIONS[slot])
    .sort((a, b) => playerOverall(save, b) - playerOverall(save, a) || a.localeCompare(b));
  const exchangeTarget = exchangeCardId(position);
  const tradeCost = section === 'Exchange' ? exchangeCost(save) : [];
  const spareCount = section === 'Exchange' ? duplicates(save) : 0;
  const offer = PACK_TIERS[selectedTier];
  const available = packOptionCount(position, selectedTier) >= 3;
  const pendingTier = save.pack ? packTier(save.pack) : null;
  const choiceCount = save.pack?.choices?.length ?? 3;
  const priceLabel = (tier: PackTier) => payment === 'coins'
    ? format.format(PACK_TIERS[tier].coins) + ' BK Coins'
    : usd.format(PACK_TIERS[tier].usdCents / 100);
  const chapterReward = (n: number, returnFocusToPack = false) => <div className="bkl-reward">
    <h3><Gift aria-hidden="true"/> {n === CHAPTERS.length ? 'Legacy Pack' : 'Chapter Pack'}</h3>
    <p>Choose one player for your squad.</p>
    <div className="bkl-cards">{chapterChoices(n).map(id =>
      <PlayerCard key={id} id={id} action="Claim" onAction={event => {
        const claimed = change(state => claimChapter(state, n, id), 'Player added to your collection.');
        if (claimed === 'saved' && returnFocusToPack) {
          const pack = event.currentTarget.closest('details');
          if (pack) {
            pack.open = false;
            pack.querySelector('summary')?.focus();
          }
        }
      }}/>)}</div>
  </div>;
  const nextAfterWin = outcome?.saveStatus === 'saved' && attempt && attempt.scenario.id >= 0 &&
    next?.id === attempt.scenario.id + 1 ? next : undefined;
  const resultPacks = outcome?.saveStatus === 'saved' && attempt && attempt.scenario.id % 10 === 9
    ? [Math.floor(attempt.scenario.id / 10), ...(attempt.scenario.id === CAMPAIGN.length - 1 ? [CHAPTERS.length] : [])]
    : [];

  return <div className="bkl" data-testid="bk-legends">
    <header className="bkl-header">
      <button type="button" onClick={onBack}><ArrowLeft aria-hidden="true"/> Back</button>
      <strong>BK Legends</strong>
      <span title="BK Legends campaign balance on this device"><Coins aria-hidden="true"/> {format.format(save.coins)} <small>BK Coins</small></span>
    </header>
    <nav className="bkl-tabs" aria-label="BK Legends sections">{sections.map(item =>
      <button key={item} type="button" aria-pressed={section === item} onClick={() => selectSection(item)}>{item}</button>)}</nav>
    {notice && !attempt && <p className="bkl-notice" role="status">{notice}</p>}
    {!save.starterOpened && section !== 'My Squad' ? <section className="bkl-hero bkl-campaign-art">
      <p>BK Legends</p><h1>Road to<br/><em>Legend</em></h1>
      <span>Build a squad and take it through 80 challenges.</span>
      <button className="bkl-gold" onClick={() => change(openStarter, 'Your starting lineup is ready.')}>Open free Starter Pack <ArrowRight aria-hidden="true"/></button>
    </section> : <>
      {section === 'Campaign' && <>
        <section className="bkl-hero bkl-campaign-art">
          <p>BK Legends campaign</p><h1>Road to<br/><em>Legend</em></h1>
          <span>{save.complete} / {CAMPAIGN.length} complete</span>
          <progress max={CAMPAIGN.length} value={save.complete} aria-label="Campaign progress"/>
        </section>
        {next ? <section className="bkl-panel bkl-next">
          <p className="bkl-kicker">Next challenge</p><h2>{next.title}</h2>
          <p>{goalText(next)}</p><p className="bkl-muted">{next.defending ? 'Defense' : 'Offense'} · {opponentName(next)} · {next.clock}s · {next.defending ? 'Opponent at your ' + (100 - next.ball) : (next.ball >= 50 ? 'Opponent ' + (100 - next.ball) : 'Own ' + next.ball)} yard line</p>
          <dl className="bkl-starting-situation" aria-label="Starting situation">
            <div><dt>Starting score</dt><dd>BK Legends {next.score}–{next.awayScore}</dd></div>
            <div><dt>Your timeouts</dt><dd>{next.timeouts}</dd></div>
          </dl>
          <strong className="bkl-prize"><Coins aria-hidden="true"/> {format.format(FIRST_CLEAR_COINS)} BK Coins <small>First clear</small></strong>
          <button className="bkl-gold" onClick={() => launch(next)}>Play challenge <ArrowRight aria-hidden="true"/></button>
        </section> : <section className="bkl-panel"><h2><Trophy aria-hidden="true"/> Road to Legend complete</h2>{save.legacyClaimed ? <p>Legacy Pack claimed.</p> : chapterReward(CHAPTERS.length)}</section>}
        <section className="bkl-panel bkl-boss" aria-labelledby="bkl-boss-heading">
          <p className="bkl-kicker"><Trophy aria-hidden="true"/> Training Camp Boss</p>
          <h2 id="bkl-boss-heading">{CAMP_BOSS.title}</h2>
          <p>{opponentName(CAMP_BOSS)} mixes six-man rushes with coverage drops.</p>
          <p>Down {CAMP_BOSS.awayScore}–{CAMP_BOSS.score} · {CAMP_BOSS.clock}s · Opponent’s {100 - CAMP_BOSS.ball} · One timeout</p>
          {save.complete < CAMP_BOSS_UNLOCK ? <p><Lock size={16} aria-hidden="true"/> Finish Training Camp to unlock.</p> : <>
            <p>Try Quick Slants against pressure. If the linebackers drop, check the intermediate routes before throwing to the back.</p>
            {bossReward ? <p><strong>{CARD_BY_ID.get(bossReward.id)?.name}</strong> earned the Summit specialist bonus.</p> : save.bossCleared ? <>
              <h3>Choose your boss reward</h3>
              <div className="bkl-boss-options">{CAMP_BOSS_REWARDS.map(reward => {
                const card = CARD_BY_ID.get(reward.id)!;
                return <article key={reward.id}>
                  <p className="bkl-kicker">{reward.label}</p>
                  <h4>{card.name}</h4>
                  <p>{card.position} · {card.overall} OVR · +{BOSS_REWARD_BONUS} {reward.stat}, up to 97</p>
                  <button type="button" onClick={() => change(state => claimBossReward(state, reward.id), 'Boss reward claimed. Equip the player in My Squad.')}>
                    Claim {card.name}
                  </button>
                </article>;
              })}</div>
            </> : <p>Win the drive and choose one specialist for your squad.</p>}
            <button className="bkl-gold" type="button" onClick={() => launch(CAMP_BOSS)}>
              {save.bossCleared ? 'Replay Summit Blitz' : 'Play Summit Blitz'} <ArrowRight aria-hidden="true"/>
            </button>
          </>}
        </section>
        <section className="bkl-panel bkl-ghost" aria-labelledby="bkl-ghost-heading">
          <h2 id="bkl-ghost-heading">Ghost Drive</h2>
          <p>Down 21–17 with 55 seconds left. Start at the opponent’s 25 and score on one drive.</p>
          {save.ghostBest && <GhostDriveSummary drive={save.ghostBest}/>}
          <button className="bkl-gold" type="button" onClick={() => launch(GHOST_SCENARIO)}>
            {save.ghostBest ? 'Beat your best' : 'Play The Winning Drive'} <ArrowRight aria-hidden="true"/>
          </button>
          <p>Earn Clutch Receiver with {GHOST_TRAIT_YARDS}+ receiving yards in {GHOST_TRAIT_WINS} Ghost Drive wins with the same receiver.</p>
        </section>
        {unclaimedChapters.length > 0 && <section className="bkl-panel bkl-chapter-rewards" aria-labelledby="bkl-chapter-rewards">
          <h2 id="bkl-chapter-rewards">Unclaimed chapter packs</h2>
          {unclaimedChapters.map(n => <details key={n}>
            <summary>{CHAPTERS[n]} Pack</summary>
            {chapterReward(n)}
          </details>)}
        </section>}
        <div className="bkl-heading"><h2>Campaign Map</h2><span>{CHAPTERS.length} chapters</span></div>
        <div className="bkl-map">{CHAPTERS.map((name, n) => {
          const complete = Math.max(0, Math.min(10, save.complete - n * 10)), locked = save.complete < n * 10, expanded = chapter === n && !locked;
          return <section key={name}>
            <button className="bkl-chapter" type="button" disabled={locked} aria-expanded={expanded} aria-controls={locked ? undefined : 'bkl-chapter-' + n} onClick={() => setChapter(expanded ? -1 : n)}>
              <span className="bkl-step">{locked ? <Lock aria-label="Locked"/> : complete === 10 ? <Check aria-label="Complete"/> : String(n + 1).padStart(2, '0')}</span>
              <strong>{name}</strong><span>{complete} / 10</span>{!locked && <ChevronDown aria-hidden="true"/>}
            </button>
            <div id={'bkl-chapter-' + n} hidden={!expanded} className="bkl-chapter-body">
              {expanded && <><ol>{CAMPAIGN.slice(n * 10, n * 10 + 10).map(scenario => <li key={scenario.id}><span>{scenario.title}</span>{scenario.id < save.complete ? <Check aria-label="Complete"/> : scenario.id === save.complete ? <button onClick={() => launch(scenario)}>Play</button> : <Lock aria-label="Locked"/>}</li>)}</ol>
              {complete === 10 && <p>{save.chapterClaims.includes(n) ? 'Chapter Pack claimed.' : 'Chapter Pack ready to claim.'}</p>}</>}
            </div>
          </section>;
        })}</div>
      </>}
      {section === 'My Squad' && <section className="bkl-squad-board">
        <header className="bkl-depth-banner">
          <h1>Depth Chart</h1>
          <p><strong>{squadOverall(depthChart)}</strong> Team OVR</p>
        </header>
        <div className="bkl-tabs bkl-depth-tabs" aria-label="Lineup groups">{groups.map((item, n) => <button key={item} aria-pressed={item === group} onClick={() => { setGroup(item); setSlot([5, 17, 23][n]); }}>{item}</button>)}</div>
        <ul className="bkl-depth-field" aria-label={group + ' starters'}>{formation[group].map((row, rowIndex) =>
          <li key={rowIndex} className="bkl-depth-row">
            {row.map(index => {
              const id = depthChart.lineup[index];
              const card = CARD_BY_ID.get(id)!;
              const overall = playerOverall(depthChart, id);
              return <button type="button" key={index} aria-pressed={slot === index}
                aria-label={depthLabels[index] + ' ' + card.name + ', ' + overall + ' overall'} onClick={() => setSlot(index)}>
                <DepthPortrait id={id}/>
                <span className="bkl-depth-name">{card.name[0]}. {card.lastName}</span>
                <span className="bkl-depth-rating"><b>{depthLabels[index]}</b><strong>{overall}</strong></span>
              </button>;
            })}
          </li>
        )}</ul>
        <div className="bkl-depth-selected">
          <DepthPortrait id={selectedStarter.id}/>
          <div><h2>{depthLabels[slot]} · {selectedStarter.name}</h2><p>{save.starterOpened ? 'Starter' : 'Projected starter'} · #{selectedStarter.number}{showChemistry && ' · ' + selectedStarter.team}</p></div>
          <strong>{playerOverall(depthChart, selectedStarter.id)} <small>OVR</small></strong>
        </div>
        {showChemistry && <section className="bkl-ghost-trait" aria-label="Passing chemistry">
          <h3>Passing chemistry</h3>
          <p>Starting WRs from the QB’s team gain +{PASSING_CHEMISTRY_BONUS} catching, up to 97.</p>
          <p>Starting QB · {startingQB?.name} · {startingQB?.team}</p>
          <p>Linked receivers · {chemistrySummary(save)}</p>
        </section>}
        {owned && selectedStarter.position === 'HB' && <section className="bkl-ghost-trait" aria-label="Workhorse">
          <p><strong>Workhorse</strong> · {workhorseStatus(save, currentCard)}</p>
          {workhorseProgress(save, currentCard) < WORKHORSE_YARDS && <button type="button" onClick={() => launch(rushingSession, { slot, id: currentCard })}>
            Play Rushing Session
          </button>}
        </section>}
        {owned && selectedStarter.position === 'WR' && <section className="bkl-ghost-trait" aria-label="Clutch Receiver">
          <p><strong>Clutch Receiver</strong> · {receiverWins === GHOST_TRAIT_WINS
            ? `+${GHOST_TRAIT_BONUS} catching in BK Legends, up to 97`
            : `${receiverWins}/${GHOST_TRAIT_WINS} qualifying Ghost Drive wins`}</p>
          {receiverWins < GHOST_TRAIT_WINS && <>
            <p>Gain {GHOST_TRAIT_YARDS}+ receiving yards with {selectedStarter.name} and score the winning touchdown on the same drive.</p>
            <button type="button" onClick={() => launch(GHOST_SCENARIO, { slot, id: currentCard })}>Play Ghost Drive</button>
          </>}
        </section>}
        {owned && bossReward?.id === currentCard && <p className="bkl-ghost-trait">
          <strong>Summit specialist</strong> · +{BOSS_REWARD_BONUS} {bossReward.stat}, up to 97
        </p>}
        {!save.starterOpened && <button className="bkl-gold" onClick={() => change(openStarter, 'Your starting lineup is ready.')}>Open free Starter Pack <ArrowRight aria-hidden="true"/></button>}
        {owned && <div className="bkl-upgrade">
          <strong>{CARD_BY_ID.get(currentCard)?.name} · Level {owned.level + 1}</strong>
          <span>{format.format(save.training)} Training Points</span>
          {upgrade === null ? <span>Max level</span> : <>
            <span>{upgrade.overall} → {upgrade.nextOverall} OVR</span>
            {owned.level >= 1 && owned.clears < 3 && <span>Clear 3 challenges or drills with this player starting · {owned.clears}/3</span>}
            <button className="bkl-gold" disabled={save.training < upgrade.cost || (owned.level >= 1 && owned.clears < 3)} onClick={() => {
              const status = change(state => trainCard(state, currentCard, upgrade),
                `${selectedStarter.name} upgraded to ${upgrade.nextOverall} OVR for ${upgrade.cost} Training Points.`);
              if (status === 'unchanged') setNotice('Your squad or Training Points changed. Review the updated upgrade.');
            }}>Upgrade · {upgrade.cost} Training Points</button>
          </>}
        </div>}
        {save.starterOpened && <section className="bkl-depth-reserves" aria-label={depthLabels[slot] + ' depth'}>
          <h3>Available depth</h3>
          {candidateIds.length === 1 ? <p>No other players at this position yet.</p> : candidateIds.filter(id => id !== currentCard).map(id => {
            const card = CARD_BY_ID.get(id)!;
            const startingSlot = save.lineup.indexOf(id);
            return <div key={id} className="bkl-depth-reserve">
              <DepthPortrait id={id}/>
              <div><strong>{card.name}</strong><p>{startingSlot >= 0 ? 'Starting at ' + depthLabels[startingSlot] : 'Backup'} · {playerOverall(save, id)} OVR</p>
                {showChemistry && <p>{card.team} · Links if started: {chemistrySummary(equip(save, slot, id))}</p>}
              </div>
              <button type="button" onClick={() => change(state => equip(state, slot, id), 'Starting lineup updated.')}>Start</button>
            </div>;
          })}
        </section>}
      </section>}
      {section === 'Packs' && <section className="bkl-panel bkl-pack-showcase">
        <header className="bkl-pack-heading">
          <p className="bkl-kicker"><Gift aria-hidden="true"/> BK Legends</p>
          <h1>{pendingTier ? 'Player Packs' : 'Choose Your Pack'}</h1>
          <p>{save.pack?.position ?? position} only · {choiceCount === 0 ? 'No players available' : choiceCount === 1 ? '1 player available' : `Pick 1 of ${choiceCount} players`}</p>
        </header>
        {!save.pack && <>
          <div className="bkl-tabs bkl-pack-positions" aria-label="Pack positions">
            {PACK_POSITIONS.map(item => <button key={item} type="button" aria-pressed={position === item} onClick={() => setPosition(item)}>{item}</button>)}
          </div>
          <div className="bkl-pack-payment" role="group" aria-label="Payment method">
            <button type="button" aria-pressed={payment === 'coins'} onClick={() => setPayment('coins')}>BK Coins</button>
            <button type="button" aria-pressed={payment === 'usd'} onClick={() => setPayment('usd')}>USD</button>
          </div>
          <div className="bkl-pack-options" role="group" aria-label="Pack tiers">
            {PACK_TIER_IDS.map(tier => <button key={tier} type="button" aria-pressed={selectedTier === tier} onClick={() => setSelectedTier(tier)}>
              <img src={'/images/bk-legends-pack-' + tier + '.webp'} alt="" width={240} height={400}/>
              <strong>{PACK_TIERS[tier].label}</strong>
              <span>{PACK_TIERS[tier].floor}+ OVR</span>
              <span className="bkl-pack-cost">{priceLabel(tier)}</span>
              {packOptionCount(position, tier) < 3 && <small>Unavailable at {position}</small>}
            </button>)}
          </div>
          <dl className="bkl-pack-summary">
            {payment === 'coins' && <div><dt>Your balance</dt><dd>{format.format(save.coins)} BK Coins</dd></div>}
            <div><dt>{offer.label} {position} Pack</dt><dd>{priceLabel(selectedTier)}</dd></div>
            {payment === 'coins' && available && save.coins >= offer.coins && <div><dt>Balance after purchase</dt><dd>{format.format(save.coins - offer.coins)} BK Coins</dd></div>}
          </dl>
          {!available && <p className="bkl-pack-note">Choose a different position or tier. This pack needs three eligible players.</p>}
          {payment === 'usd' ? <>
            <button type="button" className="bkl-gold" disabled>Continue to payment</button>
            <p className="bkl-pack-note">USD checkout is unavailable. Switch to BK Coins to buy a pack.</p>
          </> : <>
            <button type="button" className="bkl-gold" disabled={!available || save.coins < offer.coins}
              onClick={() => change(state => buyPack(state, position, selectedTier), 'Pack added. Open it when you’re ready.')}>Buy {offer.label} {position} Pack <ArrowRight aria-hidden="true"/></button>
            {available && save.coins < offer.coins && <p className="bkl-pack-note">Earn {format.format(offer.coins - save.coins)} more BK Coins in Road to Legend.</p>}
          </>}
        </>}
        {save.pack?.choices ? <section className="bkl-pack-reveal" aria-label="Choose your player">
          <h2>{save.pack.choices.length ? 'Choose your player' : 'Choose a replacement pack'}</h2>
          {save.pack.restored && <p>Some original pack choices are no longer available. Your pack has been updated at no charge.</p>}
          <div className="bkl-pack-player-grid">{save.pack.choices.map(id => {
            const card = CARD_BY_ID.get(id)!;
            const claimed = claimPack(save, id);
            const overall = playerOverall(claimed, id);
            const copies = claimed.owned[id].copies;
            const previousOverall = save.owned[id] && playerOverall(save, id);
            return <article className="bkl-pack-choice" key={id}>
              <DepthPortrait id={id}/>
              <strong>{previousOverall !== undefined && previousOverall < overall ? `${previousOverall} → ` : ''}{overall} OVR</strong>
              <h3>{card.name}</h3>
              <p>{copies === 1 ? 'New player' : `Copy ${copies} · +1 spare`}</p>
              <button type="button" aria-label={'Claim ' + card.name} onClick={() => {
                if (change(state => claimPack(state, id)) !== 'saved') return;
                const saved = saveRef.current;
                const total = saved.owned[id].copies;
                setNotice(`${card.name} claimed at ${playerOverall(saved, id)} OVR. ${total === 1 ? 'New to your collection.' : `${total} copies owned.`}`);
              }}>Claim</button>
            </article>;
          })}</div>
          {save.pack.restored && save.pack.choices.length < 3 && pendingTier && <div>
            <p>Exchange this pack for a sealed {PACK_TIERS[pendingTier].label} pack at another position for free.</p>
            <div className="bkl-tabs bkl-pack-positions" role="group" aria-label="Replacement pack positions">
              {PACK_POSITIONS.filter(item => item !== save.pack!.position && packOptionCount(item, pendingTier) >= 3)
                .map(item => <button key={item} type="button" aria-label={'Exchange for ' + item + ' pack'}
                  onClick={() => change(state => swapIncompletePack(state, item), 'Replacement pack ready to open.')}>{item}</button>)}
            </div>
          </div>}
        </section> : save.pack && pendingTier && <>
          <img className="bkl-pack-sealed" src={'/images/bk-legends-pack-' + pendingTier + '.webp'} alt="" width={240} height={400}/>
          <h2>{save.pack.position} {PACK_TIERS[pendingTier].label} Pack</h2>
          {pendingTier === 'good' && packOptionCount(save.pack.position, 'elite') >= 3 &&
            <button type="button" disabled={save.coins < PREMIUM_PRICE} onClick={() => change(boostPack, 'Elite Pack ready to open.')}>Upgrade to Elite · {format.format(PREMIUM_PRICE)} BK Coins</button>}
          <button type="button" className="bkl-gold" onClick={() => change(state => revealPack(state))}>Open pack <ArrowRight aria-hidden="true"/></button>
        </>}
      </section>}
      {section === 'Training' && <section className="bkl-panel bkl-art-panel">
        <header className="bkl-tab-art bkl-training-art">
          <p className="bkl-kicker"><Dumbbell aria-hidden="true"/> {format.format(save.training)} Training Points</p>
          <h1>Training Ground</h1>
        </header>
        <p>Win a drill to earn 100 Training Points. Spend them in My Squad to upgrade a starter.</p>
        <div className="bkl-drills">{TRAINING.map(drill => <div key={drill.id}><div><h2>{drill.title}</h2><p>{goalText(drill)}</p>
          {drill.id === RUSH_SESSION_ID && <p>Win with {WORKHORSE_YARDS} team rushing yards in one game to unlock Workhorse (+{WORKHORSE_BONUS} break tackle) for your starting HB.</p>}
        </div><button onClick={() => launch(drill)}>Play drill</button></div>)}</div>
      </section>}
      {section === 'Exchange' && <section className="bkl-panel bkl-art-panel">
        <header className="bkl-tab-art bkl-exchange-art">
          <p className="bkl-kicker"><Shield aria-hidden="true"/> {spareCount} spare {spareCount === 1 ? 'copy' : 'copies'}</p>
          <h1>Player Exchange</h1>
        </header>
        <p>Exchange 3 spare copies for the player shown. Your first copy of every card stays in your collection.</p>
        <PositionPicker position={position} onChange={setPosition}/>
        {exchangeTarget && !save.owned[exchangeTarget] && (tradeCost.length
          ? <div><h3>Copies you’ll trade</h3><ul>{tradeCost.map(item => <li key={item.id}>
              {CARD_BY_ID.get(item.id)?.name ?? `Retired player (${item.id})`} × {item.copies}
            </li>)}</ul></div>
          : <p>You need {3 - spareCount} more spare {3 - spareCount === 1 ? 'copy' : 'copies'} for this exchange.</p>)}
        {exchangeTarget && <PlayerCard id={exchangeTarget} action={save.owned[exchangeTarget] ? 'Already owned' : 'Exchange 3 spare copies'}
          disabled={Boolean(save.owned[exchangeTarget]) || !tradeCost.length} onAction={() => {
            const name = CARD_BY_ID.get(exchangeTarget)!.name;
            const status = change(state => exchangeCard(state, position, tradeCost), `Exchange complete. ${name} added to your collection.`);
            if (status === 'unchanged') setNotice('Your collection changed. Review the updated exchange.');
          }}/>}
      </section>}
    </>}
    <p className="bkl-save-note">BK Legends progress and campaign coins are saved on this device.</p>
    {attempt && <dialog ref={dialog} className="bkl-field" aria-label={attempt.scenario.title} onCancel={event => { event.preventDefault(); requestLeave(); }}>
      <header><span><strong>{attempt.scenario.title}</strong><small>{ghostAttempt && save.ghostBest && !outcome
        ? `Best to beat · ${driveTime(save.ghostBest.elapsedMs)} · ${save.ghostBest.plays} plays`
        : goalText(attempt.scenario)}</small></span>
        <button aria-label="Leave challenge" onPointerDown={event => {
          // Keep focus in the field until the confirmation makes it inert.
          if (field.current && document.activeElement === field.current) event.preventDefault();
        }} onClick={requestLeave}><X aria-hidden="true"/></button></header>
      {outcome ? <div className="bkl-field-result"><h2>{outcome.passed ? 'Challenge cleared' : 'Objective incomplete'}</h2>
        <p>Final score · BK Legends {outcome.result.homeScore}–{outcome.result.awayScore} {opponentName(attempt.scenario)}</p>
        <dl className="bkl-field-stats" aria-label="Challenge stats">
          <div><dt>Passing yards</dt><dd>{outcome.result.passYards}{attempt.scenario.goal === 'pass' ? ` / ${attempt.scenario.target}` : ''}</dd></div>
          <div><dt>Rushing yards</dt><dd>{outcome.result.rushYards}{attempt.scenario.goal === 'rush' ? ` / ${attempt.scenario.target}` : ''}</dd></div>
          <div><dt>{attempt.scenario.goal === 'shutout' ? 'Points allowed' : 'Plays'}</dt><dd>{attempt.scenario.goal === 'shutout' ? outcome.result.awayScore - attempt.scenario.awayScore : outcome.result.plays}</dd></div>
        </dl>
        {attempt.scenario.id === RUSH_SESSION_ID && outcome.saveStatus === 'saved' && <p>
          {CARD_BY_ID.get(attempt.lineup[POSITIONS.indexOf('HB')])?.name} · Workhorse · {workhorseStatus(save, attempt.lineup[POSITIONS.indexOf('HB')])}
        </p>}
        {ghostAttempt && <>
          {outcome.result.ghost && <p>{outcome.newBest ? 'New personal best' : 'Drive time'} · {driveTime(outcome.result.ghost.drive.elapsedMs)}
            {attempt.ghostTargetMs !== undefined && ` · Target ${driveTime(attempt.ghostTargetMs)}`}</p>}
          {outcome.receiverProgress?.map(({ id, wins }) => <strong key={id}>{CARD_BY_ID.get(id)?.name}
            {wins === GHOST_TRAIT_WINS ? ' earned Clutch Receiver.' : ` · Clutch Receiver ${wins}/${GHOST_TRAIT_WINS}`}</strong>)}
        </>}
        {!outcome.passed && <p>{goalText(attempt.scenario)}</p>}
        {outcome.passed && bossAttempt && save.bossCleared &&
          <p>{save.bossReward ? 'Boss reward already claimed.' : 'Boss beaten. Choose your specialist in Campaign.'}</p>}
        {outcome.saveStatus === 'saved' && !ghostAttempt && !bossAttempt &&
          <strong>{attempt.scenario.id < 0 ? '+100 Training Points' : '+1,000 BK Coins'}</strong>}
        {outcome.saveStatus === 'unchanged' && !ghostAttempt && !(bossAttempt && save.bossCleared) &&
          <p>This attempt did not add a new reward.</p>}
        {resultPacks.length > 0 && <p>
          {resultPacks.length === 2 ? 'Chapter Pack and Legacy Pack unlocked.' : 'Chapter Pack unlocked.'}
        </p>}
        {resultPacks.map(n => {
          const legacy = n === CHAPTERS.length;
          const name = legacy ? 'Legacy Pack' : CHAPTERS[n] + ' Pack';
          const claimed = legacy ? save.legacyClaimed : save.chapterClaims.includes(n);
          return <details key={n} className="bkl-result-reward">
            <summary>{claimed ? name + ' claimed' : 'Claim ' + name}</summary>
            {claimed ? <p>Player added to your collection.</p> : chapterReward(n, true)}
          </details>;
        })}
        {notice && <p className="bkl-notice" role="status">{notice}</p>}
        {outcome.saveStatus === 'unavailable' && <button className="bkl-gold" onClick={retryResultSave}>Retry saving result</button>}
        {(ghostAttempt || !outcome.passed) && !targetReceiverEarned && outcome.saveStatus !== 'unavailable' && <button onClick={() => launch(attempt.scenario, attempt.squadTarget)}>{ghostAttempt && outcome.passed ? 'Play again' : 'Try again'}</button>}
        {nextAfterWin && <button className="bkl-gold" onClick={() => launch(nextAfterWin)}>Play next · {nextAfterWin.title}</button>}
        <button className={nextAfterWin ? undefined : 'bkl-gold'} onClick={requestLeave}>{ghostAttempt && attempt.squadTarget ? 'Back to My Squad' : 'Back to BK Legends'}</button>
      </div> : fieldFailed ? <div className="bkl-field-result"><h2>The field couldn’t load</h2>{notice && <p role="status">{notice}</p>}<button className="bkl-gold" onClick={() => launch(attempt.scenario, attempt.squadTarget)}>Try again</button></div>
        : <iframe key={attempt.token} ref={field} inert={confirmLeave} title="BK Legends 3D football field" src={fieldUrl(attempt)} allow="fullscreen; autoplay"/>}
      {confirmLeave && <dialog className="bkl-leave" ref={leaveDialog} aria-labelledby="bkl-leave-title" aria-describedby="bkl-leave-description"
        onCancel={event => { event.preventDefault(); event.stopPropagation(); setConfirmLeave(false); }}>
        <h2 id="bkl-leave-title">{outcome ? 'Leave without saving?' : 'Leave this challenge?'}</h2>
        <p id="bkl-leave-description">{outcome ? 'Leaving will discard this unsaved result and its reward.' : 'Leaving ends this attempt. You can restart the challenge from the beginning.'}</p>
        <button type="button" className="bkl-gold" autoFocus onClick={() => setConfirmLeave(false)}>{outcome ? 'Keep result' : 'Keep playing'}</button>
        <button type="button" onClick={() => { setConfirmLeave(false); setAttempt(null); }}>{outcome ? 'Leave without saving' : 'Leave challenge'}</button>
      </dialog>}
    </dialog>}
  </div>;
}

function GhostDriveSummary({ drive }: { drive: NonNullable<LegendsState['ghostBest']> }) {
  return <details className="bkl-ghost-summary">
    <summary>Personal best · {driveTime(drive.elapsedMs)} · {drive.plays} {drive.plays === 1 ? 'play' : 'plays'}</summary>
    <ol>{drive.steps.map((step, index) => <li key={index}>
      <span>{step.reason}{step.gain !== null && ` · ${step.gain} yd`}</span><time dateTime={`PT${step.elapsedMs / 1000}S`}>{driveTime(step.elapsedMs)}</time>
    </li>)}</ol>
  </details>;
}

function PositionPicker({ position, onChange }: { position: Position; onChange: (value: Position) => void }) {
  return <label className="bkl-position">Position <select value={position} onChange={event => onChange(event.target.value as Position)}>
    {PACK_POSITIONS.map(item => <option key={item}>{item}</option>)}
  </select></label>;
}

function PlayerCard({ id, overall, action, onAction, disabled }: { id: string; overall?: number; action: string; onAction: React.MouseEventHandler<HTMLButtonElement>; disabled?: boolean }) {
  const card = CARD_BY_ID.get(id);
  if (!card) return null;
  return <article className="bkl-player"><span><b>{overall ?? card.overall}</b> OVR · {card.position}</span><h3>{card.name}</h3>
    <button type="button" disabled={disabled} onClick={onAction}>{action}</button></article>;
}
