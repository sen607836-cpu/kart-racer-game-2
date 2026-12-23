// Sundae Sprint GP — race simulation. Pure logic, no DOM, so the
// self-test can drive whole races headlessly with an autopilot.
import {
  SEG_LEN, RUMBLE, MAX_SPEED, ACCEL, BRAKE, DECEL, OFFROAD_DECEL,
  OFFROAD_LIMIT, CENTRIFUGAL, LAPS, RIVALS, DIFFICULTIES, TRACKS,
  ITEM_TABLE, PLAYER_Z,
} from './config.js';

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeIn = (a, b, t) => a + (b - a) * t * t;
export const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);
export function overlap(x1, w1, x2, w2, pct = 1) {
  const h1 = w1 * pct / 2, h2 = w2 * pct / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
}
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrack(trackDef, rng) {
  const segments = [];
  const addSeg = (curve, y) => {
    const n = segments.length;
    segments.push({
      index: n, curve,
      p1: { world: { y: n === 0 ? 0 : segments[n - 1].p2.world.y, z: n * SEG_LEN },
            camera: {}, screen: {} },
      p2: { world: { y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [], karts: [], boxes: [], bananas: [],
      color: Math.floor(n / RUMBLE) % 2,
      fog: 0, clip: 0, looped: false,
    });
  };
  const lastY = () => (segments.length ? segments[segments.length - 1].p2.world.y : 0);
  const addRoad = (enter, hold, leave, curve, y) => {
    const startY = lastY(), endY = startY + y * SEG_LEN, total = enter + hold + leave;
    for (let n = 0; n < enter; n++)
      addSeg(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++)
      addSeg(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++)
      addSeg(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  };
  for (const [e, h, l, c, y] of trackDef.sections) addRoad(e, h, l, c, y * trackDef.hillAmp);
  // Flatten the start/finish straight so the grid sits level.
  const flat = 14;
  for (let i = 0; i < flat; i++) {
    const s = segments[i], t = segments[segments.length - flat + i];
    s.curve = 0; t.curve = 0;
  }
  const startY = segments[0].p1.world.y;
  for (let i = 0; i < flat; i++) {
    segments[i].p1.world.y = startY; segments[i].p2.world.y = startY;
    const t = segments[segments.length - flat + i];
    t.p2.world.y = lerp(t.p2.world.y, startY, (i + 1) / flat);
    if (i + 1 < flat) segments[segments.length - flat + i + 1].p1.world.y = t.p2.world.y;
  }
  segments[segments.length - 1].p2.world.y = startY;

  // Roadside decor, item-box rows and boost pads.
  const total = segments.length;
  for (let n = 10; n < total; n += 4 + Math.floor(rng() * 5)) {
    const side = rng() < 0.5 ? -1 : 1;
    segments[n].sprites.push({ kind: trackDef.decor, offset: side * (2.1 + rng() * 2.6),
                               scale: 0.8 + rng() * 0.7 });
    if (rng() < 0.35)
      segments[n].sprites.push({ kind: trackDef.decor, offset: -side * (2.4 + rng() * 2.2),
                                 scale: 0.7 + rng() * 0.6 });
  }
  const boxRows = [];
  for (let n = 60; n < total - 30; n += 95 + Math.floor(rng() * 40)) {
    for (const off of [-0.62, 0, 0.62]) segments[n].boxes.push({ offset: off, taken: 0 });
    boxRows.push(n);
  }
  const pads = [];
  for (let n = 120; n < total - 40; n += 170 + Math.floor(rng() * 60)) {
    segments[n].pad = (rng() < 0.5 ? -0.45 : 0.45);
    pads.push(n);
  }
  return { segments, length: total * SEG_LEN, boxRows, pads };
}

export function rollItem(position, rng, luck = 1) {
  const row = ITEM_TABLE[clamp(position - 1, 0, 7)];
  let r = rng();
  // Luck nudges mass from banana toward the comeback items.
  const adj = {
    banana: Math.max(0.02, row.banana / luck),
    boost: row.boost, shell: row.shell * Math.min(luck, 1.2),
    star: row.star * luck,
  };
  const sum = adj.banana + adj.boost + adj.shell + adj.star;
  for (const k of ['star', 'shell', 'boost', 'banana']) {
    r -= adj[k] / sum;
    if (r <= 0) return k;
  }
  return 'boost';
}

let kartSeq = 0;
function makeKart(name, color, helmet, isPlayer, pace, lane) {
  return {
    id: kartSeq++, name, color, helmet, isPlayer, pace, lane,
    x: lane, z: 0, progress: 0, speed: 0, lap: 1,
    item: null, itemTimer: 0, spin: 0, star: 0, boost: 0,
    finished: false, finishTime: 0, steerVis: 0, wobble: Math.random() * 9,
    aiTimer: 2 + Math.random() * 4, targetLane: lane,
  };
}

export class Race {
  constructor(trackIdx = 0, diffIdx = 1, seed = 12345) {
    this.trackDef = TRACKS[trackIdx];
    this.diff = DIFFICULTIES[diffIdx];
    this.rng = mulberry32(seed);
    const built = buildTrack(this.trackDef, this.rng);
    this.segments = built.segments;
    this.trackLength = built.length;
    this.state = 'countdown';           // countdown | racing | finished
    this.countdown = 3.6;
    this.time = 0;
    this.shells = [];
    this.events = [];                   // {type, ...} drained by UI/audio
    this.message = ''; this.messageT = 0;
    this.player = makeKart('You', '#ff5964', '#ffe74c', true, 1, 0.35);
    this.karts = [this.player];
    for (const r of RIVALS)
      this.karts.push(makeKart(r.name, r.color, r.helmet, false, r.pace, r.lane));
    // Starting grid: two columns behind the line, player last (8th).
    const grid = [...this.karts.slice(1), this.player];
    grid.forEach((k, i) => {
      const row = Math.floor(i / 2), col = i % 2 === 0 ? -0.42 : 0.42;
      k.x = col; k.targetLane = col;
      k.z = this.trackLength - (row + 1) * SEG_LEN * 2.2;
      k.progress = k.z - this.trackLength;   // negative until the line
      k.gridZ = k.z;
    });
    this.position = 8;
    this.bestLap = 0; this.lapStart = 0; this.lastLap = 0;
  }

  segAt(z) {
    const n = this.segments.length;
    const idx = Math.floor(z / SEG_LEN) % n;
    return this.segments[(idx + n) % n];
  }
  playerSeg() { return this.segAt(this.player.z + PLAYER_Z); }

  standings() {
    return [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }
  say(text, t = 2.2) { this.message = text; this.messageT = t; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  useItem(kart) {
    if (!kart.item || kart.spin > 0 || kart.finished) return false;
    const item = kart.item; kart.item = null;
    if (item === 'boost') {
      kart.boost = Math.max(kart.boost, 1.6);
      if (kart.isPlayer) this.say('⚡ Turbo Soda!');
    } else if (item === 'star') {
      kart.star = 6; kart.boost = Math.max(kart.boost, 1.2);
      if (kart.isPlayer) this.say('★ Super Star — untouchable!');
    } else if (item === 'banana') {
      const seg = this.segAt(kart.z - SEG_LEN * 1.5);
      seg.bananas.push({ offset: kart.x, owner: kart.id, age: 0 });
      if (kart.isPlayer) this.say('🍌 Peel dropped!');
    } else if (item === 'shell') {
      this.shells.push({ z: kart.z + SEG_LEN * 2, progress: kart.progress + SEG_LEN * 2,
                         x: kart.x, owner: kart.id, speed: MAX_SPEED * 1.45, life: 7 });
      if (kart.isPlayer) this.say('🐚 Shell away!');
    }
    this.emit('item', { item, byPlayer: kart.isPlayer });
    return true;
  }

  hitKart(kart, cause) {
    if (kart.star > 0 || kart.spin > 0 || kart.finished) return false;
    kart.spin = 1.5;
    kart.speed *= 0.25;
    kart.item = null;
    if (kart.isPlayer) this.say(cause === 'banana' ? '🍌 Slipped on a peel!' : '💥 Shell hit!');
    this.emit('spin', { kart, cause });
    return true;
  }

  updateKartCommon(kart, dt) {
    kart.spin = Math.max(0, kart.spin - dt);
    kart.star = Math.max(0, kart.star - dt);
    kart.boost = Math.max(0, kart.boost - dt);
    const prevProgress = kart.progress;
    kart.z += kart.speed * dt;
    kart.progress += kart.speed * dt;
    if (kart.z >= this.trackLength) kart.z -= this.trackLength;
    if (kart.z < 0) kart.z += this.trackLength;
    const lapNow = Math.floor(kart.progress / this.trackLength) + 1;
    if (lapNow > kart.lap && kart.progress > 0) {
      kart.lap = lapNow;
      if (kart.isPlayer && !kart.finished) {
        this.lastLap = this.time - this.lapStart;
        this.lapStart = this.time;
        if (!this.bestLap || this.lastLap < this.bestLap) this.bestLap = this.lastLap;
        if (kart.lap === LAPS) this.say('🏁 Final lap!');
        else if (kart.lap <= LAPS) this.say(`Lap ${kart.lap} of ${LAPS}`);
        this.emit('lap', { lap: kart.lap });
      }
    }
    if (!kart.finished && kart.progress >= LAPS * this.trackLength) {
      kart.finished = true;
      kart.finishTime = this.time;
      if (kart.isPlayer) {
        this.state = 'finished';
        this.position = this.standings().indexOf(this.player) + 1;
        this.emit('finish', { position: this.position });
      }
    }
    return prevProgress;
  }

  updatePlayer(dt, input) {
    const p = this.player;
    const seg = this.playerSeg();
    const speedPct = p.speed / MAX_SPEED;
    const dx = dt * 2.7 * speedPct;
    const startX = p.x;
    if (p.spin > 0) {
      p.steerVis = Math.sin(this.time * 22) * 0.9;
    } else {
      if (input.left) { p.x -= dx; p.steerVis = -1; }
      else if (input.right) { p.x += dx; p.steerVis = 1; }
      else p.steerVis *= Math.pow(0.001, dt);
      p.x -= dx * speedPct * seg.curve * CENTRIFUGAL;
    }
    p.x = clamp(p.x, -2.6, 2.6);

    const topSpeed = MAX_SPEED * (p.boost > 0 || p.star > 0 ? 1.32 : 1);
    if (this.state === 'countdown') {
      p.speed = 0;
    } else if (p.spin > 0) {
      p.speed = Math.max(0, p.speed + DECEL * 2.2 * dt);
    } else if (input.up) {
      p.speed += ACCEL * (p.boost > 0 ? 1.9 : 1) * dt;
    } else if (input.down) {
      p.speed += BRAKE * dt;
    } else {
      p.speed += DECEL * dt;
    }
    if (Math.abs(p.x) > 1 && p.speed > OFFROAD_LIMIT && p.star <= 0)
      p.speed += OFFROAD_DECEL * dt;
    p.speed = clamp(p.speed, 0, topSpeed);
    if (input.item) this.useItem(p);
    this.checkPickups(p, seg);
    this.updateKartCommon(p, dt);
    return startX;
  }

  checkPickups(kart, seg) {
    for (const box of seg.boxes) {
      if (box.taken <= 0 && !kart.item && overlap(kart.x, 0.55, box.offset, 0.5, 1.1)) {
        box.taken = 6;
        const pos = this.standings().indexOf(kart) + 1;
        kart.item = rollItem(pos, this.rng, kart.isPlayer ? this.diff.itemLuck : 1);
        if (kart.isPlayer) { this.say(`Got ${kart.item === 'boost' ? '⚡ Turbo Soda' :
          kart.item === 'banana' ? '🍌 Banana Peel' :
          kart.item === 'shell' ? '🐚 Homing Shell' : '★ Super Star'} — Space to use`); }
        this.emit('pickup', { kart, item: kart.item });
      }
    }
    if (seg.pad !== undefined && seg.pad !== null &&
        overlap(kart.x, 0.55, seg.pad, 0.7, 1)) {
      if (kart.boost <= 0.15) this.emit('pad', { kart });
      kart.boost = Math.max(kart.boost, 0.9);
    }
    for (let i = seg.bananas.length - 1; i >= 0; i--) {
      const b = seg.bananas[i];
      if (b.age > 0.6 && overlap(kart.x, 0.55, b.offset, 0.42, 1)) {
        if (kart.star > 0) { seg.bananas.splice(i, 1); continue; }
        if (this.hitKart(kart, 'banana')) seg.bananas.splice(i, 1);
      }
    }
  }

  updateAI(kart, dt) {
    const seg = this.segAt(kart.z + PLAYER_Z);
    const ahead = this.segAt(kart.z + SEG_LEN * 14);
    // Rubber-banding keeps the pack honest but beatable.
    const gap = (this.player.progress - kart.progress) / this.trackLength;
    const rubber = clamp(gap * this.diff.rubber * 6, -this.diff.rubber, this.diff.rubber);
    let target = MAX_SPEED * kart.pace * this.diff.rivalPace * (1 + rubber);
    if (kart.boost > 0 || kart.star > 0) target *= 1.3;
    // Brake for sharp bends ahead, more when already fast.
    const bend = Math.abs(ahead.curve);
    if (bend > 3.2) target *= 0.9;
    else if (bend > 2.2) target *= 0.96;
    if (this.state === 'countdown') target = 0;
    if (kart.spin > 0) target = MAX_SPEED * 0.08;
    const rate = kart.speed < target ? ACCEL * 0.82 : BRAKE * 0.55;
    kart.speed = clamp(kart.speed + rate * dt, 0, Math.max(target, kart.speed + BRAKE * dt));
    if (kart.speed > target) kart.speed = Math.max(target, kart.speed + BRAKE * 0.7 * dt);

    // Lane choice: racing line into bends, dodge bananas, avoid karts.
    kart.aiTimer -= dt;
    if (kart.aiTimer <= 0) {
      kart.aiTimer = 1.6 + this.rng() * 2.6;
      kart.targetLane = clamp(-ahead.curve * 0.14 + (this.rng() - 0.5) * 0.9, -0.78, 0.78);
    }
    for (const b of seg.bananas)
      if (Math.abs(b.offset - kart.x) < 0.5)
        kart.targetLane = clamp(b.offset + (kart.x >= b.offset ? 0.75 : -0.75), -0.85, 0.85);
    for (const other of this.karts) {
      if (other === kart) continue;
      const dz = other.progress - kart.progress;
      if (dz > 0 && dz < SEG_LEN * 4 && Math.abs(other.x - kart.x) < 0.55) {
        if (kart.star > 0) { /* plough through */ }
        else if (other.star > 0) kart.targetLane = clamp(kart.x + (kart.x >= other.x ? 0.8 : -0.8), -0.9, 0.9);
        else kart.targetLane = clamp(kart.x + (kart.x >= other.x ? 0.65 : -0.65), -0.9, 0.9);
      }
    }
    const steer = clamp((kart.targetLane - kart.x) * 1.7, -1, 1);
    kart.steerVis = steer;
    if (kart.spin <= 0)
      kart.x = clamp(kart.x + steer * dt * 1.15 * (kart.speed / MAX_SPEED)
                     - dt * 1.4 * Math.pow(kart.speed / MAX_SPEED, 2) * seg.curve * CENTRIFUGAL,
                     -1.15, 1.15);
    // Item use: hold briefly, then fire with intent.
    if (kart.item && this.state === 'racing') {
      kart.itemTimer += dt;
      const pos = this.standings().indexOf(kart) + 1;
      const wantUse =
        (kart.item === 'boost' && Math.abs(ahead.curve) < 2) ||
        (kart.item === 'star' && kart.itemTimer > 1) ||
        (kart.item === 'banana' && pos <= 3 && kart.itemTimer > 2) ||
        (kart.item === 'shell' && pos > 1 && kart.itemTimer > 1.2) ||
        kart.itemTimer > 9;
      if (wantUse) { this.useItem(kart); kart.itemTimer = 0; }
    } else kart.itemTimer = 0;
    this.checkPickups(kart, seg);
    this.updateKartCommon(kart, dt);
  }

  updateShells(dt) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const sh = this.shells[i];
      sh.life -= dt;
      // Home toward the nearest kart ahead of the shell.
      let target = null, best = Infinity;
      for (const k of this.karts) {
        if (k.id === sh.owner || k.finished) continue;
        const dz = k.progress - sh.progress;
        if (dz > -SEG_LEN && dz < best) { best = dz; target = k; }
      }
      if (target) sh.x += clamp(target.x - sh.x, -dt * 2.4, dt * 2.4);
      sh.z += sh.speed * dt;
      sh.progress += sh.speed * dt;
      if (sh.z >= this.trackLength) sh.z -= this.trackLength;
      let dead = sh.life <= 0;
      if (target && Math.abs(target.progress - sh.progress) < SEG_LEN * 0.9 &&
          overlap(sh.x, 0.4, target.x, 0.6, 1.1)) {
        if (target.star > 0) { /* shell shatters on the star */ }
        else this.hitKart(target, 'shell');
        dead = true;
      }
      if (dead) this.shells.splice(i, 1);
    }
  }

  update(dt, input) {
    dt = Math.min(dt, 1 / 30);
    if (this.messageT > 0) this.messageT -= dt;
    if (this.state === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (after !== before && after >= 0) this.emit('count', { n: after });
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.say('GO! 🏁', 1.4);
        this.emit('go');
      }
    } else if (this.state === 'racing') {
      this.time += dt;
    } else {
      this.time += dt; // keep clock running for rival finish times
    }
    // Refresh segment occupancy for rendering + collisions.
    for (const s of this.segments) s.karts.length = 0;
    this.updatePlayer(dt, input);
    for (const k of this.karts.slice(1)) this.updateAI(k, dt);
    this.updateShells(dt);
    // Kart-vs-kart bumps (star karts spin whoever they touch).
    for (let i = 0; i < this.karts.length; i++) {
      for (let j = i + 1; j < this.karts.length; j++) {
        const a = this.karts[i], b = this.karts[j];
        if (Math.abs(a.progress - b.progress) < SEG_LEN * 0.85 &&
            overlap(a.x, 0.58, b.x, 0.58, 0.9)) {
          if (a.star > 0 && b.star <= 0) this.hitKart(b, 'star');
          else if (b.star > 0 && a.star <= 0) this.hitKart(a, 'star');
          else {
            const push = (a.x <= b.x ? -1 : 1) * dt * 1.6;
            a.x = clamp(a.x + push, -2.6, 2.6);
            b.x = clamp(b.x - push, -2.6, 2.6);
            const slower = Math.min(a.speed, b.speed);
            if (a.speed > slower) a.speed = Math.max(slower, a.speed - MAX_SPEED * dt * 0.8);
            if (b.speed > slower) b.speed = Math.max(slower, b.speed - MAX_SPEED * dt * 0.8);
          }
        }
      }
    }
    for (const k of this.karts) this.segAt(k.z).karts.push(k);
    // Age bananas / respawn boxes near the action (cheap global tick).
    for (const s of this.segments) {
      for (const b of s.bananas) b.age += dt;
      for (const box of s.boxes) if (box.taken > 0) box.taken -= dt;
    }
    if (this.state !== 'finished')
      this.position = this.standings().indexOf(this.player) + 1;
  }

  // Autopilot used by the self-test and the attract mode.
  autopilotInput() {
    const p = this.player;
    const ahead = this.segAt(p.z + SEG_LEN * 16);
    let target = clamp(-ahead.curve * 0.2, -0.72, 0.72);
    const seg = this.playerSeg();
    for (const b of seg.bananas)
      if (Math.abs(b.offset - p.x) < 0.55)
        target = clamp(b.offset + (p.x >= b.offset ? 0.8 : -0.8), -0.85, 0.85);
    for (const box of seg.boxes)
      if (box.taken <= 0 && !p.item) target = box.offset;
    return {
      up: true, down: Math.abs(ahead.curve) > 4.6 && p.speed > MAX_SPEED * 0.92,
      left: p.x > target + 0.07, right: p.x < target - 0.07,
      item: !!p.item && this.state === 'racing' && p.spin <= 0,
    };
  }
}
