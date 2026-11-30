import {reportArenaDrive, exitArenaDrive} from '../football-arena-bridge.js';
import {inMiniChallenge, reportMiniChallenge} from '../mini-challenge-bridge.js';
import { miniClock } from './mini-games.js?v=football-arena-4';
import { fieldGoalDistance } from './five-minute.js?v=film-room-1';
import { allowFiveMinuteFilmRoom, buildFiveMinuteFilmRoom } from './five-minute-film-room.js';
const $ = id => document.getElementById(id);
const setHudText=(node,value)=>{const text=String(value);if(node.textContent!==text)node.textContent=text};
const spot = ball => ball < 50 ? `OWN ${ball}` : ball === 50 ? 'MIDFIELD' : `OPP ${100 - ball}`;
const node = (tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
function renderFilmRoom(config, session, drive) {
  const { moments, tip } = buildFiveMinuteFilmRoom(session.log, session.stats, { home: drive.score, away: session.awayScore });
  const section = node('section');
  section.id = 'fiveMinuteFilmRoom';
  section.setAttribute('aria-labelledby', 'filmRoomTitle');
  const title = node('h2', 'Film Room');
  title.id = 'filmRoomTitle';
  section.append(title);

  if (moments.length) {
    const list = node('ol');
    for (const { entry, label, side, scores } of moments) {
      const item = node('li');
      const heading = node('div', null, 'film-moment-heading');
      heading.append(node('strong', label));
      if (scores) heading.append(node('span', `${config.matchup.home.abbr} ${scores.home}–${scores.away} ${config.matchup.away.abbr}`, 'film-moment-score'));
      const clock = entry.overtime ? 'OT' + entry.overtime : miniClock(entry.clock);
      item.append(heading, node('p', `${clock} · ${config.matchup[side].abbr}`, 'film-moment-time'));
      let detail = entry.reason;
      if (entry.film?.kind === 'touchdown' && side !== entry.side) detail = 'Punt return touchdown';
      else if (detail === 'TURNOVER ON DOWNS' || detail === 'INTERCEPTED') detail = `${config.matchup[side].abbr} lost possession`;
      item.append(node('p', detail + (entry.gain == null ? '' : ` · ${entry.gain > 0 ? '+' : ''}${entry.gain} YDS`)));
      list.append(item);
    }
    section.append(list);
  } else {
    section.append(node('p', 'No turning points were recorded.'));
  }

  const focus = node('div', null, 'film-rematch-focus');
  focus.append(
    node('h3', 'Rematch focus'),
    node('p', tip || 'Use Rematch to play the same matchup again.'),
  );
  section.append(focus);
  return section;
}

export function createFullGameUI(config, actions) {
  const arena = config.mode === 'arena';
  const filmRoomEnabled = allowFiveMinuteFilmRoom(config, inMiniChallenge());
  const name = config.legendsTitle || (arena ? `Football H2H · Drive ${config.driveNumber}/3` : config.mode === 'two-minute' ? 'Two-Minute Warning' : 'Five-Minute Game');
  document.body.classList.add('mini-game', 'full-game');
  document.title = 'Ball Knower | '+name;
  $('game').setAttribute('aria-label', name+' football field');
  $('loading').querySelector('span').textContent = 'Preparing '+name+'…';
  $('rotate').querySelector('p').textContent = 'Rotate your phone to play '+name+'.';
  $('pause').setAttribute('aria-label', 'Pause '+name);
  $('paused').querySelector('.eyebrow').textContent = `${name.toUpperCase()} · ${config.level.name.toUpperCase()}`;
  setHudText($('restart'),'REMATCH');
  if(arena) $('restart').hidden = true;
  for (const side of ['home','away']) {
    const team = config.matchup[side], club = document.querySelector('.club.' + side);
    club.querySelector('b').textContent = team.name.split(' ').at(-1).toUpperCase(); club.querySelector('.crest').textContent = team.abbr;
    club.setAttribute('aria-label', team.name); club.style.borderBottomColor = team.secondary;
  }
  for (const link of document.querySelectorAll('a[href="/"]')) { link.href = '/?miniGames=1'; link.setAttribute('aria-label','Back to Mini Games'); if (!link.classList.contains('icon')) link.textContent = 'Pick New Teams'; }
  if (config.legendsTitle) {
    for (const link of document.querySelectorAll('a[href="/?miniGames=1"]')) {
      link.removeAttribute('href');
      link.style.display = 'none';
    }
  }
  if(arena) for(const link of document.querySelectorAll('a[href="/?miniGames=1"]')) { if(!link.classList.contains('icon')) link.textContent = 'Back to match'; link.setAttribute('aria-label', 'Back to match'); link.onclick = event => {event.preventDefault();exitArenaDrive();}; }
  const toolbar = node('div'); toolbar.id = 'miniActions';
  toolbar.innerHTML = '<span></span><div><button id="miniTimeout" type="button">TIMEOUT · 3</button><button id="miniSpike" type="button">SPIKE</button></div>';
  document.querySelector('#hud header').append(toolbar);
  $('miniTimeout').onclick = actions.timeout; $('miniSpike').onclick = actions.spike;
  const kicks = node('div', null, 'full-kicks'); kicks.id = 'fullKicks';
  for (const [id, text, action] of [['fullPunt','PUNT',actions.punt],['fullFieldGoal','FIELD GOAL',actions.fieldGoal]]) { const button = node('button',text); button.id = id; button.type = 'button'; button.onclick = action; kicks.append(button); }
  document.querySelector('.playbook-footer').prepend(kicks);
  const panel = node('section'); panel.id = 'fullDefense'; panel.hidden = true; panel.setAttribute('aria-label','Simulated defense');
  const inner = node('div'); panel.append(inner);
  inner.innerHTML = '<div class="full-defense-heading"><div><span class="eyebrow">PLAY-BY-PLAY</span><h1 id="fullDefenseTitle" tabindex="-1">YOUR DEFENSE IS UP</h1><p id="fullDefenseSpot"></p></div><button id="fullAuto" type="button" aria-pressed="true">AUTO · ON</button></div><div id="fullLatest" role="status" aria-live="polite"></div><ol id="fullFeed" aria-label="Game play-by-play"></ol><div class="full-defense-actions"><button id="fullDefenseTimeout" type="button">TIMEOUT · 3</button><button id="fullPlayDefense" type="button">PLAY DEFENSE</button><button id="fullXP" type="button">KICK EXTRA POINT</button><button id="fullTwo" type="button">GO FOR TWO</button><button id="fullNext" type="button">NEXT PLAY →</button></div>';
  $('hud').after(panel);
  $('fullPlayDefense').onclick=actions.playDefense;$('fullXP').onclick=actions.extraPoint;$('fullTwo').onclick=actions.twoPoint;
  $('fullAuto').onclick = actions.auto; $('fullNext').onclick = actions.next; $('fullDefenseTimeout').onclick = actions.defenseTimeout;
  const summary = node('section'); summary.id = 'miniSummary';
  const resultActions = node('div'); resultActions.id = 'miniResultActions'; resultActions.append($('restart'), document.querySelector('#paused a'));
  $('dialogBody').after(resultActions,summary);
  let logCount = -1, wasVisible = false;
  const entryText = entry => `${entry.overtime ? 'OT' + entry.overtime : miniClock(entry.clock)} · ${config.matchup[entry.side || 'home'].abbr} · ${entry.reason}${entry.gain == null ? '' : ` · ${entry.gain >= 0 ? '+' : ''}${entry.gain} YDS`}`;
  return {
    reset() {
      summary.replaceChildren();
      document.body.classList.remove('film-room-final');
      panel.hidden = true;
      logCount = -1;
      wasVisible = false;
    },
    update(s, d, phase, paused, ended, motion) {
      toolbar.hidden = Boolean(s.conversion) || ended || paused || !['pre','dead'].includes(phase);
      setHudText($('miniTimeout'),`TIMEOUT · ${s.timeouts}`); $('miniTimeout').disabled = !s.running || s.timeouts <= 0 || !s.started;
      $('miniSpike').disabled = phase !== 'pre' || motion;
      setHudText(toolbar.querySelector('span'),`${config.level.name.toUpperCase()} · PLAY :${String(Math.ceil(s.playClock)).padStart(2,'0')}`);
      setHudText($('clock'),s.overtime ? 'OT' + s.overtime : miniClock(d.clock));
      setHudText(document.querySelector('.game-state>span'),arena ? `DRIVE ${config.driveNumber}/3` : ended ? 'FINAL' : s.overtime ? 'EQUAL POSSESSIONS' : config.legendsTitle ? 'BK LEGENDS' : config.mode === 'two-minute' ? '2 MIN WARNING' : '5 MIN GAME');
      setHudText(document.querySelector('.away strong'),arena?'—':s.awayScore);
      document.querySelector('.club.home').classList.toggle('has-possession',s.possession === 'home');
      document.querySelector('.club.away').classList.toggle('has-possession',s.possession === 'away');
      $('watchReplay').hidden = true; document.querySelector('#paused .running-setting').hidden = ended;
      const distance = fieldGoalDistance(d.ball);
      kicks.hidden=Boolean(s.conversion);
      setHudText($('fullFieldGoal'),`KICK FG · ${distance} YD`);
      $('fullFieldGoal').disabled = distance > 65 || phase !== 'pre' || paused || ended || motion;
      $('fullPunt').disabled = Boolean(s.overtime) || phase !== 'pre' || paused || ended || motion;
      setHudText($('fullPunt'),s.overtime ? 'NO PUNTS IN OT' : 'PUNT');
      panel.hidden = phase !== 'cpu' || paused || ended;
      if (!panel.hidden) {
        $('fullPlayDefense').hidden=Boolean(s.conversion||s.kickoff||s.pending==='home');$('fullXP').hidden=s.conversion!=='home';$('fullTwo').hidden=s.conversion!=='home';$('fullNext').hidden=Boolean(s.conversion);$('fullAuto').hidden=Boolean(s.conversion||s.kickoff);
        setHudText($('fullDefenseTitle'),s.conversion ? 'CHOOSE YOUR CONVERSION' : s.kickoff ? (s.kickoff==='home'?'KICKOFF':'RETURN THE KICKOFF') : s.pending === 'home' ? 'YOUR OFFENSE IS UP' : s.pending === 'away' ? 'YOUR DEFENSE IS UP' : 'DEFENSE ON THE FIELD');
        panel.classList.toggle('conversion',Boolean(s.conversion||s.kickoff));
        setHudText($('fullDefenseSpot'),s.conversion ? `${config.matchup[s.conversion].name} · 1 point or 2 points` : s.kickoff ? `${config.matchup[s.kickoff].name} kicking` : s.pending ? `${config.matchup[s.pending].name} · ${spot(s.nextBall)}${s.overtime ? ' · OVERTIME' : ''}` : `${config.matchup.away.name} · ${s.cpu.down}${['ST','ND','RD','TH'][s.cpu.down-1] || 'TH'} & ${s.cpu.toGo} · ${spot(s.cpu.ball)}`);
        setHudText($('down'),s.conversion ? 'TOUCHDOWN · CHOOSE CONVERSION' : s.kickoff ? (s.kickoff==='home'?'KICKOFF':'KICK RETURN') : s.pending ? 'POSSESSION CHANGE' : `CPU BALL · ${s.cpu.down} & ${s.cpu.toGo} · ${spot(s.cpu.ball)}`);
        setHudText($('fullNext'),s.kickoff ? (s.kickoff==='home'?'KICK OFF →':'RETURN KICKOFF →') : s.pending === 'home' ? 'CALL YOUR PLAY →' : s.pending === 'away' ? (s.defenseMode==='play'?'CALL DEFENSE →':'WATCH DEFENSE →') : 'NEXT PLAY →');
        setHudText($('fullAuto'),s.auto ? 'AUTO · ON' : 'AUTO · OFF'); $('fullAuto').setAttribute('aria-pressed',String(s.auto));
        $('fullAuto').disabled = Boolean(s.pending);
        $('fullDefenseTimeout').hidden=Boolean(s.conversion||s.kickoff);
        setHudText($('fullDefenseTimeout'),`TIMEOUT · ${s.timeouts}`); $('fullDefenseTimeout').disabled = Boolean(s.pending) || s.timeouts <= 0 || s.overtime > 0 || s.defenseTimeout;
        if (s.log.length !== logCount) {
          logCount = s.log.length;
          const entries = s.log.slice(-30).reverse(); $('fullFeed').replaceChildren(...entries.slice(1).map(entry => node('li',entryText(entry))));
          setHudText($('fullLatest'),entries[0] ? entryText(entries[0]) : 'Your defense is ready. Every CPU play appears here.');
        }
        if (!wasVisible) $('fullDefenseTitle').focus({preventScroll:true});
      }
      wasVisible = !panel.hidden;
    },
    result(s, d) {
      if(arena) {
        const stats=s.stats.home;
        reportArenaDrive({points:d.score,yards:Math.round(stats.yards),plays:stats.plays,passingYards:Math.round(stats.passYards),rushingYards:Math.round(stats.rushYards),passAttempts:stats.attempts,completions:stats.completions,touchdowns:stats.touchdowns,turnovers:stats.turnovers,returnTouchdowns:stats.returnTouchdowns});
        summary.replaceChildren(node('p',`${d.score} POINTS · ${Math.round(s.stats.home.yards)} YARDS`, 'full-final-score'),node('p','Drive finished. Saving your score and preparing the next drive…'));
        return;
      }
      reportMiniChallenge({points:d.score,yards:Math.round(s.stats.home.yards),passYards:Math.round(s.stats.home.passYards),rushYards:Math.round(s.stats.home.rushYards),turnovers:s.stats.home.turnovers,touchdowns:s.stats.home.touchdowns,plays:s.stats.home.plays});
      const score = node('p',`${config.matchup.home.abbr} ${d.score} — ${s.awayScore} ${config.matchup.away.abbr}`, 'full-final-score');
      const table = node('table',null,'full-final-stats');
      const head = node('thead'), tr = node('tr');
      for (const text of [config.matchup.home.abbr,'TEAM STATS',config.matchup.away.abbr]) tr.append(node('th',text)); head.append(tr); table.append(head);
      const body = node('tbody');
      for (const [key,label] of [['yards','Total yards'],['passYards','Net passing'],['rushYards','Rushing'],['plays','Offensive plays'],['touchdowns','Touchdowns'],['turnovers','Turnovers'],['sacks','Sacks allowed'],['fieldGoals','Field goals']]) {
        const row = node('tr'); row.append(node('td',s.stats.home[key]),node('th',label),node('td',s.stats.away[key])); body.append(row);
      }
      table.append(body); summary.replaceChildren(score,table);
      const mvp = s.result.mvp;
      summary.append(node('p',mvp ? `MVP · ${mvp.name} (${config.matchup[s.result.mvpSide].abbr}) · ${mvp.passYards} pass / ${mvp.rushYards} rush / ${mvp.receivingYards} receiving yards · ${mvp.touchdowns} TD · ${mvp.fieldGoals} FG` : `MVP · ${config.matchup[s.result.mvpSide].name} defense`));
      const players = node('details'); players.append(node('summary','Player stats'));
      for (const side of ['home','away']) { players.append(node('h3',config.matchup[side].name)); for (const p of Object.values(s.stats[side].players)) players.append(node('p',`${p.name} · ${p.completions}/${p.attempts} passing, ${p.passYards} pass / ${p.rushYards} rush / ${p.receivingYards} receiving yards, ${p.touchdowns} TD, ${p.fieldGoals} FG`)); }
      if (filmRoomEnabled) {
        score.after(renderFilmRoom(config, s, d));
        document.body.classList.add('film-room-final');
      }
      const recap = node('details'); recap.append(node('summary','Full game recap')); const list = node('ol'); for (const entry of s.log) list.append(node('li',entryText(entry))); recap.append(list); summary.append(players,recap);
    },
  };
}
