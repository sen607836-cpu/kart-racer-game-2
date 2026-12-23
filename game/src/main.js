// Sundae Sprint GP — screens, input, main loop, self-test, shot staging.
import { TRACKS, DIFFICULTIES, LAPS, MAX_SPEED } from './config.js';
import { Race, clamp } from './engine.js';
import { Renderer, fmtTime } from './render.js';
import { SoundBank } from './audio.js';

const $ = id => document.getElementById(id);
const canvas = $('game');
const renderer = new Renderer(canvas);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);

let screen = 'title';            // title | racing | paused | results
let selTrack = 0, selDiff = 1;
let race = null, attract = null;
let lastTs = 0, simTime = 0;
const keys = {};
let touch = { left: false, right: false, up: false, down: false, item: false };

const store = {
  get(k, d) { try { const v = localStorage.getItem('sundae-sprint:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('sundae-sprint:' + k, JSON.stringify(v)); } catch {} },
};
let wins = store.get('wins', 0);
let bests = store.get('bests', {});

function bestKey() { return `${TRACKS[selTrack].id}:${DIFFICULTIES[selDiff].id}`; }

function refreshTitle() {
  $('trackCards').innerHTML = TRACKS.map((t, i) => `
    <button class="card ${i === selTrack ? 'sel' : ''}" data-track="${i}">
      <span class="card-name">${t.name}</span>
      <span class="card-tag">${t.tag}</span>
      <span class="card-best">${bests[`${t.id}:${DIFFICULTIES[selDiff].id}`]
        ? 'Best ' + fmtTime(bests[`${t.id}:${DIFFICULTIES[selDiff].id}`].time) +
          ' · ' + ['1st','2nd','3rd','4th','5th','6th','7th','8th'][bests[`${t.id}:${DIFFICULTIES[selDiff].id}`].pos - 1]
        : 'No result yet'}</span>
    </button>`).join('');
  $('diffCards').innerHTML = DIFFICULTIES.map((d, i) => `
    <button class="card small ${i === selDiff ? 'sel' : ''}" data-diff="${i}">
      <span class="card-name">${d.label}</span>
      <span class="card-tag">${d.blurb}</span>
    </button>`).join('');
  $('winLine').textContent = wins ? `🏆 Cups won on this device: ${wins}` : '';
  document.querySelectorAll('[data-track]').forEach(el =>
    el.addEventListener('click', () => { selTrack = +el.dataset.track; sound.ensure(); refreshTitle(); newAttract(); }));
  document.querySelectorAll('[data-diff]').forEach(el =>
    el.addEventListener('click', () => { selDiff = +el.dataset.diff; sound.ensure(); refreshTitle(); }));
}

function newAttract() {
  attract = new Race(selTrack, selDiff, 777);
  attract.state = 'racing';
  attract.player.speed = MAX_SPEED * 0.8;
  for (const k of attract.karts) k.speed = MAX_SPEED * 0.75;
  attract.player.progress = attract.trackLength * 0.3;
  attract.player.z = attract.trackLength * 0.3;
}

function startRace() {
  sound.ensure();
  race = new Race(selTrack, selDiff, (Math.random() * 1e9) | 0);
  screen = 'racing';
  $('title').classList.add('hidden');
  $('results').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('touchUI').classList.remove('hidden');
}

function showResults() {
  screen = 'results';
  $('touchUI').classList.add('hidden');
  const order = race.standings();
  const pos = race.position;
  const medal = pos === 1 ? '🥇' : pos === 2 ? '🥈' : pos === 3 ? '🥉' : '🏁';
  $('resultTitle').textContent =
    pos === 1 ? '🥇 You win the Sundae Cup!' :
    pos <= 3 ? `${medal} Podium — ${['','1st','2nd','3rd'][pos]} place!` :
    `${['','','','','4th','5th','6th','7th','8th'][pos]} place — the cup slips away`;
  $('resultSub').textContent =
    `${race.trackDef.name} · ${race.diff.label} · your time ${fmtTime(race.player.finishTime)}` +
    (race.bestLap ? ` · best lap ${fmtTime(race.bestLap)}` : '');
  $('standings').innerHTML = order.map((k, i) => `
    <div class="row ${k.isPlayer ? 'me' : ''}">
      <span class="pos">${i + 1}</span>
      <span class="dot" style="background:${k.color}"></span>
      <span class="rname">${k.name}${k.isPlayer ? ' (you)' : ''}</span>
      <span class="rtime">${k.finished ? fmtTime(k.finishTime)
        : '+' + Math.max(0, (race.player.progress - k.progress) / MAX_SPEED).toFixed(1) + 's'}</span>
    </div>`).join('');
  const key = bestKey();
  const prev = bests[key];
  if (!prev || pos < prev.pos || (pos === prev.pos && race.player.finishTime < prev.time)) {
    bests[key] = { pos, time: race.player.finishTime };
    store.set('bests', bests);
  }
  if (pos === 1) { wins += 1; store.set('wins', wins); }
  $('results').classList.remove('hidden');
  sound.fanfare(pos <= 3);
}

function drainEvents() {
  if (!race) return;
  for (const e of race.events) {
    if (e.type === 'count') sound.count(e.n === 0);
    else if (e.type === 'go') sound.count(true);
    else if (e.type === 'pickup' && e.kart.isPlayer) sound.pickup();
    else if (e.type === 'item' && e.byPlayer) {
      if (e.item === 'boost') sound.boost();
      else if (e.item === 'shell') sound.shell();
      else if (e.item === 'banana') sound.banana();
      else if (e.item === 'star') sound.star();
    }
    else if (e.type === 'spin' && e.kart.isPlayer) sound.spin();
    else if (e.type === 'pad' && e.kart.isPlayer) sound.pad();
    else if (e.type === 'lap') sound.lap();
    else if (e.type === 'finish') setTimeout(showResults, 1400);
  }
  race.events.length = 0;
}

function currentInput() {
  return {
    up: !!(keys.ArrowUp || keys.KeyW || touch.up),
    down: !!(keys.ArrowDown || keys.KeyS || touch.down),
    left: !!(keys.ArrowLeft || keys.KeyA || touch.left),
    right: !!(keys.ArrowRight || keys.KeyD || touch.right),
    item: !!(keys.Space || keys.ShiftLeft || keys.ShiftRight || touch.item),
  };
}

function frame(ts) {
  requestAnimationFrame(frame);
  const dt = clamp((ts - lastTs) / 1000 || 0.016, 0, 0.05);
  lastTs = ts;
  simTime += dt;
  if (screen === 'title') {
    if (!attract) newAttract();
    attract.update(dt, attract.autopilotInput());
    attract.events.length = 0;
    if (attract.player.progress > LAPS * attract.trackLength * 0.9) newAttract();
    renderer.render(attract, simTime, dt, false);
    sound.updateEngine(0, false, false);
  } else if (screen === 'racing' && race) {
    if (!window.__sundaeFrozen) race.update(dt, currentInput());
    drainEvents();
    renderer.render(race, simTime, dt);
    sound.updateEngine(race.player.speed / MAX_SPEED,
                       race.state === 'racing', race.player.boost > 0);
  } else if ((screen === 'paused' || screen === 'results') && race) {
    if (screen === 'results' && !window.__sundaeFrozen) { race.update(dt, race.autopilotInput()); race.events.length = 0; }
    renderer.render(race, simTime, dt, screen === 'paused');
    sound.updateEngine(0, false, false);
  }
}

// ---------- input wiring ----------
window.addEventListener('keydown', e => {
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  sound.ensure();
  if (e.code === 'KeyM') toggleMute();
  if ((e.code === 'KeyP' || e.code === 'Escape') && screen === 'racing') pauseGame();
  else if ((e.code === 'KeyP' || e.code === 'Escape') && screen === 'paused') resumeGame();
  if (e.code === 'KeyR' && (screen === 'racing' || screen === 'paused' || screen === 'results')) startRace();
  if (e.code === 'Enter' && screen === 'title') startRace();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

function pauseGame() { screen = 'paused'; $('pause').classList.remove('hidden'); }
function resumeGame() { screen = 'racing'; $('pause').classList.add('hidden'); }
function toggleMute() {
  sound.ensure();
  sound.setMuted(!sound.muted);
  $('muteBtn').textContent = sound.muted ? '🔇 Sound off (M)' : '🔊 Sound on (M)';
}
$('startBtn').addEventListener('click', startRace);
$('againBtn').addEventListener('click', startRace);
$('menuBtn').addEventListener('click', () => {
  screen = 'title'; $('results').classList.add('hidden');
  $('title').classList.remove('hidden'); refreshTitle(); newAttract();
});
$('resumeBtn').addEventListener('click', resumeGame);
$('restartBtn').addEventListener('click', startRace);
$('quitBtn').addEventListener('click', () => {
  screen = 'title'; $('pause').classList.add('hidden');
  $('title').classList.remove('hidden'); $('touchUI').classList.add('hidden');
  refreshTitle(); newAttract();
});
$('muteBtn').addEventListener('click', toggleMute);

for (const [id, key] of [['tLeft','left'],['tRight','right'],['tGas','up'],
                         ['tBrake','down'],['tItem','item']]) {
  const el = $(id);
  const on = e => { e.preventDefault(); sound.ensure(); touch[key] = true; el.classList.add('down'); };
  const off = e => { e.preventDefault(); touch[key] = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}

// ---------- screenshot staging (?shot=title|race|item|finish) ----------
function stageShot(kind) {
  if (kind === 'title') { refreshTitle(); newAttract(); return; }
  selTrack = kind === 'item' ? 1 : kind === 'finish' ? 2 : 0;
  selDiff = 1;
  race = new Race(selTrack, selDiff, 4242);
  race.state = 'racing';
  screen = 'racing';
  $('title').classList.add('hidden');
  const advance = (seconds, useItems) => {
    const steps = Math.floor(seconds * 60);
    for (let i = 0; i < steps; i++) {
      const input = race.autopilotInput();
      if (!useItems) input.item = false;
      race.update(1 / 60, input);
      // staging only: no spin-outs in the hero shot, keep rivals close
      race.player.spin = 0;
      race.shells = race.shells.filter(s => s.owner === race.player.id);
    }
    race.events.length = 0;
  };
  window.__sundaeFrozen = true;
  const pose = () => {
    if (Math.abs(race.player.x) > 0.75) race.player.x = 0.3;
    race.player.speed = Math.max(race.player.speed, MAX_SPEED * 0.94);
    race.player.spin = 0;
  };
  if (kind === 'race') {
    advance(17, true);
    pose();
    race.player.item = 'boost';
    race.say('⚡ Turbo Soda ready — hunt them down!', 99);
  } else if (kind === 'item') {
    advance(34, false);
    race.player.item = 'shell';
    race.player.boost = 1.4;
    race.useItem(race.player);
    race.player.item = 'star';
    const seg = race.segAt(race.player.z - 400);
    seg.bananas.push({ offset: race.player.x + 0.4, owner: -1, age: 2 });
    race.say('🐚 Shell away — star in reserve!', 99);
    advance(0.35, false);
    pose();
    race.player.item = 'star';
    race.messageT = 99;
  } else if (kind === 'finish') {
    let guard = 0;
    while (race.state !== 'finished' && guard++ < 60 * 420) {
      race.update(1 / 60, race.autopilotInput());
    }
    race.events.length = 0;
    // Let a couple more rivals cross so the board has real times.
    for (let i = 0; i < 60 * 6; i++) race.update(1 / 60, race.autopilotInput());
    race.events.length = 0;
    showResults();
  }
}

// ---------- self-test (?selftest=1) ----------
function runSelfTest() {
  const out = [];
  let pass = 0, fail = 0;
  const check = (name, cond) => {
    out.push(`${cond ? 'PASS' : 'FAIL'}  ${name}`);
    cond ? pass++ : fail++;
  };
  // Track integrity
  for (let t = 0; t < TRACKS.length; t++) {
    const r = new Race(t, 1, 99);
    check(`${TRACKS[t].name}: segments=${r.segments.length} length ok`,
          r.segments.length > 500 && r.trackLength === r.segments.length * 200);
    check(`${TRACKS[t].name}: start straight level`,
          Math.abs(r.segments[0].p1.world.y - r.segments[r.segments.length - 1].p2.world.y) < 1);
    check(`${TRACKS[t].name}: item boxes + pads placed`,
          r.segments.some(s => s.boxes.length === 3) && r.segments.some(s => s.pad != null));
  }
  // Grid + countdown
  {
    const r = new Race(0, 1, 7);
    check('grid: 8 karts, player 8th', r.karts.length === 8 && r.position === 8);
    check('grid: everyone behind the line', r.karts.every(k => k.progress < 0));
    for (let i = 0; i < 60 * 5; i++) r.update(1 / 60, { up: true });
    check('countdown releases into racing', r.state === 'racing' && r.player.speed > 0);
  }
  // Full autopilot races on every track/difficulty
  for (let t = 0; t < TRACKS.length; t++) {
    for (let d = 0; d < DIFFICULTIES.length; d++) {
      const r = new Race(t, d, 1000 + t * 10 + d);
      let guard = 0, sawItem = false, sawLapMsg = false;
      while (r.state !== 'finished' && guard++ < 60 * 480) {
        r.update(1 / 60, r.autopilotInput());
        if (r.player.item) sawItem = true;
        for (const e of r.events) if (e.type === 'lap') sawLapMsg = true;
        r.events.length = 0;
      }
      check(`autopilot finishes ${TRACKS[t].name}/${DIFFICULTIES[d].label} ` +
            `pos=${r.position} time=${fmtTime(r.player.finishTime)}`,
            r.state === 'finished' && r.position >= 1 && r.position <= 8 &&
            r.player.finishTime > 40 && r.player.finishTime < 420);
      if (t === 0 && d === 1) {
        check('autopilot picked up an item', sawItem);
        check('lap events fired', sawLapMsg);
        check('standings sorted & complete',
              r.standings().length === 8 &&
              r.standings()[0].progress >= r.standings()[7].progress);
      }
    }
  }
  // Item mechanics, isolated
  {
    const r = new Race(0, 1, 5);
    r.state = 'racing';
    r.player.item = 'boost';
    check('boost item fires', r.useItem(r.player) && r.player.boost > 0 && !r.player.item);
    r.player.item = 'banana';
    r.useItem(r.player);
    check('banana dropped on track', r.segments.some(s => s.bananas.length > 0));
    const rival = r.karts[1];
    rival.progress = r.player.progress + 3000; rival.z = (r.player.z + 3000) % r.trackLength;
    rival.x = r.player.x; rival.speed = MAX_SPEED * 0.8;
    r.player.item = 'shell'; r.useItem(r.player);
    let spun = false;
    for (let i = 0; i < 60 * 4 && !spun; i++) {
      r.update(1 / 60, { up: true });
      if (rival.spin > 0) spun = true;
    }
    check('homing shell spins the kart ahead', spun);
    r.player.item = 'star'; r.useItem(r.player);
    check('star grants immunity', r.player.star > 0 && r.hitKart(r.player, 'shell') === false);
    r.player.star = 0;
    check('unstarred kart can spin', r.hitKart(r.player, 'banana') === true && r.player.spin > 0);
  }
  // Off-road + braking sanity
  {
    const r = new Race(1, 1, 3);
    r.state = 'racing';
    r.player.speed = MAX_SPEED; r.player.x = 2.0;
    for (let i = 0; i < 60 * 3; i++) r.update(1 / 60, { up: true });
    check('off-road slows the kart', r.player.speed < MAX_SPEED * 0.55);
    const before = r.player.speed;
    for (let i = 0; i < 60; i++) r.update(1 / 60, { down: true });
    check('brake sheds speed', r.player.speed < before);
  }
  out.push(`SELFTEST ${pass}/${pass + fail} PASS`);
  const el = $('selftest-output');
  el.textContent = out.join('\n');
  el.classList.remove('hidden');
  window.__sundaeSelftest = { pass, fail };
}

// ---------- boot ----------
refreshTitle();
newAttract();
if (params.has('selftest')) runSelfTest();
else if (params.has('shot')) stageShot(params.get('shot'));
window.__sundae = { get race() { return race; }, get screen() { return screen; }, startRace };
requestAnimationFrame(frame);
