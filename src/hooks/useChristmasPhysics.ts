/**
 * useChristmasPhysics – "🎄 성탄절 네컷" (W04)
 *
 *  - 테이크1: 리스가랜드프레임(위쪽) / 테이크2: 화면 테두리를 따라 반짝이는 전구 장식(코드)
 *    테이크3: 장식 없음 / 테이크4: 리스가랜드 + 선물프레임 함께
 *  - ✌️ V → 루돌프1·2(머리) + 코1·2(코) 함께
 *  - 🫶 손하트 → 산타모자 또는 산타안경 중 하나가 무작위로 (손하트를 할 때마다 새로 뽑고, 유지하는 동안은 그대로)
 *  - 🙌 양손 펼침 → 선물1~5가 위에서 쏟아져 화면 아래에 쌓였다가 사라짐
 *  - ☝️ 손가락 콕 → 찌른 자리에 클스이펙1~3 중 하나가 반짝 터짐
 *  우선순위: 손하트 → V → 양손 펼침 → 손가락 콕. 머리에 쓰는 것(루돌프·산타모자)은 동시에 하나만.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawSprite, faceGeo,
  isHeart, isPeace, isOpenHand, isIndexOnly, handSizePx, widthForMaxSide, randInt, takeOf,
} from './autumnShared';
import {
  createSnow, createHold, pickNoRepeat, nextDifferent, headPoint, eyesMid, drawTwinkle,
} from './winterShared';
import type { SnowLevel } from './winterShared';

import deer1 from '../assets/W04/루돌프1.png';
import deer2 from '../assets/W04/루돌프2.png';
import nose1 from '../assets/W04/코1.png';
import nose2 from '../assets/W04/코2.png';
import santaHatUrl from '../assets/W04/산타모자1.png';
import glassesUrl from '../assets/W04/산타안경.png';
import gift1 from '../assets/W04/선물1.png';
import gift2 from '../assets/W04/선물2.png';
import gift3 from '../assets/W04/선물3.png';
import gift4 from '../assets/W04/선물4.png';
import gift5 from '../assets/W04/선물5.png';
import burst1 from '../assets/W04/클스이펙1.png';
import burst2 from '../assets/W04/클스이펙2.png';
import burst3 from '../assets/W04/클스이펙3.png';
import wreathFrameUrl from '../assets/W04/리스가랜드프레임.png';
import giftFrameUrl from '../assets/W04/선물프레임.png';

const DEER_URLS = [deer1, deer2];
const NOSE_URLS = [nose1, nose2];
const GIFT_URLS = [gift1, gift2, gift3, gift4, gift5];
const BURST_URLS = [burst1, burst2, burst3];

// 선물: 쏟아진 뒤 머무는 시간 + 사라지는 시간
const GIFT_STAY = 4200;
const GIFT_FADE = 600;
const BURST_LIFE = 650;

interface Imgs {
  deers: HTMLCanvasElement[];
  noses: HTMLCanvasElement[];
  hat: HTMLCanvasElement;
  glasses: HTMLCanvasElement;
  gifts: HTMLCanvasElement[];
  bursts: HTMLCanvasElement[];
  wreath: HTMLCanvasElement;
  giftFrame: HTMLCanvasElement;
}

interface GiftBody extends Matter.Body {
  _img?: number;
  _w?: number;
  _born?: number;
}
interface Burst { x: number; y: number; img: number; born: number; size: number; rot: number }

type Active = 'none' | 'heart' | 'peace' | 'gifts' | 'poke';

const BULB_COLORS = ['#FF3B3B', '#FFD23F', '#3BD16F', '#4DA3FF', '#FF7BD5', '#FFFFFF'];

/** 테이크2: 화면 테두리를 따라 늘어진 전선 + 반짝이는 전구 */
function drawLightString(ctx: CanvasRenderingContext2D, W: number, H: number, now: number) {
  const inset = 10;
  const spacing = Math.max(34, Math.min(W, H) / 11);
  const pts: { x: number; y: number; nx: number; ny: number }[] = [];
  const edge = (x0: number, y0: number, x1: number, y1: number, nx: number, ny: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / spacing));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      pts.push({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t, nx, ny });
    }
  };
  edge(inset, inset, W - inset, inset, 0, 1);
  edge(W - inset, inset, W - inset, H - inset, -1, 0);
  edge(W - inset, H - inset, inset, H - inset, 0, -1);
  edge(inset, H - inset, inset, inset, 1, 0);

  // 전선: 전구 사이가 안쪽으로 살짝 늘어지게
  ctx.save();
  ctx.strokeStyle = '#1F4D2E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    if (i === 0) ctx.moveTo(p.x, p.y);
    const sag = spacing * 0.28;
    const nx = (p.nx + q.nx) / 2, ny = (p.ny + q.ny) / 2;
    ctx.quadraticCurveTo((p.x + q.x) / 2 + nx * sag, (p.y + q.y) / 2 + ny * sag, q.x, q.y);
  });
  ctx.closePath();
  ctx.stroke();

  // 전구: 순서대로 불이 흐르듯 반짝
  const bulbR = spacing * 0.2;
  pts.forEach((p, i) => {
    const color = BULB_COLORS[i % BULB_COLORS.length];
    const chase = 0.5 + 0.5 * Math.sin(now / 260 - i * 0.9);
    const lit = 0.35 + 0.65 * chase;
    const bx = p.x + p.nx * bulbR * 1.4;
    const by = p.y + p.ny * bulbR * 1.4;
    const ang = Math.atan2(p.ny, p.nx) - Math.PI / 2;

    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(bx, by, 0, bx, by, bulbR * 3.2);
    glow.addColorStop(0, color);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = lit * 0.55;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(bx, by, bulbR * 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang);
    ctx.fillStyle = '#3A3A3A';
    ctx.fillRect(-bulbR * 0.45, -bulbR * 1.35, bulbR * 0.9, bulbR * 0.55);
    ctx.globalAlpha = 0.55 + 0.45 * lit;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, bulbR * 0.72, bulbR, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.8 * lit;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-bulbR * 0.25, -bulbR * 0.3, bulbR * 0.18, bulbR * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

export default function useChristmasPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0,
  snowLevel: SnowLevel = 'light',
) {
  const [hudText] = useState('');

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);
  const shotsRef = useRef(shotsTaken);
  useEffect(() => { shotsRef.current = shotsTaken; }, [shotsTaken]);
  const snowRef = useRef(snowLevel);
  useEffect(() => { snowRef.current = snowLevel; }, [snowLevel]);

  const engineRef = useRef<Matter.Engine | null>(null);
  const gifts = useRef<GiftBody[]>([]);
  const lastGiftAt = useRef(0);
  const rafRef = useRef<number>(0);
  const isRunning = useRef(false);
  const imgs = useRef<Imgs | null>(null);
  const snow = useRef(createSnow());
  const hold = useRef(createHold());

  const deerPicks = useRef<number[]>([0, 0, 0, 0]);
  const nosePicks = useRef<number[]>([0, 0, 0, 0]);
  // 손하트를 새로 할 때마다 산타모자/산타안경 중 하나를 뽑아, 손하트를 유지하는 동안은 그대로
  const heartItem = useRef<'hat' | 'glasses'>('hat');
  const heartStartSeen = useRef(-1);

  const bursts = useRef<Burst[]>([]);
  const lastBurst = useRef<{ x: number; y: number; at: number; img: number } | null>(null);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    deerPicks.current = pickNoRepeat(DEER_URLS.length);
    nosePicks.current = pickNoRepeat(NOSE_URLS.length);
    heartStartSeen.current = -1;

    Promise.all([
      loadTrimmedList(DEER_URLS),
      loadTrimmedList(NOSE_URLS),
      loadTrimmedList([santaHatUrl, glassesUrl, wreathFrameUrl, giftFrameUrl]),
      loadTrimmedList(GIFT_URLS),
      loadTrimmedList(BURST_URLS),
    ]).then(([deers, noses, [hat, glasses, wreath, giftFrame], giftImgs, burstImgs]) => {
      imgs.current = { deers, noses, hat, glasses, gifts: giftImgs, bursts: burstImgs, wreath, giftFrame };
    });

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body } = Matter;
    const engine = Engine.create({ gravity: { x: 0, y: 1 } });
    engineRef.current = engine;
    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { isStatic: true, friction: 0.8 });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 3, { isStatic: true });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 3, { isStatic: true });
    Composite.add(engine.world, [floor, wallL, wallR]);

    const sizeScale = frameType === 'B' ? 0.85 : 1;

    const renderLoop = () => {
      const cv = stageCanvasRef.current;
      const vid = videoRef.current;
      if (!cv || !vid || !engineRef.current) {
        rafRef.current = requestAnimationFrame(renderLoop);
        return;
      }
      const ctx = cv.getContext('2d')!;
      const W = cv.width;
      const H = cv.height;
      const now = Date.now();
      const take = takeOf(shotsRef.current);
      const takeIdx = Math.min(take, 4) - 1;

      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);

      const im = imgs.current;
      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];
      const geos = faces.map((lms) => faceGeo(lms, toCanvas));
      const hd = hold.current;

      // 1. 제스처 (손하트 → V → 양손 펼침 → 손가락 콕)
      let active: Active = 'none';
      if (hd.update('heart', isHeart(hands, ar), now)) {
        active = 'heart';
        const started = hd.startedAt('heart');
        if (started !== heartStartSeen.current) {
          heartStartSeen.current = started;
          heartItem.current = Math.random() < 0.5 ? 'hat' : 'glasses';
        }
      } else if (hd.update('peace', hands.some((h) => isPeace(h, ar)), now)) active = 'peace';
      else if (hd.update('gifts', hands.length >= 2 && isOpenHand(hands[0], ar) && isOpenHand(hands[1], ar), now)) active = 'gifts';
      else if (hands.some((h) => isIndexOnly(h, ar))) active = 'poke';

      // 2. 🙌 선물 쏟아지기 (물리)
      if (im && active === 'gifts' && now - lastGiftAt.current > 140) {
        lastGiftAt.current = now;
        const idx = randInt(GIFT_URLS.length);
        const img = im.gifts[idx];
        const w = widthForMaxSide(img, (54 + Math.random() * 26) * sizeScale);
        const h = w * (img.height / img.width);
        const body = Bodies.rectangle(W * (0.08 + Math.random() * 0.84), -h, w * 0.92, h * 0.92, {
          restitution: 0.15,
          friction: 0.7,
          frictionAir: 0.01,
          angle: (Math.random() - 0.5) * 0.6,
        }) as GiftBody;
        body._img = idx;
        body._w = w;
        body._born = now;
        Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.1);
        gifts.current.push(body);
        Composite.add(engineRef.current.world, body);
        if (gifts.current.length > 45) {
          const old = gifts.current.shift()!;
          Composite.remove(engineRef.current.world, old);
        }
      }
      Matter.Engine.update(engineRef.current, 1000 / 60);
      gifts.current = gifts.current.filter((b) => {
        const age = now - (b._born ?? now);
        if (age > GIFT_STAY + GIFT_FADE) {
          Composite.remove(engineRef.current!.world, b);
          return false;
        }
        if (im) {
          const alpha = age > GIFT_STAY ? 1 - (age - GIFT_STAY) / GIFT_FADE : 1;
          drawSprite(ctx, im.gifts[b._img ?? 0], b.position.x, b.position.y, b._w ?? 60, { rot: b.angle, alpha });
        }
        return true;
      });

      if (im) {
        // 3. 머리 장식 (하나만) · 안경 · 코
        faces.forEach((lms, fi) => {
          const g = geos[fi];
          if (active === 'peace') {
            const deer = im.deers[deerPicks.current[takeIdx]];
            const p = headPoint(g, g.faceH * 0.1);
            drawSprite(ctx, deer, p.x, p.y, g.faceW * 1.55, { rot: g.roll, anchorY: 1 });
            const nose = im.noses[nosePicks.current[takeIdx]];
            const glow = 0.85 + 0.15 * Math.sin(now / 250);
            drawSprite(ctx, nose, g.nose.x, g.nose.y, widthForMaxSide(nose, g.faceW * 0.24 * glow), { rot: g.roll });
          } else if (active === 'heart' && heartItem.current === 'hat') {
            const w = g.faceW * 1.75;
            // 산타모자는 챙이 그림 왼쪽에 치우쳐 있어 머리 가운데에 오도록 오른쪽으로 옮김
            const p = headPoint(g, g.faceH * 0.06, w * 0.13);
            drawSprite(ctx, im.hat, p.x, p.y, w, { rot: g.roll, anchorY: 0.64 });
          } else if (active === 'heart') {
            const e = eyesMid(lms, toCanvas);
            drawSprite(ctx, im.glasses, e.x, e.y, g.faceW * 1.3, { rot: g.roll, anchorY: 0.72 });
          }
        });

        // 4. ☝️ 손가락 콕 → 반짝 터짐
        if (active === 'poke') {
          for (const h of hands) {
            if (!isIndexOnly(h, ar)) continue;
            const tip = toCanvas(h[8]);
            const hs = handSizePx(h, toCanvas);
            const lb = lastBurst.current;
            const moved = lb ? Math.hypot(tip.x - lb.x, tip.y - lb.y) > hs * 0.7 : true;
            if (!lb || moved || now - lb.at > 800) {
              const img = nextDifferent(BURST_URLS.length, lb?.img ?? -1);
              lastBurst.current = { x: tip.x, y: tip.y, at: now, img };
              bursts.current.push({ x: tip.x, y: tip.y, img, born: now, size: hs * 2.2, rot: (Math.random() - 0.5) * 0.6 });
            }
          }
        } else {
          lastBurst.current = null;
        }
        bursts.current = bursts.current.filter((b) => now - b.born < BURST_LIFE);
        for (const b of bursts.current) {
          const t = (now - b.born) / BURST_LIFE;
          const scale = 0.3 + 0.8 * (1 - Math.pow(1 - Math.min(1, t * 1.6), 3));
          const alpha = t < 0.5 ? 1 : 1 - (t - 0.5) / 0.5;
          const img = im.bursts[b.img];
          drawSprite(ctx, img, b.x, b.y, widthForMaxSide(img, b.size * scale), { alpha, rot: b.rot + t * 0.4 });
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2 + b.rot;
            const d = b.size * (0.2 + t * 0.55);
            drawTwinkle(ctx, b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, b.size * 0.06 * (1 - t), alpha, '#FFF4C2');
          }
        }
      }

      // 5. 눈 내리기
      snow.current.render(ctx, snowRef.current, W, H, now);

      // 6. 테이크별 장식 (맨 위 레이어)
      if (take === 2) drawLightString(ctx, W, H, now);
      if (im) {
        if (take === 1 || take === 4) drawAnchored(ctx, im.wreath, W, H, 'top', 1, 0.3);
        if (take === 4) drawAnchored(ctx, im.giftFrame, W, H, 'bottom', 1, 0.36);
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    if (engineRef.current) {
      Matter.World.clear(engineRef.current.world, false);
      Matter.Engine.clear(engineRef.current);
      engineRef.current = null;
    }
    gifts.current = [];
    bursts.current = [];
    lastBurst.current = null;
    snow.current.reset();
    hold.current.reset();
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
