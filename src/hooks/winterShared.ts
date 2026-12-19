/**
 * winterShared – 겨울 테마 4종(눈송이·눈사람·붕어빵·성탄절)이 함께 쓰는 도구 모음.
 * (에셋 자르기·좌표 변환·손 모양 판정은 가을과 같은 autumnShared를 그대로 쓴다)
 *
 *  - 눈 내리기: '눈 없음/조금/많이/눈보라' 4단계를 코드로 그림(원·육각 결정, 깊이감, 쌓이는 눈, 성에)
 *  - 코드 그림: 눈 결정, 반짝이
 *  - 입 벌림 판정, 머리·눈·입 기준점
 *  - 무작위 선택: 바로 앞 테이크와 겹치지 않게
 *  - 제스처 유지(잠깐 놓쳐도 깜빡이지 않게) + 언제 시작했는지 기록
 *
 * 모든 처리는 브라우저 안(캔버스)에서만 이뤄지며 서버로 아무것도 보내지 않는다.
 */
import type { FaceGeo, Pt, StageView } from './autumnShared';
import { randInt } from './autumnShared';

// ─── 눈 내리기 단계 ──────────────────────────────────────────────────────────
export type SnowLevel = 'none' | 'light' | 'heavy' | 'blizzard';

export const SNOW_LEVELS: { id: SnowLevel; label: string; icon: string }[] = [
  { id: 'none', label: '눈 없음', icon: '☁️' },
  { id: 'light', label: '조금', icon: '❄️' },
  { id: 'heavy', label: '많이', icon: '☃️' },
  { id: 'blizzard', label: '눈보라', icon: '🌨️' },
];

// ─── 무작위 선택 ─────────────────────────────────────────────────────────────
/** 테이크 1~4용 무작위 선택. 바로 앞 테이크와 같은 것이 나오지 않는다. */
export function pickNoRepeat(n: number, count = 4): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(i === 0 ? randInt(n) : nextDifferent(n, out[i - 1]));
  return out;
}

/** prev와 다른 무작위 인덱스 (n이 1이면 0) */
export function nextDifferent(n: number, prev: number): number {
  if (n <= 1) return 0;
  return (prev + 1 + randInt(n - 1)) % n;
}

// ─── 제스처 유지 ─────────────────────────────────────────────────────────────
/**
 * 한두 프레임 인식이 끊겨도 효과가 깜빡이지 않도록 holdMs 동안 켜진 상태를 유지하고,
 * 켜진 시각(startedAt)을 기록해 "마지막에 시작한 제스처 우선" 판단에 쓴다.
 */
export function createHold(holdMs = 160) {
  const seen = new Map<string, number>();
  const start = new Map<string, number>();
  return {
    update(key: string, detected: boolean, now: number) {
      const last = seen.get(key);
      const wasOn = last !== undefined && now - last <= holdMs;
      if (detected) {
        if (!wasOn) start.set(key, now);
        seen.set(key, now);
        return true;
      }
      return wasOn;
    },
    startedAt(key: string) {
      return start.get(key) ?? 0;
    },
    reset() {
      seen.clear();
      start.clear();
    },
  };
}

// ─── 얼굴 기준점 (겨울 추가분) ───────────────────────────────────────────────
type ToCanvas = StageView['toCanvas'];
const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** 머리 기준 오른쪽 단위벡터 */
export const rightOf = (g: FaceGeo) => ({ x: Math.cos(g.roll), y: Math.sin(g.roll) });

/** 이마 꼭대기에서 머리 기준 아래로 down, 오른쪽으로 side만큼 옮긴 점 */
export function headPoint(g: FaceGeo, down: number, side = 0) {
  const r = rightOf(g);
  return { x: g.forehead.x - g.up.x * down + r.x * side, y: g.forehead.y - g.up.y * down + r.y * side };
}

/**
 * 비니 위치·크기. 비니1~7(인덱스 0~6) 중 비니3(인덱스 2)만 귀덮개와 방울이 아래로 길게 늘어진
 * 모양이라, 그림 맨 아래가 아니라 챙(그림 높이의 약 57% 지점)을 이마에 맞추고 조금 더 크게 그린다.
 */
export function beanieFit(idx: number, g: FaceGeo) {
  if (idx === 2) return { p: headPoint(g, g.faceH * 0.12), w: g.faceW * 1.55, anchorY: 0.57 };
  return { p: headPoint(g, g.faceH * 0.2), w: g.faceW * 1.32, anchorY: 0.97 };
}

/** 두 눈 바깥 꼬리(33·263)의 가운데 */
export const eyesMid = (lms: Pt[], toCanvas: ToCanvas) => mid(toCanvas(lms[33]), toCanvas(lms[263]));

/** 입 가운데(윗입술 안쪽 13 · 아랫입술 안쪽 14) */
export const mouthCenter = (lms: Pt[], toCanvas: ToCanvas) => mid(toCanvas(lms[13]), toCanvas(lms[14]));

/** 입 벌림 정도 = 위·아래 입술 사이 ÷ 이마~턱 길이 */
export function mouthOpenRatio(lms: Pt[], toCanvas: ToCanvas) {
  const up = toCanvas(lms[13]);
  const lo = toCanvas(lms[14]);
  const top = toCanvas(lms[10]);
  const chin = toCanvas(lms[152]);
  const fh = Math.hypot(chin.x - top.x, chin.y - top.y) || 1;
  return Math.hypot(up.x - lo.x, up.y - lo.y) / fh;
}

/**
 * 입을 '크게' 벌렸는지. 말할 때 정도(≈0.03~0.07)로는 켜지지 않고,
 * 켜는 기준(0.11)과 끄는 기준(0.075) 사이에 틈을 둬서 경계에서 깜빡이지 않게 한다.
 */
export function createMouthLatch() {
  const open: boolean[] = [];
  return (faceIdx: number, ratio: number) => {
    const was = open[faceIdx] ?? false;
    const now = was ? ratio > 0.075 : ratio > 0.11;
    open[faceIdx] = now;
    return now;
  };
}

// ─── 코드로 그리는 눈 결정 · 눈 알갱이 · 반짝이 ──────────────────────────────
let crystalSprite: HTMLCanvasElement | null = null;
let dotSprite: HTMLCanvasElement | null = null;

function getCrystalSprite() {
  if (crystalSprite) return crystalSprite;
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.translate(S / 2, S / 2);
  ctx.lineCap = 'round';
  const r = S * 0.42;
  const arms = () => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      ctx.moveTo(0, 0);
      ctx.lineTo(ux * r, uy * r);
      for (const [at, len] of [[0.45, 0.3], [0.72, 0.22]] as const) {
        const bx = ux * r * at, by = uy * r * at;
        for (const s of [-1, 1]) {
          const ba = a + s * (Math.PI / 3);
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + Math.cos(ba) * r * len, by + Math.sin(ba) * r * len);
        }
      }
    }
    ctx.stroke();
  };
  // 밝은 배경에서도 보이도록 옅은 하늘색 테두리 → 흰색 순서로
  ctx.strokeStyle = 'rgba(150, 190, 235, 0.85)';
  ctx.lineWidth = 5.5;
  arms();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.8;
  arms();
  crystalSprite = c;
  return c;
}

function getDotSprite() {
  if (dotSprite) return dotSprite;
  const S = 32;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.55, 'rgba(255,255,255,0.95)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  dotSprite = c;
  return c;
}

/** 육각 눈 결정 (r = 반지름) */
export function drawCrystal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot = 0, alpha = 1) {
  const s = getCrystalSprite();
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(s, -r * 1.19, -r * 1.19, r * 2.38, r * 2.38);
  ctx.restore();
}

/** 둥근 눈 알갱이 (r = 반지름) */
export function drawSnowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1) {
  const s = getDotSprite();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(s, x - r * 1.6, y - r * 1.6, r * 3.2, r * 3.2);
  ctx.globalAlpha = 1;
}

/** 4갈래 반짝이 별 */
export function drawTwinkle(
  ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha = 1, color = '#FFFFFF', rot = 0,
) {
  if (r <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.2);
  glow.addColorStop(0, 'rgba(255,255,255,0.75)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  const t = r * 0.18;
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(t, -t, r, 0);
  ctx.quadraticCurveTo(t, t, 0, r);
  ctx.quadraticCurveTo(-t, t, -r, 0);
  ctx.quadraticCurveTo(-t, -t, 0, -r);
  ctx.fill();
  ctx.restore();
}

// ─── 눈 내리기 ───────────────────────────────────────────────────────────────
interface Flake {
  x: number;
  y: number;
  z: number;      // 깊이 0(멀리)~1(가까이): 크기·속도·진하기에 반영
  r: number;
  speed: number;  // 개별 속도 편차
  phase: number;
  crystal: boolean;
  rot: number;
  vr: number;
}

interface LevelCfg { count: number; rMin: number; rMax: number; vMin: number; vMax: number; sway: number; crystal: number }

const LEVEL_CFG: Record<SnowLevel, LevelCfg> = {
  none: { count: 0, rMin: 1, rMax: 2, vMin: 1, vMax: 2, sway: 0.2, crystal: 0 },
  // 조금: 작은 눈송이가 천천히
  light: { count: 70, rMin: 1.3, rMax: 3.4, vMin: 0.5, vMax: 1.4, sway: 0.25, crystal: 0.2 },
  // 많이: 크고 작은 눈송이가 촘촘히 (+ 바닥에 쌓임)
  heavy: { count: 230, rMin: 1.5, rMax: 7.5, vMin: 0.9, vMax: 3.2, sway: 0.4, crystal: 0.38 },
  // 눈보라: 대각선으로 빠르게 휘몰아침 (+ 가장자리 성에)
  blizzard: { count: 320, rMin: 1.3, rMax: 5.5, vMin: 4, vMax: 9, sway: 0, crystal: 0.2 },
};

const BASE_AREA = 896 * 640;
const PILE_COLS = 48;

function buildFrost(W: number, H: number) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;

  // 가장자리로 갈수록 하얗게 김이 서린 느낌
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.hypot(W, H) / 2);
  g.addColorStop(0, 'rgba(255,255,255,0)');
  g.addColorStop(0.55, 'rgba(230,242,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0.88)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 가장자리에서 안쪽으로 뻗는 성에 무늬(고사리 모양 가지)
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  const unit = Math.min(W, H);
  const grow = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
    const nx = x + Math.cos(a) * len;
    const ny = y + Math.sin(a) * len;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(nx, ny);
    ctx.stroke();
    if (depth >= 4) return;
    grow(nx, ny, a + (Math.random() - 0.5) * 0.5, len * 0.78, w * 0.78, depth + 1);
    if (Math.random() < 0.8) grow(nx, ny, a + 0.9 + Math.random() * 0.3, len * 0.45, w * 0.6, depth + 2);
    if (Math.random() < 0.8) grow(nx, ny, a - 0.9 - Math.random() * 0.3, len * 0.45, w * 0.6, depth + 2);
  };
  const SEEDS = 46;
  for (let i = 0; i < SEEDS; i++) {
    const edge = i % 4;
    let x = 0, y = 0, a = 0;
    if (edge === 0) { x = Math.random() * W; y = 0; a = Math.PI / 2; }
    else if (edge === 1) { x = W; y = Math.random() * H; a = Math.PI; }
    else if (edge === 2) { x = Math.random() * W; y = H; a = -Math.PI / 2; }
    else { x = 0; y = Math.random() * H; a = 0; }
    grow(x, y, a + (Math.random() - 0.5) * 1.1, unit * 0.06 * (0.6 + Math.random()), 2.4, 0);
  }

  // 가장자리 근처에 작은 결정
  for (let i = 0; i < 30; i++) {
    const side = randInt(4);
    const d = Math.random() * unit * 0.1;
    const x = side === 1 ? W - d : side === 3 ? d : Math.random() * W;
    const y = side === 0 ? d : side === 2 ? H - d : Math.random() * H;
    drawCrystal(ctx, x, y, 3 + Math.random() * 6, Math.random() * Math.PI, 0.85);
  }
  return c;
}

/**
 * 눈 내리기 시스템. 매 프레임 render()를 부르면 눈송이·쌓인 눈·성에를 캔버스에 그린다.
 * (캔버스에 직접 그리므로 저장·프린트되는 사진에도 그대로 담긴다)
 */
export function createSnow() {
  let flakes: Flake[] = [];
  const pile = new Float32Array(PILE_COLS);
  let frost = 0;
  let frostCanvas: HTMLCanvasElement | null = null;
  let frostKey = '';
  let last = 0;

  const makeFlake = (cfg: LevelCfg, level: SnowLevel, W: number, H: number, anywhere: boolean): Flake => {
    const z = Math.pow(Math.random(), 1.6); // 먼 눈송이가 더 많게
    let x = Math.random() * W;
    let y = anywhere ? Math.random() * H : -10 - Math.random() * 30;
    if (level === 'blizzard' && !anywhere && Math.random() < 0.45) { x = -10; y = Math.random() * H; }
    return {
      x, y, z,
      r: cfg.rMin + (cfg.rMax - cfg.rMin) * z,
      speed: 0.75 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      crystal: Math.random() < cfg.crystal,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.03,
    };
  };

  const addToPile = (x: number, r: number, W: number, H: number) => {
    const c = Math.round((x / W) * (PILE_COLS - 1));
    const amt = 0.6 + r * 0.35;
    const cap = H * 0.11;
    for (let d = -2; d <= 2; d++) {
      const i = c + d;
      if (i < 0 || i >= PILE_COLS) continue;
      const k = d === 0 ? 1 : Math.abs(d) === 1 ? 0.6 : 0.25;
      const colCap = cap * (0.72 + 0.28 * Math.sin(i * 1.7));
      pile[i] = Math.min(colCap, pile[i] + amt * k);
    }
  };

  const drawGround = (ctx: CanvasRenderingContext2D, W: number, H: number, now: number) => {
    let maxH = 0;
    for (let i = 0; i < PILE_COLS; i++) maxH = Math.max(maxH, pile[i]);
    if (maxH < 0.8) return;
    const colW = W / (PILE_COLS - 1);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, H);
    ctx.lineTo(0, H - pile[0]);
    for (let i = 1; i < PILE_COLS; i++) {
      const px = (i - 1) * colW, py = H - pile[i - 1];
      const x = i * colW, y = H - pile[i];
      ctx.quadraticCurveTo(px, py, (px + x) / 2, (py + y) / 2);
    }
    ctx.lineTo(W, H - pile[PILE_COLS - 1]);
    ctx.lineTo(W, H);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, H - maxH, 0, H);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(1, '#DCE8F7');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(120, 150, 200, 0.45)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = -1;
    ctx.fill();
    ctx.restore();
    // 쌓인 눈 위 반짝임
    for (let i = 2; i < PILE_COLS - 2; i += 5) {
      const h = pile[i];
      if (h < 6) continue;
      const tw = 0.5 + 0.5 * Math.sin(now / 300 + i * 2.1);
      drawTwinkle(ctx, i * colW, H - h * 0.7, 3 + tw * 3, tw * 0.9);
    }
  };

  const render = (ctx: CanvasRenderingContext2D, level: SnowLevel, W: number, H: number, now: number) => {
    const dt = last ? Math.min(3, (now - last) / 16.67) : 1;
    last = now;
    const cfg = LEVEL_CFG[level];
    const target = Math.round(cfg.count * Math.max(0.5, (W * H) / BASE_AREA));

    if (flakes.length < target) {
      const sparse = flakes.length < target * 0.4;
      const add = Math.min(target - flakes.length, sparse ? 40 : 6);
      for (let i = 0; i < add; i++) flakes.push(makeFlake(cfg, level, W, H, sparse));
    }

    const heavy = level === 'heavy';
    const blizzard = level === 'blizzard';
    const gust = blizzard ? 1 + 0.35 * Math.sin(now / 650) : 1;
    const colW = W / (PILE_COLS - 1);
    const alive: Flake[] = [];
    let count = 0;

    for (const f of flakes) {
      // 단계가 바뀌면 이미 내리던 눈송이도 새 단계 속도로 움직인다
      const depthSpeed = 0.4 + 0.6 * f.z;
      const vy = (cfg.vMin + (cfg.vMax - cfg.vMin) * f.z) * f.speed;
      const vx = blizzard
        ? (5 + 7 * f.z) * f.speed * gust
        : Math.sin(now / 900 + f.phase) * cfg.sway * (0.5 + depthSpeed);
      f.x += vx * dt;
      f.y += vy * dt;
      f.rot += f.vr * dt;

      let gone = f.y > H + 12 || f.x > W + 20 || f.x < -20;
      if (!gone && heavy) {
        const ci = Math.max(0, Math.min(PILE_COLS - 1, Math.round(f.x / colW)));
        if (f.y >= H - pile[ci]) {
          addToPile(f.x, f.r, W, H);
          gone = true;
        }
      }
      if (gone) {
        if (count < target) { alive.push(makeFlake(cfg, level, W, H, false)); count++; }
        continue;
      }
      alive.push(f);
      count++;

      const alpha = 0.55 + 0.45 * f.z;
      if (blizzard) {
        ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.5})`;
        ctx.lineWidth = Math.max(1, f.r * 0.8);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(f.x - vx * 2.2, f.y - vy * 2.2);
        ctx.lineTo(f.x, f.y);
        ctx.stroke();
      }
      if (f.crystal) drawCrystal(ctx, f.x, f.y, f.r * 2.1, f.rot, alpha);
      else drawSnowDot(ctx, f.x, f.y, f.r, alpha);
    }
    flakes = alive;

    // 쌓인 눈: 이웃 칸과 부드럽게 이어지고, '많이'가 아니면 천천히 녹는다
    for (let i = 0; i < PILE_COLS; i++) {
      const l = pile[Math.max(0, i - 1)];
      const r = pile[Math.min(PILE_COLS - 1, i + 1)];
      pile[i] = pile[i] * 0.94 + ((l + r) / 2) * 0.06;
      if (!heavy) pile[i] *= Math.pow(0.985, dt);
    }
    drawGround(ctx, W, H, now);

    // 성에: 눈보라일 때 서서히 끼고, 아니면 서서히 걷힘
    frost += ((blizzard ? 1 : 0) - frost) * Math.min(1, 0.012 * dt);
    if (frost > 0.01) {
      const key = `${W}x${H}`;
      if (!frostCanvas || frostKey !== key) { frostCanvas = buildFrost(W, H); frostKey = key; }
      ctx.save();
      ctx.globalAlpha = frost;
      ctx.drawImage(frostCanvas, 0, 0);
      ctx.restore();
    }
  };

  const reset = () => {
    flakes = [];
    pile.fill(0);
    frost = 0;
    last = 0;
  };

  return { render, reset };
}
