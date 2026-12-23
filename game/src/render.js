// Sundae Sprint GP — pseudo-3D canvas rendering: sky, road, karts, HUD.
// Everything is drawn with paths; there are no image assets at all.
import {
  SEG_LEN, ROAD_W, LANES, DRAW_DIST, CAM_H, CAM_DEPTH, PLAYER_Z,
  MAX_SPEED, LAPS, ITEMS,
} from './config.js';
import { clamp, lerp } from './engine.js';

export function fmtTime(t) {
  if (!t || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

function project(p, camX, camY, camZ, w, h) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(w / 2 + p.screen.scale * p.camera.x * w / 2);
  p.screen.y = Math.round(h / 2 - p.screen.scale * p.camera.y * h / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * w / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function drawSegment(ctx, w, x1, y1, w1, x2, y2, w2, colors, fog, fogColor) {
  const r1 = w1 / 6, r2 = w2 / 6;
  ctx.fillStyle = colors.ground;
  ctx.fillRect(0, y2, w, y1 - y2);
  polygon(ctx, x1 - w1 - r1, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - r2, y2, colors.rumble);
  polygon(ctx, x1 + w1 + r1, y1, x1 + w1, y1, x2 + w2, y2, x2 + w2 + r2, y2, colors.rumble);
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, colors.road);
  if (colors.lane) {
    const lw1 = w1 * 2 / LANES, lw2 = w2 * 2 / LANES;
    let lx1 = x1 - w1 + lw1, lx2 = x2 - w2 + lw2;
    for (let lane = 1; lane < LANES; lane++) {
      polygon(ctx, lx1 - w1 * 0.012, y1, lx1 + w1 * 0.012, y1,
              lx2 + w2 * 0.012, y2, lx2 - w2 * 0.012, y2, colors.lane);
      lx1 += lw1; lx2 += lw2;
    }
  }
  if (fog > 0.02) {
    ctx.globalAlpha = fog;
    ctx.fillStyle = fogColor;
    ctx.fillRect(0, y2, w, y1 - y2);
    ctx.globalAlpha = 1;
  }
}

// A chunky cartoon kart, drawn facing away from the camera.
export function drawKart(ctx, x, y, pxWidth, kart, time, isPlayerView) {
  const w = pxWidth;                    // kart width in px at this depth
  if (w < 3) return;
  const h = w * 0.78;
  const bounce = Math.abs(Math.sin(time * 18 + kart.wobble)) * h * 0.02 *
                 (kart.speed / MAX_SPEED);
  const lean = kart.steerVis * w * 0.06;
  const spinA = kart.spin > 0 ? Math.sin(time * 16) * 0.7 : 0;
  ctx.save();
  ctx.translate(x, y - bounce);
  ctx.rotate(spinA + kart.steerVis * 0.05);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // star aura
  if (kart.star > 0) {
    ctx.fillStyle = `hsla(${(time * 360) % 360},95%,65%,0.35)`;
    ctx.beginPath(); ctx.ellipse(0, -h * 0.42, w * 0.72, h * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  }
  // boost flames
  if (kart.boost > 0 && kart.speed > MAX_SPEED * 0.3) {
    for (const s of [-1, 1]) {
      const fl = h * (0.35 + Math.random() * 0.3);
      const grad = ctx.createLinearGradient(0, -h * 0.18, 0, -h * 0.18 + fl);
      grad.addColorStop(0, '#fff7ae'); grad.addColorStop(0.4, '#ffb703');
      grad.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(s * w * 0.3 - w * 0.09, -h * 0.2);
      ctx.lineTo(s * w * 0.3 + w * 0.09, -h * 0.2);
      ctx.lineTo(s * w * 0.3, -h * 0.2 + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // rear wheels
  ctx.fillStyle = '#15151c';
  for (const s of [-1, 1]) {
    roundRect(ctx, s * w * 0.5 - w * 0.13, -h * 0.42, w * 0.26, h * 0.42, w * 0.07); ctx.fill();
    ctx.fillStyle = '#9ca3af';
    ctx.beginPath(); ctx.arc(s * w * 0.5, -h * 0.2, w * 0.07, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#15151c';
  }
  // body
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.75, 0, 0);
  bodyGrad.addColorStop(0, lighten(kart.color, 45));
  bodyGrad.addColorStop(1, kart.color);
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, -w * 0.46 + lean * 0.3, -h * 0.62, w * 0.92, h * 0.5, w * 0.16); ctx.fill();
  // rear wing
  ctx.fillStyle = darken(kart.color, 35);
  roundRect(ctx, -w * 0.52 + lean * 0.5, -h * 0.86, w * 1.04, h * 0.13, w * 0.05); ctx.fill();
  ctx.fillRect(-w * 0.06 + lean * 0.4, -h * 0.86, w * 0.12, h * 0.3);
  // seat + driver torso
  ctx.fillStyle = '#1f2937';
  roundRect(ctx, -w * 0.24 + lean * 0.6, -h * 0.78, w * 0.48, h * 0.34, w * 0.1); ctx.fill();
  ctx.fillStyle = lighten(kart.color, 20);
  roundRect(ctx, -w * 0.19 + lean * 0.7, -h * 0.92, w * 0.38, h * 0.34, w * 0.12); ctx.fill();
  // arms to the wheel
  ctx.strokeStyle = lighten(kart.color, 20);
  ctx.lineWidth = Math.max(1, w * 0.09); ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * w * 0.16 + lean * 0.7, -h * 0.82);
    ctx.lineTo(s * w * 0.3 + lean, -h * 0.58);
    ctx.stroke();
  }
  // helmet with stripe + visor hint
  const hx = lean * 0.85, hy = -h * 1.08, hr = w * 0.21;
  const helmGrad = ctx.createRadialGradient(hx - hr * 0.4, hy - hr * 0.5, hr * 0.2, hx, hy, hr * 1.15);
  helmGrad.addColorStop(0, lighten(kart.helmet, 55));
  helmGrad.addColorStop(1, kart.helmet);
  ctx.fillStyle = helmGrad;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = kart.color;
  ctx.beginPath(); ctx.arc(hx, hy, hr, Math.PI * 1.15, Math.PI * 1.85); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.ellipse(hx - hr * 0.35, hy - hr * 0.45, hr * 0.28, hr * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
  // exhausts
  ctx.fillStyle = '#6b7280';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.arc(s * w * 0.3, -h * 0.2, w * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // name tag for rivals in view
  if (!isPlayerView && w > 46) {
    ctx.font = `700 ${Math.max(11, w * 0.11)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    const tw = ctx.measureText(kart.name).width + 14;
    roundRect(ctx, x - tw / 2, y - h * 1.52, tw, w * 0.17, 8); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(kart.name, x, y - h * 1.52 + w * 0.125);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => clamp(v + amt, 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const lighten = (hex, amt) => shade(hex, amt);
const darken = (hex, amt) => shade(hex, -amt);

function drawDecor(ctx, kind, x, y, pxHeight, trackId) {
  const s = pxHeight;
  if (s < 4) return;
  ctx.save(); ctx.translate(x, y);
  if (kind === 'lamp') {
    ctx.strokeStyle = '#1e293b'; ctx.lineWidth = Math.max(1, s * 0.03);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.85); ctx.stroke();
    const glow = ctx.createRadialGradient(0, -s * 0.9, 0, 0, -s * 0.9, s * 0.3);
    glow.addColorStop(0, 'rgba(255,209,102,0.95)');
    glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -s * 0.9, s * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(0, -s * 0.9, s * 0.07, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'cactus') {
    ctx.fillStyle = '#2d6a4f';
    roundRect(ctx, -s * 0.07, -s * 0.8, s * 0.14, s * 0.8, s * 0.07); ctx.fill();
    roundRect(ctx, -s * 0.3, -s * 0.62, s * 0.11, s * 0.34, s * 0.05); ctx.fill();
    roundRect(ctx, s * 0.19, -s * 0.52, s * 0.11, s * 0.3, s * 0.05); ctx.fill();
    ctx.fillRect(-s * 0.3, -s * 0.38, s * 0.24, s * 0.1);
    ctx.fillRect(s * 0.06, -s * 0.3, s * 0.24, s * 0.1);
    ctx.fillStyle = '#ff8fab';
    ctx.beginPath(); ctx.arc(0, -s * 0.84, s * 0.06, 0, Math.PI * 2); ctx.fill();
  } else { // pine
    ctx.fillStyle = '#5b3a29';
    ctx.fillRect(-s * 0.04, -s * 0.18, s * 0.08, s * 0.18);
    for (let i = 0; i < 3; i++) {
      const wdt = s * (0.52 - i * 0.13), top = -s * (0.95 - i * 0.24), bot = top + s * 0.42;
      ctx.fillStyle = ['#14532d', '#166534', '#15803d'][i];
      ctx.beginPath();
      ctx.moveTo(-wdt / 2, bot); ctx.lineTo(0, top); ctx.lineTo(wdt / 2, bot);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.moveTo(-wdt * 0.2, top + s * 0.17); ctx.lineTo(0, top); ctx.lineTo(wdt * 0.2, top + s * 0.17);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawSky(ctx, w, h, race, skyOffset, hillOffset, time) {
  const def = race.trackDef;
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.62);
  grad.addColorStop(0, def.sky[0]);
  grad.addColorStop(0.55, def.sky[1]);
  grad.addColorStop(1, def.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // sun / moon glow
  const sunX = w * 0.78 - (skyOffset % w) * 0.12, sunY = h * 0.2;
  const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, h * 0.34);
  glow.addColorStop(0, def.sun); glow.addColorStop(0.25, def.sun + '88');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h * 0.65);
  ctx.fillStyle = def.sun;
  ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.045, 0, Math.PI * 2); ctx.fill();
  if (def.id === 'aurora') {
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y = h * (0.1 + band * 0.07) +
                  Math.sin(x * 0.006 + time * 0.5 + band * 1.7) * h * 0.045;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `hsla(${140 + band * 28},90%,65%,${0.4 - band * 0.1})`;
      ctx.lineWidth = h * 0.035; ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 70; i++) {
      const sx = ((i * 173.3) % w), sy = ((i * 97.7) % (h * 0.42));
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(time * 1.3 + i));
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // distant hills, two parallax layers
  for (const [par, amp, col] of [[0.25, 0.1, 'rgba(0,0,0,0.22)'], [0.55, 0.16, 'rgba(0,0,0,0.34)']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    for (let x = 0; x <= w; x += 20) {
      const y = h * 0.58 - (Math.sin((x + hillOffset * par) * 0.004) * 0.5 + 0.5) * h * amp
                - Math.sin((x + hillOffset * par) * 0.013) * h * amp * 0.3;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w, h * 0.62); ctx.lineTo(0, h * 0.62);
    ctx.closePath(); ctx.fill();
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.skyOffset = 0; this.hillOffset = 0;
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (this.canvas.width !== w * dpr || this.canvas.height !== h * dpr) {
      this.canvas.width = w * dpr; this.canvas.height = h * dpr;
    }
    this.w = w; this.h = h; this.dpr = dpr;
  }
  render(race, time, dt, showHUD = true) {
    this.resize();
    const { ctx, w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const p = race.player;
    const baseSeg = race.segAt(p.z);
    const basePct = (p.z % SEG_LEN) / SEG_LEN;
    const playerSeg = race.playerSeg();
    const playerPct = ((p.z + PLAYER_Z) % SEG_LEN) / SEG_LEN;
    const playerY = lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
    const speedPct = p.speed / MAX_SPEED;
    this.skyOffset += playerSeg.curve * speedPct * dt * 14;
    this.hillOffset += playerSeg.curve * speedPct * dt * 60;

    drawSky(ctx, w, h, race, this.skyOffset, this.hillOffset, time);

    let maxY = h;
    let x = 0, dx = -(baseSeg.curve * basePct);
    const segments = race.segments, total = segments.length;
    for (let n = 0; n < DRAW_DIST; n++) {
      const seg = segments[(baseSeg.index + n) % total];
      seg.looped = seg.index < baseSeg.index;
      seg.fog = Math.pow(n / DRAW_DIST, 2.2) * 0.92;
      seg.clip = maxY;
      const camZ = p.z - (seg.looped ? race.trackLength : 0);
      project(seg.p1, p.x * ROAD_W - x, playerY + CAM_H, camZ, w, h);
      project(seg.p2, p.x * ROAD_W - x - dx, playerY + CAM_H, camZ, w, h);
      x += dx; dx += seg.curve;
      if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y ||
          seg.p2.screen.y >= maxY) continue;
      const c = seg.color;
      const isStart = seg.index < 3;
      drawSegment(ctx, w,
        seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w,
        seg.p2.screen.x, seg.p2.screen.y, seg.p2.screen.w,
        {
          ground: race.trackDef.ground[c],
          rumble: race.trackDef.rumble[c],
          road: isStart ? (c ? '#f8fafc' : '#111827') : race.trackDef.road[c],
          lane: isStart ? null : (c ? race.trackDef.lane : null),
        },
        seg.fog, race.trackDef.fog);
      // boost pad chevrons
      if (seg.pad !== undefined && seg.pad !== null) {
        const px = seg.p1.screen.x + seg.p1.screen.w * seg.pad;
        const pw = seg.p1.screen.w * 0.34;
        ctx.fillStyle = `hsla(${(time * 300) % 360},95%,60%,0.85)`;
        polygon(ctx, px - pw, seg.p1.screen.y, px + pw, seg.p1.screen.y,
                seg.p2.screen.x + seg.p2.screen.w * seg.pad + seg.p2.screen.w * 0.34,
                seg.p2.screen.y,
                seg.p2.screen.x + seg.p2.screen.w * seg.pad - seg.p2.screen.w * 0.34,
                seg.p2.screen.y, ctx.fillStyle);
      }
      maxY = seg.p1.screen.y;
    }

    // Sprites, boxes, bananas, shells, karts — far to near.
    for (let n = DRAW_DIST - 1; n > 0; n--) {
      const seg = segments[(baseSeg.index + n) % total];
      for (const spr of seg.sprites) {
        const scale = seg.p1.screen.scale;
        const sx = seg.p1.screen.x + scale * spr.offset * ROAD_W * w / 2;
        const sy = seg.p1.screen.y;
        const decorH = scale * 1650 * w / 2 * spr.scale;
        if (decorH < 4) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, w, seg.clip); ctx.clip();
        drawDecor(ctx, spr.kind, sx, sy, decorH, race.trackDef.id);
        ctx.restore();
      }
      for (const box of seg.boxes) {
        if (box.taken > 0) continue;
        const scale = seg.p1.screen.scale;
        const sx = seg.p1.screen.x + scale * box.offset * ROAD_W * w / 2;
        const s = scale * 720 * w / 2;
        const sy = seg.p1.screen.y - s * 0.95 - Math.sin(time * 3.4 + seg.index) * s * 0.12;
        if (s < 3 || sy > seg.clip) continue;
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.sin(time * 2.6 + seg.index) * 0.16);
        const g = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
        g.addColorStop(0, '#67e8f9'); g.addColorStop(1, '#2563eb');
        ctx.fillStyle = g;
        roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, s * 0.05);
        roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.18); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `900 ${s * 0.72}px system-ui, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, s * 0.04);
        ctx.restore();
      }
      for (const b of seg.bananas) {
        const scale = seg.p1.screen.scale;
        const sx = seg.p1.screen.x + scale * b.offset * ROAD_W * w / 2;
        const s = scale * 520 * w / 2;
        if (s < 3) continue;
        ctx.font = `${s}px serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillText('🍌', sx, seg.p1.screen.y + s * 0.1);
      }
      for (const sh of race.shells) {
        if (race.segAt(sh.z) !== seg) continue;
        const scale = seg.p1.screen.scale;
        const sx = seg.p1.screen.x + scale * sh.x * ROAD_W * w / 2;
        const s = scale * 620 * w / 2;
        if (s < 3) continue;
        ctx.save(); ctx.translate(sx, seg.p1.screen.y - s * 0.4);
        ctx.rotate(time * 14);
        ctx.fillStyle = '#22c55e';
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.5, s * 0.38, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#bbf7d0';
        ctx.beginPath(); ctx.ellipse(0, 0, s * 0.28, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      for (const kart of seg.karts) {
        if (kart.isPlayer) continue;
        const scale = seg.p1.screen.scale;
        const pct = ((kart.z % SEG_LEN) / SEG_LEN);
        const sx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) +
                   scale * kart.x * ROAD_W * w / 2;
        const sy = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
        if (sy > seg.clip + 30) continue;
        ctx.save();
        ctx.beginPath(); ctx.rect(0, 0, w, seg.clip + 40); ctx.clip();
        drawKart(ctx, sx, sy, scale * 1180 * w / 2, kart, time, false);
        ctx.restore();
      }
    }

    // Player kart, anchored low-centre with speed shake.
    const shake = speedPct > 0.85 ? (Math.random() - 0.5) * 3 : 0;
    const px = w / 2 + shake;
    const py = h - h * 0.015 + (Math.abs(p.x) > 1 ? Math.random() * 4 : 0);
    drawKart(ctx, px, py, h * 0.37, p, time, true);

    // Speed lines when boosting.
    if (p.boost > 0 && speedPct > 0.7) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + time * 2;
        const r1 = h * 0.42, r2 = r1 + h * 0.14;
        ctx.beginPath();
        ctx.moveTo(w / 2 + Math.cos(a) * r1 * 1.5, h / 2 + Math.sin(a) * r1);
        ctx.lineTo(w / 2 + Math.cos(a) * r2 * 1.5, h / 2 + Math.sin(a) * r2);
        ctx.stroke();
      }
    }
    if (showHUD) this.drawHUD(race, time);
  }

  drawHUD(race, time) {
    const { ctx, w, h } = this;
    const p = race.player;
    ctx.textBaseline = 'alphabetic';
    // Position, big top-left.
    ctx.textAlign = 'left';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillText(ORD[race.position - 1], 26, 78);
    ctx.fillStyle = race.position === 1 ? '#ffd166' : '#ffffff';
    ctx.fillText(ORD[race.position - 1], 22, 74);
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 26, 104);
    ctx.fillText(`TIME ${fmtTime(race.time)}`, 26, 128);
    if (race.bestLap) ctx.fillText(`BEST ${fmtTime(race.bestLap)}`, 26, 152);
    // Speedometer bottom-right.
    const kmh = Math.round(p.speed / MAX_SPEED * 172);
    ctx.textAlign = 'right';
    ctx.font = '900 52px system-ui, sans-serif';
    ctx.fillStyle = p.boost > 0 ? '#ffd166' : '#ffffff';
    ctx.fillText(String(kmh), w - 76, h - 30);
    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText('km/h', w - 24, h - 30);
    // Item slot bottom-left.
    const slot = 86, sx = 24, sy = h - slot - 24;
    ctx.fillStyle = 'rgba(10,10,24,0.55)';
    roundRect(ctx, sx, sy, slot, slot, 16); ctx.fill();
    ctx.strokeStyle = p.item ? ITEMS[p.item].color : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    roundRect(ctx, sx, sy, slot, slot, 16); ctx.stroke();
    if (p.item) {
      ctx.font = '46px serif'; ctx.textAlign = 'center';
      ctx.fillText(ITEMS[p.item].icon, sx + slot / 2, sy + slot / 2 + 17);
      ctx.font = '700 12px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText('SPACE', sx + slot / 2, sy + slot + 18);
    } else {
      ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillText('ITEM', sx + slot / 2, sy + slot / 2 + 5);
    }
    if (p.star > 0) {
      ctx.textAlign = 'left'; ctx.font = '900 20px system-ui, sans-serif';
      ctx.fillStyle = `hsl(${(time * 360) % 360},95%,70%)`;
      ctx.fillText(`★ STAR ${p.star.toFixed(1)}s`, sx, sy - 14);
    }
    // Whole-field progress strip, top centre.
    const stripW = Math.min(520, w * 0.44), stripX = (w - stripW) / 2, stripY = 30;
    ctx.fillStyle = 'rgba(10,10,24,0.5)';
    roundRect(ctx, stripX - 12, stripY - 14, stripW + 24, 34, 17); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(stripX, stripY + 3); ctx.lineTo(stripX + stripW, stripY + 3); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '13px serif'; ctx.textAlign = 'center';
    ctx.fillText('🏁', stripX + stripW + 2, stripY + 8);
    const totalProg = LAPS * race.trackLength;
    for (const k of race.karts) {
      const t = clamp(k.progress / totalProg, 0, 1);
      const kx = stripX + t * stripW;
      ctx.fillStyle = k.color;
      ctx.beginPath(); ctx.arc(kx, stripY + 3, k.isPlayer ? 8 : 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = k.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2; ctx.stroke();
    }
    // Centre message + countdown.
    if (race.state === 'countdown') {
      const n = Math.ceil(race.countdown);
      ctx.textAlign = 'center';
      ctx.font = '900 130px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillText(n > 0 ? String(n) : 'GO!', w / 2 + 4, h * 0.42 + 4);
      ctx.fillStyle = n > 0 ? '#ffffff' : '#4ade80';
      ctx.fillText(n > 0 ? String(n) : 'GO!', w / 2, h * 0.42);
      ctx.font = '700 21px system-ui, sans-serif'; ctx.fillStyle = '#fff';
      ctx.fillText(`${race.trackDef.name} — ${LAPS} laps · you start 8th`, w / 2, h * 0.42 + 44);
    } else if (race.messageT > 0 && race.message) {
      ctx.textAlign = 'center';
      ctx.font = '900 34px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(race.message, w / 2 + 2, h * 0.24 + 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(race.message, w / 2, h * 0.24);
    }
    if (p.spin > 0) {
      ctx.textAlign = 'center'; ctx.font = '900 30px system-ui, sans-serif';
      ctx.fillStyle = '#fda4af';
      ctx.fillText('💫 SPINNING OUT!', w / 2, h * 0.62);
    }
  }
}
