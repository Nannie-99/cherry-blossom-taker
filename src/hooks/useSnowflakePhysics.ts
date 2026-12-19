/**
 * useSnowflakePhysics – "❄️ 눈송이 네컷" (W01)
 *
 *  - 프레임: 테이크1 눈프레임1(위쪽 가장자리) / 테이크2 눈나무 / 테이크3 눈프레임2 / 테이크4 눈프레임3
 *  - 🖐️ 손바닥 펼치기 → 손 위에 코드로 그린 눈이 소복이 쌓이다가, 다 차면 눈덩이1·2로 뭉쳐짐
 *    눈덩이는 손을 따라다니며 계속 남아 있고, 손을 휙 휘두르면(던지기) 날아가서
 *    눈터짐1·2 중 하나가 화면에 팍! 터짐. 손이 1초 넘게 안 보이면 눈덩이는 스르르 사라짐
 *  - ✌️ V → 머리 위 비니1~7 (테이크마다 무작위, 바로 앞 테이크와 다르게)
 *  - 😮 입을 크게 벌려 '하~' → 입김1~3 중 하나가 입에서 천천히 슈욱 나오며 적당히 커졌다 사라짐
 *    (입을 다물었다 다시 벌려야 다음 입김이 나옴)
 *  - ☝️ 검지 하나만 펴서 움직이기 → 손끝을 따라 작은 눈 결정이 반짝이며 이어짐
 *  손 제스처 우선순위: V → 손바닥 → 검지 (입김은 얼굴 동작이라 손 제스처와 함께 나올 수 있음)
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawSprite, faceGeo,
  isPeace, isOpenHand, isIndexOnly, palmCenter, handSizePx, randInt, takeOf,
} from './autumnShared';
import {
  createSnow, createHold, createMouthLatch, pickNoRepeat, nextDifferent,
  beanieFit, mouthCenter, mouthOpenRatio, drawCrystal, drawSnowDot, drawTwinkle,
} from './winterShared';
import type { SnowLevel } from './winterShared';

import frame1Url from '../assets/W01/눈프레임1.png';
import frame2Url from '../assets/W01/눈프레임2.png';
import frame3Url from '../assets/W01/눈프레임3.png';
import treeFrameUrl from '../assets/W01/눈나무프레임.png';
import ball1 from '../assets/W01/눈덩이1.png';
import ball2 from '../assets/W01/눈덩이2.png';
import beanie1 from '../assets/W01/비니1.png';
import beanie2 from '../assets/W01/비니2.png';
import beanie3 from '../assets/W01/비니3.png';
import beanie4 from '../assets/W01/비니4.png';
import beanie5 from '../assets/W01/비니5.png';
import beanie6 from '../assets/W01/비니6.png';
import beanie7 from '../assets/W01/비니7.png';
import breath1 from '../assets/W01/입김1.png';
import breath2 from '../assets/W01/입김2.png';
import breath3 from '../assets/W01/입김3.png';
import burst1 from '../assets/W01/눈터짐1.png';
import burst2 from '../assets/W01/눈터짐2.png';

const FRAME_URLS = [frame1Url, treeFrameUrl, frame2Url, frame3Url];
const BALL_URLS = [ball1, ball2];
const BEANIE_URLS = [beanie1, beanie2, beanie3, beanie4, beanie5, beanie6, beanie7];
const BREATH_URLS = [breath1, breath2, breath3];
const BURST_URLS = [burst1, burst2];

// 손 위 눈더미가 다 차는 데 걸리는 시간
const PILE_FILL_MS = 3500;
// 눈덩이: 처음 뭉쳐질 때 톡 커지는 시간 / 던진 뒤 날아가는 시간 / 손이 사라진 뒤 버티는 시간 / 사라지는 시간
const BALL_POP_MS = 260;
const BALL_FLY_MS = 250;
const BALL_LOST_MS = 1000;
const BALL_FADE_MS = 400;
// 던지기 판정: 손바닥 중심이 (최근 3프레임 평균) 한 프레임에 손 크기의 이만큼 이상 움직이면 '휙'
const THROW_SPEED = 0.3;
// 눈터짐: 커지는 시간 / 머무는 시간 / 사라지는 시간
const BURST_GROW_MS = 180;
const BURST_HOLD_MS = 700;
const BURST_FADE_MS = 900;
// 입김 하나가 나와서 사라지기까지
const PUFF_LIFE = 2200;

interface Imgs {
  frames: HTMLCanvasElement[];
  balls: HTMLCanvasElement[];
  beanies: HTMLCanvasElement[];
  breaths: HTMLCanvasElement[];
  bursts: HTMLCanvasElement[];
}

interface Lump { dx: number; dy: number; r: number }
interface HandPile { amount: number; lumps: Lump[] }
interface Ball {
  hand: number; x: number; y: number; w: number; img: number; born: number;
  state: 'held' | 'flying' | 'fading';
  vx: number; vy: number; since: number; lostAt: number;
}
interface Burst { x: number; y: number; img: number; born: number; size: number; rot: number }
interface PalmPt { x: number; y: number; t: number }
interface Drop { hand: number; x: number; y: number; vy: number; r: number }
interface Puff { x: number; y: number; img: number; born: number; drift: number; size: number }
interface Spark { x: number; y: number; vx: number; vy: number; r: number; born: number; life: number; crystal: boolean; rot: number }

/** 손 위 눈더미 모양: 가운데가 높은 둔덕이 되도록 덩어리 위치를 미리 정해 둔다 */
function makeLumps(): Lump[] {
  return Array.from({ length: 14 }, (_, i) => {
    const t = i / 13;
    const dx = (Math.random() - 0.5) * 1.3 * (1 - t * 0.5);
    return { dx, dy: -t * 0.75 + Math.random() * 0.08, r: 0.2 + Math.random() * 0.12 };
  });
}

export default function useSnowflakePhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0,
  snowLevel: SnowLevel = 'light',
) {
  const [hudText, setHudText] = useState('');

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);
  const shotsRef = useRef(shotsTaken);
  useEffect(() => { shotsRef.current = shotsTaken; }, [shotsTaken]);
  const snowRef = useRef(snowLevel);
  useEffect(() => { snowRef.current = snowLevel; }, [snowLevel]);

  const rafRef = useRef<number>(0);
  const isRunning = useRef(false);
  const imgs = useRef<Imgs | null>(null);
  const snow = useRef(createSnow());
  const hold = useRef(createHold());
  const mouthLatch = useRef(createMouthLatch());

  const beaniePicks = useRef<number[]>([0, 0, 0, 0]);
  const lastBall = useRef(0);
  const piles = useRef<HandPile[]>([]);
  const balls = useRef<Ball[]>([]);
  const bursts = useRef<Burst[]>([]);
  const palmHist = useRef<PalmPt[][]>([[], []]);
  const drops = useRef<Drop[]>([]);
  const lastDropAt = useRef(0);
  const puffs = useRef<Puff[]>([]);
  const mouthWasOpen = useRef<boolean[]>([]);
  const lastPuffImg = useRef(0);
  const sparks = useRef<Spark[]>([]);
  const lastTip = useRef<({ x: number; y: number } | null)[]>([null, null]);
  const lastFrameAt = useRef(0);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    beaniePicks.current = pickNoRepeat(BEANIE_URLS.length);
    lastBall.current = randInt(BALL_URLS.length);
    piles.current = [0, 1].map(() => ({ amount: 0, lumps: makeLumps() }));

    Promise.all([
      loadTrimmedList(FRAME_URLS),
      loadTrimmedList(BALL_URLS),
      loadTrimmedList(BEANIE_URLS),
      loadTrimmedList(BREATH_URLS),
      loadTrimmedList(BURST_URLS),
    ]).then(([frames, ballImgs, beanies, breaths, burstImgs]) => {
      imgs.current = { frames, balls: ballImgs, beanies, breaths, bursts: burstImgs };
    });

    const sizeScale = frameType === 'B' ? 0.85 : 1;

    const renderLoop = () => {
      const cv = stageCanvasRef.current;
      const vid = videoRef.current;
      if (!cv || !vid) {
        rafRef.current = requestAnimationFrame(renderLoop);
        return;
      }
      const ctx = cv.getContext('2d')!;
      const W = cv.width;
      const H = cv.height;
      const now = Date.now();
      const elapsed = lastFrameAt.current ? Math.min(100, now - lastFrameAt.current) : 16;
      lastFrameAt.current = now;
      const take = takeOf(shotsRef.current);
      const takeIdx = Math.min(take, 4) - 1;

      // 1. 영상 + 차가운 겨울빛
      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);
      ctx.fillStyle = 'rgba(190, 220, 255, 0.08)';
      ctx.fillRect(0, 0, W, H);

      const im = imgs.current;
      if (!im) {
        snow.current.render(ctx, snowRef.current, W, H, now);
        rafRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];
      const geos = faces.map((lms) => faceGeo(lms, toCanvas));
      const hd = hold.current;

      // 2. 손 제스처 판정 (V → 손바닥 → 검지)
      const peace = hd.update('peace', hands.some((h) => isPeace(h, ar)), now);
      const palm = !peace && hd.update('palm', hands.some((h) => isOpenHand(h, ar)), now);
      const point = !peace && !palm && hands.some((h) => isIndexOnly(h, ar));

      // 3. ✌️ 비니: 이마와 귀를 덮도록, 머리 너비에 맞춰
      if (peace) {
        const bi = beaniePicks.current[takeIdx];
        for (const g of geos) {
          const { p, w, anchorY } = beanieFit(bi, g);
          drawSprite(ctx, im.beanies[bi], p.x, p.y, w, { rot: g.roll, anchorY });
        }
      }

      // 4. 🖐️ 손 위에 눈이 소복이 → 눈덩이 (손을 따라다니다가 휙 던지면 팍!)
      // 손바닥 중심 위치를 최근 4프레임만 기억 → 던지기 속도 계산
      for (let i = 0; i < 2; i++) {
        const hist = palmHist.current[i];
        const h = hands[i];
        if (!h) {
          if (hist.length && now - hist[hist.length - 1].t > 300) hist.length = 0;
          continue;
        }
        const c = toCanvas(palmCenter(h));
        hist.push({ x: c.x, y: c.y, t: now });
        if (hist.length > 4) hist.shift();
      }
      /** 최근 3프레임 평균 속도: 한 프레임(1/60초)당 이동량(px)과, 그것을 손 크기로 나눈 값 */
      const palmVelocity = (i: number) => {
        const hist = palmHist.current[i];
        const h = hands[i];
        if (!h || hist.length < 4) return { v: 0, dx: 0, dy: 0 };
        const a = hist[0];
        const b = hist[hist.length - 1];
        const frames = Math.max(1, (b.t - a.t) / 16.7);
        const dx = (b.x - a.x) / frames;
        const dy = (b.y - a.y) / frames;
        return { v: Math.hypot(dx, dy) / handSizePx(h, toCanvas), dx, dy };
      };

      for (let i = 0; i < 2; i++) {
        const pile = piles.current[i];
        const h = hands[i];
        // 눈덩이를 들고 있는 손에는 새 눈이 쌓이지 않음
        const holding = balls.current.some((b) => b.hand === i && b.state === 'held');
        const open = palm && h && !holding && isOpenHand(h, ar);
        if (!open) {
          pile.amount = Math.max(0, pile.amount - elapsed / 800);
          continue;
        }
        const c = toCanvas(palmCenter(h));
        const hs = handSizePx(h, toCanvas);
        const top = { x: c.x, y: c.y - hs * 0.35 };
        pile.amount = Math.min(1, pile.amount + elapsed / PILE_FILL_MS);
        if (now - lastDropAt.current > 70) {
          drops.current.push({ hand: i, x: top.x + (Math.random() - 0.5) * hs * 1.4, y: top.y - hs * (1.6 + Math.random()), vy: 2 + Math.random() * 2, r: 2 + Math.random() * 3 });
        }
        // 눈더미 그리기: 양이 늘수록 덩어리가 하나씩 생기며 커진다
        const n = pile.lumps.length;
        for (const pass of [0, 1]) {
          pile.lumps.forEach((l, k) => {
            const t = Math.min(1, Math.max(0, pile.amount * n - k));
            if (t <= 0) return;
            const x = top.x + l.dx * hs;
            const y = top.y + l.dy * hs * Math.min(1, pile.amount * 1.2);
            const r = l.r * hs * t;
            ctx.beginPath();
            ctx.arc(x, y + (pass === 0 ? r * 0.18 : 0), r, 0, Math.PI * 2);
            ctx.fillStyle = pass === 0 ? 'rgba(170, 195, 230, 0.9)' : '#FFFFFF';
            ctx.fill();
          });
        }
        if (pile.amount > 0.25) {
          const tw = 0.5 + 0.5 * Math.sin(now / 220 + i);
          drawTwinkle(ctx, top.x + hs * 0.3, top.y - hs * 0.4 * pile.amount, hs * 0.12 * tw, tw);
        }
        // 다 차면 눈덩이로 뭉침 → 이제 손에 계속 들고 있음
        if (pile.amount >= 1) {
          lastBall.current = nextDifferent(BALL_URLS.length, lastBall.current);
          balls.current.push({
            hand: i, x: top.x, y: top.y - hs * 0.3, w: hs * 1.7, img: lastBall.current, born: now,
            state: 'held', vx: 0, vy: 0, since: now, lostAt: 0,
          });
          pile.amount = 0;
          pile.lumps = makeLumps();
        }
      }
      if (now - lastDropAt.current > 70) lastDropAt.current = now;

      // 손 위로 떨어지는 눈 알갱이
      drops.current = drops.current.filter((d) => {
        const h = hands[d.hand];
        if (!h || !palm) return false;
        const c = toCanvas(palmCenter(h));
        const hs = handSizePx(h, toCanvas);
        d.y += d.vy;
        const floor = c.y - hs * 0.35 - hs * 0.5 * piles.current[d.hand].amount;
        if (d.y >= floor) return false;
        drawSnowDot(ctx, d.x, d.y, d.r);
        return true;
      });

      // 눈덩이: 손에 들고 있음(held) → 휙 던지면 날아감(flying) → 눈터짐 / 손이 오래 안 보이면 사라짐(fading)
      const minSide = Math.min(W, H);
      balls.current = balls.current.filter((b) => {
        const img = im.balls[b.img];
        if (b.state === 'held') {
          const h = hands[b.hand];
          if (h) {
            const c = toCanvas(palmCenter(h));
            const hs = handSizePx(h, toCanvas);
            b.x = c.x;
            b.y = c.y - hs * 0.65;
            b.w += (hs * 1.7 - b.w) * 0.2;
            b.lostAt = 0;
            const vel = palmVelocity(b.hand);
            b.vx = vel.dx;
            b.vy = vel.dy;
            if (now - b.born > BALL_POP_MS && vel.v >= THROW_SPEED) {
              b.state = 'flying';
              b.since = now;
            }
          } else {
            // 너무 빨리 휘둘러서 손을 놓친 경우도 던진 것으로 본다
            if (!b.lostAt && Math.hypot(b.vx, b.vy) >= (b.w / 1.7) * THROW_SPEED * 0.6) {
              b.state = 'flying';
              b.since = now;
            } else {
              if (!b.lostAt) b.lostAt = now;
              if (now - b.lostAt > BALL_LOST_MS) {
                b.state = 'fading';
                b.since = now;
              }
            }
          }
        }

        if (b.state === 'flying') {
          const t = (now - b.since) / BALL_FLY_MS;
          if (t >= 1) {
            bursts.current.push({
              x: Math.min(W * 0.75, Math.max(W * 0.25, b.x)),
              y: Math.min(H * 0.72, Math.max(H * 0.28, b.y)),
              img: randInt(BURST_URLS.length),
              born: now,
              size: minSide * 0.45,
              rot: (Math.random() - 0.5) * 0.5,
            });
            return false;
          }
          b.x += b.vx * 0.9 * (elapsed / 16.7);
          b.y += b.vy * 0.9 * (elapsed / 16.7);
          drawSprite(ctx, img, b.x, b.y, b.w * (1 + t * 1.2), { rot: t * 5 });
          return true;
        }

        if (b.state === 'fading') {
          const t = (now - b.since) / BALL_FADE_MS;
          if (t >= 1) return false;
          drawSprite(ctx, img, b.x, b.y, b.w * (1 + t * 0.3), { alpha: 1 - t });
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            const d = b.w * (0.4 + t);
            drawCrystal(ctx, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, b.w * 0.08, a, 1 - t);
          }
          return true;
        }

        // held: 처음엔 톡 커지고, 그 다음엔 손 위에서 살짝 숨쉬듯
        const pt = now - b.born;
        const pop = pt < BALL_POP_MS ? 0.4 + 0.65 * (pt / BALL_POP_MS) : 1 + 0.03 * Math.sin(now / 260);
        const alpha = b.lostAt ? 0.75 : 1;
        drawSprite(ctx, img, b.x, b.y, b.w * pop, { alpha, rot: Math.sin(now / 180) * 0.05 });
        return true;
      });

      // 5. ☝️ 손끝을 따라 반짝이는 눈 결정
      hands.forEach((h, i) => {
        if (i > 1) return;
        if (!point || !isIndexOnly(h, ar)) { lastTip.current[i] = null; return; }
        const tip = toCanvas(h[8]);
        const prev = lastTip.current[i];
        lastTip.current[i] = tip;
        if (!prev) return;
        const dist = Math.hypot(tip.x - prev.x, tip.y - prev.y);
        if (dist < 2) return;
        const steps = Math.min(6, Math.ceil(dist / 8));
        for (let s = 1; s <= steps; s++) {
          const f = s / steps;
          sparks.current.push({
            x: prev.x + (tip.x - prev.x) * f + (Math.random() - 0.5) * 6,
            y: prev.y + (tip.y - prev.y) * f + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 0.4,
            vy: 0.2 + Math.random() * 0.4,
            r: (5 + Math.random() * 7) * sizeScale,
            born: now,
            life: 700 + Math.random() * 500,
            crystal: Math.random() < 0.6,
            rot: Math.random() * Math.PI,
          });
        }
      });
      if (sparks.current.length > 400) sparks.current.splice(0, sparks.current.length - 400);
      sparks.current = sparks.current.filter((s) => {
        const t = (now - s.born) / s.life;
        if (t >= 1) return false;
        s.x += s.vx;
        s.y += s.vy;
        const a = 1 - t;
        const tw = 0.6 + 0.4 * Math.sin(now / 90 + s.rot * 10);
        if (s.crystal) drawCrystal(ctx, s.x, s.y, s.r * (1 - t * 0.4), s.rot + t, a);
        else drawTwinkle(ctx, s.x, s.y, s.r * 0.8 * tw, a, '#E8F4FF');
        return true;
      });

      // 6. 😮 입김: 입을 벌리는 순간 하나만 → 천천히 슈욱 나오며 적당히 커졌다 사라짐
      mouthWasOpen.current.length = faces.length;
      faces.forEach((lms, fi) => {
        const open = mouthLatch.current(fi, mouthOpenRatio(lms, toCanvas));
        const was = mouthWasOpen.current[fi] ?? false;
        mouthWasOpen.current[fi] = open;
        if (!open || was) return;
        const g = geos[fi];
        const m = mouthCenter(lms, toCanvas);
        lastPuffImg.current = nextDifferent(BREATH_URLS.length, lastPuffImg.current);
        puffs.current.push({
          x: m.x,
          y: m.y + g.faceH * 0.02,
          img: lastPuffImg.current,
          born: now,
          drift: (Math.random() < 0.5 ? -1 : 1) * (0.3 + Math.random() * 0.4),
          size: g.faceW * 0.75,
        });
      });
      puffs.current = puffs.current.filter((p) => now - p.born < PUFF_LIFE);
      for (const p of puffs.current) {
        const t = (now - p.born) / PUFF_LIFE;
        // 앞 70% 동안 부드럽게 감속하며 커지고(최대 1배), 그 뒤엔 크기 그대로 흐려짐
        const e = 1 - Math.pow(1 - Math.min(1, t / 0.7), 3);
        const scale = 0.45 + 0.55 * e;
        const alpha = t < 0.12 ? t / 0.12 : t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
        drawSprite(ctx, im.breaths[p.img], p.x + p.drift * e * p.size * 0.35, p.y - e * p.size * 0.45,
          p.size * scale, { alpha: alpha * 0.92, anchorY: 0.6 });
      }

      // 7. 눈 내리기 (+ 쌓인 눈 · 성에)
      snow.current.render(ctx, snowRef.current, W, H, now);

      // 7-1. 던진 눈덩이가 화면에 팍! (커졌다 → 머물고 → 스르르)
      bursts.current = bursts.current.filter((u) => {
        const e = now - u.born;
        if (e >= BURST_GROW_MS + BURST_HOLD_MS + BURST_FADE_MS) return false;
        const scale = e < BURST_GROW_MS
          ? 0.3 + 0.8 * (e / BURST_GROW_MS)
          : 1.1 - 0.1 * Math.min(1, (e - BURST_GROW_MS) / 160);
        const alpha = e < BURST_GROW_MS + BURST_HOLD_MS ? 1 : 1 - (e - BURST_GROW_MS - BURST_HOLD_MS) / BURST_FADE_MS;
        drawSprite(ctx, im.bursts[u.img], u.x, u.y, u.size * scale, { alpha, rot: u.rot });
        const spread = Math.min(1, e / (BURST_GROW_MS + BURST_HOLD_MS));
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2 + u.rot;
          const d = u.size * (0.4 + spread * 0.25);
          drawCrystal(ctx, u.x + Math.cos(a) * d, u.y + Math.sin(a) * d, u.size * 0.045, a + spread, alpha * 0.9);
        }
        return true;
      });

      // 8. 테이크별 프레임 (맨 위 레이어)
      const [f1, tree, f2, f3] = im.frames;
      if (take === 1) drawAnchored(ctx, f1, W, H, 'top', 1, 0.22);
      else if (take === 2) drawAnchored(ctx, tree, W, H, 'top-left', 0.52, 0.72);
      else if (take === 3) drawAnchored(ctx, f2, W, H, 'top-left', 0.46, 0.45);
      else if (take === 4) drawAnchored(ctx, f3, W, H, 'top-right', 0.5, 0.55);

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      if (balls.current.some((b) => b.state === 'held')) {
        setHudText('⛄ 눈덩이 완성! 손을 휙 휘둘러 던져 봐요');
        return;
      }
      const best = Math.max(0, ...piles.current.map((p) => p.amount));
      setHudText(best > 0 ? `⛄ 손 위 눈: ${Math.round(best * 100)}%` : '');
    }, 150);
    return () => clearInterval(iv);
  }, []);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    snow.current.reset();
    hold.current.reset();
    balls.current = [];
    bursts.current = [];
    palmHist.current = [[], []];
    drops.current = [];
    puffs.current = [];
    mouthWasOpen.current = [];
    sparks.current = [];
    lastFrameAt.current = 0;
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
