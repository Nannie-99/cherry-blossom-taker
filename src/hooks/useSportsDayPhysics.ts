/**
 * useSportsDayPhysics – "🏃 운동회 네컷" (F03)
 *
 *  - 머리띠: 촬영 시작 전에 백·빨·청·노띠 중 하나를 정해 4컷 내내 유지. 이마 바로 위, 얼굴 폭에 맞춰 머리를 감쌈.
 *  - 테이크1: 가랜드프레임 화면 위쪽
 *  - 테이크3: 박1~3 중 하나가 위쪽 가운데에 매달림. 손/머리가 닿을 때마다 1대 → 흔들림·번쩍임·남은 횟수.
 *             10대면 같은 번호의 박터짐으로 바뀜. 한 번 닿은 손/머리는 박에서 떨어졌다가 다시 닿아야 다음 1대.
 *  - 테이크4: 테이크3에서 박을 터뜨렸으면 컨페티를 화면 전체에 반투명으로 깔기(인물 분리 기능이 없어 반투명 오버레이)
 *  - 테이크2: 크기가 다른 공 2~3개(공1~5 중 겹치지 않게)가 무중력으로 화면 안에서 튕겨 다님.
 *             화면 테두리 밖으로 나가지 않고 공끼리도 부딪힘. 손이 닿으면 손 반대쪽으로 방향이 바뀜.
 *  - ✌️ V → 턱 아래 가슴에 메달
 *  - 🙌 양손을 쫙 펴서 손바닥을 화면에 보여 주기 → 양손에 폼폼1~3 (테이크마다 무작위)
 *  제스처 우선순위: V → 양손 폼폼
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, makeWhiteSilhouette, drawMirroredVideo, drawAnchored, drawSprite, faceGeo, moveAlong,
  isPeace, isUprightOpen, palmCenter, handSizePx, widthForMaxSide, randInt, pickDistinct, pickPerTake, takeOf,
} from './autumnShared';

import bandWhite from '../assets/F03/백띠.png';
import bandRed from '../assets/F03/빨띠.png';
import bandBlue from '../assets/F03/청띠.png';
import bandYellow from '../assets/F03/노띠.png';
import garlandUrl from '../assets/F03/가랜드프레임.png';
import gourd1 from '../assets/F03/박1.png';
import gourd2 from '../assets/F03/박2.png';
import gourd3 from '../assets/F03/박3.png';
import popped1 from '../assets/F03/박터짐1.png';
import popped2 from '../assets/F03/박터짐2.png';
import popped3 from '../assets/F03/박터짐3.png';
import confettiUrl from '../assets/F03/컨페티.png';
import medalUrl from '../assets/F03/메달.png';
import pompom1 from '../assets/F03/폼폼1.png';
import pompom2 from '../assets/F03/폼폼2.png';
import pompom3 from '../assets/F03/폼폼3.png';
import ball1 from '../assets/F03/공1.png';
import ball2 from '../assets/F03/공2.png';
import ball3 from '../assets/F03/공3.png';
import ball4 from '../assets/F03/공4.png';
import ball5 from '../assets/F03/공5.png';

const BAND_URLS = [bandWhite, bandRed, bandBlue, bandYellow];
const GOURD_URLS = [gourd1, gourd2, gourd3];
const POPPED_URLS = [popped1, popped2, popped3];
const POMPOM_URLS = [pompom1, pompom2, pompom3];
const BALL_URLS = [ball1, ball2, ball3, ball4, ball5];

const HITS_TO_POP = 10;
const HIT_COOLDOWN = 150;

// 테이크2 공 튕기기
const BALL_SIZES = [0.24, 0.18, 0.13];   // 지름 = 화면 짧은 변 × 비율
const BALL_MIN_SPEED = 2.5;               // px/프레임
const BALL_MAX_SPEED = 11;
const BALL_TOUCH_COOLDOWN = 250;          // ms, 한 공이 연달아 튕겨지지 않게
const BALL_HAND_PAD = 6;                  // 손가락 끝 두께만큼 판정 여유

interface BallBody extends Matter.Body {
  _img?: HTMLCanvasElement;
  _r?: number;
  _touchedAt?: number;
}
const RELEASE_RATIO = 1.2; // 닿음 판정 반경의 1.2배 밖으로 나가야 '떨어짐'

interface Imgs {
  bands: HTMLCanvasElement[];
  garland: HTMLCanvasElement;
  gourds: HTMLCanvasElement[];
  gourdFlash: HTMLCanvasElement[];
  popped: HTMLCanvasElement[];
  confetti: HTMLCanvasElement;
  medal: HTMLCanvasElement;
  pompoms: HTMLCanvasElement[];
  balls: HTMLCanvasElement[];
}

interface HitText { x: number; y: number; born: number; text: string }

export default function useSportsDayPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0,
) {
  const [hudText, setHudText] = useState('');

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);
  const shotsRef = useRef(shotsTaken);
  useEffect(() => { shotsRef.current = shotsTaken; }, [shotsTaken]);

  const rafRef = useRef<number>(0);
  const isRunning = useRef(false);
  const imgs = useRef<Imgs | null>(null);

  // 촬영 시작 전에 정하는 무작위 선택
  const bandIdx = useRef(0);
  const gourdIdx = useRef(0);
  const pompomPicks = useRef<number[]>([0, 0, 0, 0]);

  // 테이크2 공
  const ballEngine = useRef<Matter.Engine | null>(null);
  const balls = useRef<BallBody[]>([]);
  const prevPalms = useRef<({ x: number; y: number } | null)[]>([null, null]);

  // 박 상태
  const hits = useRef(0);
  const popped = useRef(false);
  const touching = useRef<Map<string, boolean>>(new Map());
  const lastHitAt = useRef(0);
  const swing = useRef({ angle: 0, vel: 0 });
  const flashUntil = useRef(0);
  const popAt = useRef(0);
  const hitTexts = useRef<HitText[]>([]);

  const resetGourd = () => {
    hits.current = 0;
    popped.current = false;
    touching.current = new Map();
    swing.current = { angle: 0, vel: 0 };
    hitTexts.current = [];
  };

  const clearBalls = () => {
    if (ballEngine.current) {
      Matter.World.clear(ballEngine.current.world, false);
      Matter.Engine.clear(ballEngine.current);
    }
    ballEngine.current = null;
    balls.current = [];
    prevPalms.current = [null, null];
  };

  /** 무중력 상자(화면 네 테두리) 안에 크기가 다른 공 2~3개를 띄운다 */
  const spawnBalls = (W: number, H: number, ballImgs: HTMLCanvasElement[]) => {
    const { Engine, Bodies, Composite, Body } = Matter;
    const engine = Engine.create({ gravity: { x: 0, y: 0 } });
    const T = 400;
    const wallOpts = { isStatic: true, restitution: 1, friction: 0, frictionStatic: 0 };
    Composite.add(engine.world, [
      Bodies.rectangle(W / 2, -T / 2, W + T * 2, T, wallOpts),
      Bodies.rectangle(W / 2, H + T / 2, W + T * 2, T, wallOpts),
      Bodies.rectangle(-T / 2, H / 2, T, H + T * 2, wallOpts),
      Bodies.rectangle(W + T / 2, H / 2, T, H + T * 2, wallOpts),
    ]);
    const count = 2 + randInt(2);
    const picks = pickDistinct(ballImgs.length, count);
    const base = Math.min(W, H);
    const list: BallBody[] = [];
    for (let i = 0; i < count; i++) {
      const r = (base * BALL_SIZES[i]) / 2;
      const x = W * (0.2 + 0.6 * ((i + 0.5) / count));
      const y = H * (0.25 + Math.random() * 0.3);
      const b = Bodies.circle(x, y, r, {
        restitution: 1, friction: 0, frictionStatic: 0, frictionAir: 0,
      }) as BallBody;
      b._img = ballImgs[picks[i]];
      b._r = r;
      b._touchedAt = 0;
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 2;
      Body.setVelocity(b, { x: Math.cos(a) * sp, y: Math.sin(a) * sp });
      Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.08);
      list.push(b);
    }
    Composite.add(engine.world, list);
    ballEngine.current = engine;
    balls.current = list;
  };

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    bandIdx.current = randInt(BAND_URLS.length);
    gourdIdx.current = randInt(GOURD_URLS.length);
    pompomPicks.current = pickPerTake(POMPOM_URLS.length);
    resetGourd();
    clearBalls();

    Promise.all([
      loadTrimmedList(BAND_URLS),
      loadTrimmedList([garlandUrl, confettiUrl, medalUrl]),
      loadTrimmedList(GOURD_URLS),
      loadTrimmedList(POPPED_URLS),
      loadTrimmedList(POMPOM_URLS),
      loadTrimmedList(BALL_URLS),
    ]).then(([bands, [garland, confetti, medal], gourds, poppedImgs, pompoms, balls]) => {
      imgs.current = {
        bands, garland, confetti, medal, gourds, pompoms, balls,
        popped: poppedImgs,
        gourdFlash: gourds.map(makeWhiteSilhouette),
      };
    });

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
      const take = takeOf(shotsRef.current);
      const im = imgs.current;

      // 1. 영상
      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);

      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];

      if (!im) {
        rafRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      // 2. 테이크4: 박을 터뜨렸으면 컨페티를 반투명 배경 효과로
      if (take === 4 && popped.current) {
        const cw = W;
        const ch = W * (im.confetti.height / im.confetti.width);
        const offset = ((now / 40) % ch);
        ctx.save();
        ctx.globalAlpha = 0.45;
        for (let y = -ch + offset; y < H; y += ch) ctx.drawImage(im.confetti, 0, y, cw, ch);
        ctx.restore();
      }

      // 3. 머리띠 (항상)
      const band = im.bands[bandIdx.current];
      for (const lms of faces) {
        const g = faceGeo(lms, toCanvas);
        const top = moveAlong(g.forehead, g.up, g.faceW * 0.14);
        drawSprite(ctx, band, top.x, top.y, g.faceW * 1.22, { rot: g.roll, anchorY: 0 });
      }

      // 3-1. 테이크2: 공 튕기기
      if (take === 2) {
        if (!ballEngine.current) spawnBalls(W, H, im.balls);
        const engine = ballEngine.current!;
        const { Body } = Matter;

        // 손 위치(손끝 다섯 개 + 손바닥 중심)와 손 이동 속도
        const handPts = hands.slice(0, 2).map((h, i) => {
          const palm = toCanvas(palmCenter(h));
          const prev = prevPalms.current[i];
          const vel = prev ? { x: palm.x - prev.x, y: palm.y - prev.y } : { x: 0, y: 0 };
          prevPalms.current[i] = palm;
          const pts = [4, 8, 12, 16, 20].map((k) => toCanvas(h[k]));
          pts.push(palm);
          return { pts, vel };
        });
        for (let i = hands.length; i < 2; i++) prevPalms.current[i] = null;

        for (const b of balls.current) {
          const r = b._r ?? 40;
          if (now - (b._touchedAt ?? 0) < BALL_TOUCH_COOLDOWN) continue;
          let hit: { x: number; y: number; vel: { x: number; y: number } } | null = null;
          let bestD = Infinity;
          for (const hp of handPts) {
            for (const p of hp.pts) {
              const d = Math.hypot(p.x - b.position.x, p.y - b.position.y);
              if (d < r + BALL_HAND_PAD && d < bestD) { bestD = d; hit = { ...p, vel: hp.vel }; }
            }
          }
          if (!hit) continue;
          b._touchedAt = now;
          let dx = b.position.x - hit.x;
          let dy = b.position.y - hit.y;
          const dl = Math.hypot(dx, dy);
          if (dl < 1e-3) { const a = Math.random() * Math.PI * 2; dx = Math.cos(a); dy = Math.sin(a); }
          else { dx /= dl; dy /= dl; }
          const handSpeed = Math.hypot(hit.vel.x, hit.vel.y);
          const sp = Math.min(BALL_MAX_SPEED, Math.max(Math.hypot(b.velocity.x, b.velocity.y), 5) + handSpeed * 0.4);
          Body.setVelocity(b, { x: dx * sp + hit.vel.x * 0.3, y: dy * sp + hit.vel.y * 0.3 });
          Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.2);
        }

        Matter.Engine.update(engine, 1000 / 60);

        for (const b of balls.current) {
          const r = b._r ?? 40;
          // 속도는 멈추지도, 너무 빠르지도 않게
          const v = Math.hypot(b.velocity.x, b.velocity.y);
          if (v < BALL_MIN_SPEED || v > BALL_MAX_SPEED) {
            const target = v < BALL_MIN_SPEED ? BALL_MIN_SPEED : BALL_MAX_SPEED;
            const k = v > 1e-3 ? target / v : 0;
            Body.setVelocity(b, k ? { x: b.velocity.x * k, y: b.velocity.y * k } : { x: target, y: 0 });
          }
          // 빠른 충돌로 벽을 뚫는 경우 대비: 화면 안으로 되돌림
          const cx = Math.min(W - r, Math.max(r, b.position.x));
          const cy = Math.min(H - r, Math.max(r, b.position.y));
          if (cx !== b.position.x || cy !== b.position.y) Body.setPosition(b, { x: cx, y: cy });
          if (b._img) drawSprite(ctx, b._img, b.position.x, b.position.y, widthForMaxSide(b._img, r * 2), { rot: b.angle });
        }
      } else if (ballEngine.current) {
        clearBalls();
      }

      // 4. 박 (테이크3)
      const gourdW = Math.min(W * (frameType === 'B' ? 0.38 : 0.26), H * 0.3);
      const string = H * 0.05;
      const gImg = im.gourds[gourdIdx.current];
      const gH = gourdW * (gImg.height / gImg.width);
      const gourdCenter = () => {
        const a = swing.current.angle;
        const d = string + gH * 0.55;
        return { x: W / 2 - Math.sin(a) * d, y: Math.cos(a) * d };
      };
      const gourdR = gourdW * 0.46;
      if (take === 3) {
        if (!popped.current) {
          const gc = gourdCenter();
          // 닿음 판정: 손(손끝 다섯 개 + 손바닥 중심) / 머리(이마~코 사이 원)
          const sources: { key: string; dist: number; reach: number; at: { x: number; y: number }; handIdx?: number }[] = [];
          hands.forEach((h, i) => {
            const pts = [4, 8, 12, 16, 20].map((k) => toCanvas(h[k]));
            pts.push(toCanvas(palmCenter(h)));
            let best = pts[0];
            let bestD = Infinity;
            for (const p of pts) {
              const d = Math.hypot(p.x - gc.x, p.y - gc.y);
              if (d < bestD) { bestD = d; best = p; }
            }
            sources.push({ key: `hand${i}`, dist: bestD, reach: gourdR, at: best, handIdx: i });
          });
          faces.forEach((lms, i) => {
            const g = faceGeo(lms, toCanvas);
            const head = moveAlong(g.forehead, g.up, -g.faceH * 0.15);
            const headR = g.faceW * 0.5;
            sources.push({ key: `head${i}`, dist: Math.hypot(head.x - gc.x, head.y - gc.y), reach: gourdR + headR, at: head });
          });

          const seen = new Set<string>();
          for (const s of sources) {
            seen.add(s.key);
            const was = touching.current.get(s.key) ?? false;
            const inside = s.dist < s.reach;
            const outside = s.dist > s.reach * RELEASE_RATIO;
            if (!was && inside) {
              touching.current.set(s.key, true);
              if (now - lastHitAt.current > HIT_COOLDOWN) {
                lastHitAt.current = now;
                hits.current += 1;
                const dir = s.at.x < gc.x ? -1 : 1; // 친 쪽 반대로 밀려남
                swing.current.vel += dir * 0.09;
                flashUntil.current = now + 160;
                hitTexts.current.push({ x: s.at.x, y: s.at.y, born: now, text: '퍽!' });
                if (hits.current >= HITS_TO_POP) {
                  popped.current = true;
                  popAt.current = now;
                  flashUntil.current = now + 300;
                }
              }
            } else if (was && outside) {
              touching.current.set(s.key, false);
            }
          }
          // 화면에서 사라진 손/머리는 '떨어짐'으로 처리
          for (const key of touching.current.keys()) if (!seen.has(key)) touching.current.set(key, false);
        }

        // 흔들림 (감쇠 진자)
        const sw = swing.current;
        sw.vel += -sw.angle * 0.012;
        sw.vel *= 0.95;
        sw.angle = Math.max(-0.6, Math.min(0.6, sw.angle + sw.vel));

        ctx.save();
        ctx.translate(W / 2, 0);
        ctx.rotate(sw.angle);
        ctx.strokeStyle = '#8B5E3C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, string + 4);
        ctx.stroke();
        if (popped.current) {
          const pImg = im.popped[gourdIdx.current];
          const pop = Math.min(1, (now - popAt.current) / 220);
          const pw = gourdW * (1.0 + 0.2 * pop);
          ctx.drawImage(pImg, -pw / 2, string, pw, pw * (pImg.height / pImg.width));
        } else {
          ctx.drawImage(gImg, -gourdW / 2, string, gourdW, gH);
          if (now < flashUntil.current) {
            ctx.globalAlpha = 0.75 * ((flashUntil.current - now) / 160);
            ctx.drawImage(im.gourdFlash[gourdIdx.current], -gourdW / 2, string, gourdW, gH);
            ctx.globalAlpha = 1;
          }
        }
        ctx.restore();

        // 남은 횟수 배지
        const remain = Math.max(0, HITS_TO_POP - hits.current);
        const label = popped.current ? '🎉 박 터짐!' : `남은 횟수 ${remain}`;
        const by = string + gH + 26;
        ctx.save();
        ctx.font = `700 ${Math.round(Math.max(16, gourdW * 0.13))}px "Jua", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const tw = ctx.measureText(label).width + 24;
        const th = Math.max(26, gourdW * 0.2);
        ctx.fillStyle = popped.current ? 'rgba(255, 206, 46, 0.95)' : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = '#1A1410';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(W / 2 - tw / 2, by - th / 2, tw, th, th / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1A1410';
        ctx.fillText(label, W / 2, by + 1);
        ctx.restore();

        // '퍽!' 데미지 글자
        hitTexts.current = hitTexts.current.filter((t) => now - t.born < 650);
        for (const t of hitTexts.current) {
          const age = (now - t.born) / 650;
          ctx.save();
          ctx.globalAlpha = 1 - age;
          ctx.font = `700 ${Math.round(26 + age * 10)}px "Jua", sans-serif`;
          ctx.textAlign = 'center';
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#1A1410';
          ctx.fillStyle = '#FF5A5A';
          ctx.strokeText(t.text, t.x, t.y - age * 40);
          ctx.fillText(t.text, t.x, t.y - age * 40);
          ctx.restore();
        }
      }

      // 5. 제스처 (V → 양손 폼폼)
      const takeIdx = Math.min(take, 4) - 1;
      const peace = hands.some((h) => isPeace(h, ar));
      const pompom = !peace && hands.length >= 2 && isUprightOpen(hands[0], ar) && isUprightOpen(hands[1], ar);

      if (peace) {
        for (const lms of faces) {
          const g = faceGeo(lms, toCanvas);
          const top = moveAlong(g.chin, g.up, -g.faceH * 0.12);
          const sway = Math.sin(now / 420) * 0.06;
          drawSprite(ctx, im.medal, top.x, top.y, g.faceW * 0.8, { rot: g.roll * 0.5 + sway, anchorY: 0 });
        }
      } else if (pompom) {
        const img = im.pompoms[pompomPicks.current[takeIdx]];
        for (const h of hands.slice(0, 2)) {
          const c = toCanvas(palmCenter(h));
          const hs = handSizePx(h, toCanvas);
          const shake = Math.sin(now / 90) * 0.12;
          drawSprite(ctx, img, c.x, c.y, hs * 2.6, { rot: shake });
        }
      }

      // 6. 테이크1 가랜드 (맨 위 레이어)
      if (take === 1) drawAnchored(ctx, im.garland, W, H, 'top', 1, 0.3);

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      const take = takeOf(shotsRef.current);
      if (take === 2) setHudText('⚽ 손으로 공을 튕겨 봐요!');
      else if (take === 3) setHudText(popped.current ? '🎉 박 터짐!' : `🎯 박: ${HITS_TO_POP - hits.current}대 남음`);
      else if (take === 4) setHudText(popped.current ? '🎊 컨페티 축하!' : '🏃 마지막 컷');
      else setHudText('🏃 운동회');
    }, 150);
    return () => clearInterval(iv);
  }, []);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    resetGourd();
    clearBalls();
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
