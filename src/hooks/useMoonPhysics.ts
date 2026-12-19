/**
 * useMoonPhysics – "🌕 보름달 네컷" (F02)
 *
 *  - 테이크1: 화면을 살짝 어둡게(밤하늘) + 오른쪽 위에 작은 보름달
 *  - 테이크2: 토끼프레임1~6 중 하나를 오른쪽에 고정
 *  - 테이크3: 테이크2와 다른 토끼를 왼쪽에 고정
 *  - 테이크4: 분홍·초록·흰색 송편이 하늘에서 떨어짐 + 송편프레임 하단 가운데
 *  - ✌️ V → 머리 위 토끼머리띠1~3 (테이크마다 무작위)
 *  - 🤲 양손 꽃받침(턱 아래에서 두 손 모으기) → 얼굴과 몸통을 둘러싸는 타원 위에 가을반짝1~4
 *  제스처 우선순위: V → 꽃받침 (V를 한 손이라도 하고 있으면 꽃받침으로 보지 않음)
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawAnchoredByArea, drawSprite, faceGeo, moveAlong,
  isPeace, isFlowerCup, widthForMaxSide, randInt, pickDistinct, pickPerTake, takeOf,
} from './autumnShared';

// 테이크2·3 토끼가 그림 비율과 상관없이 비슷한 크기로 보이도록 화면 면적의 13%로 맞춤
const RABBIT_AREA = 0.13;

import moonUrl from '../assets/F02/보름달.png';
import rabbit1 from '../assets/F02/토끼프레임1.png';
import rabbit2 from '../assets/F02/토끼프레임2.png';
import rabbit3 from '../assets/F02/토끼프레임3.png';
import rabbit4 from '../assets/F02/토끼프레임4.png';
import rabbit5 from '../assets/F02/토끼프레임5.png';
import rabbit6 from '../assets/F02/토끼프레임6.png';
import pinkCake from '../assets/F02/분홍송편.png';
import greenCake from '../assets/F02/초록송편.png';
import whiteCake from '../assets/F02/흰색송편.png';
import cakeFrameUrl from '../assets/F02/송편프레임.png';
import sparkle1 from '../assets/F02/가을반짝1.png';
import sparkle2 from '../assets/F02/가을반짝2.png';
import sparkle3 from '../assets/F02/가을반짝3.png';
import sparkle4 from '../assets/F02/가을반짝4.png';
import ears1 from '../assets/F02/토끼머리띠1.png';
import ears2 from '../assets/F02/토끼머리띠2.png';
import ears3 from '../assets/F02/토끼머리띠3.png';

const RABBIT_URLS = [rabbit1, rabbit2, rabbit3, rabbit4, rabbit5, rabbit6];
const CAKE_URLS = [pinkCake, greenCake, whiteCake];
const SPARKLE_URLS = [sparkle1, sparkle2, sparkle3, sparkle4];
const EARS_URLS = [ears1, ears2, ears3];

interface CakeBody extends Matter.Body {
  _img?: HTMLCanvasElement;
  _size?: number;
  _opacity?: number;
}

interface Imgs {
  moon: HTMLCanvasElement;
  rabbits: HTMLCanvasElement[];
  cakes: HTMLCanvasElement[];
  cakeFrame: HTMLCanvasElement;
  sparkles: HTMLCanvasElement[];
  ears: HTMLCanvasElement[];
}

// 얼굴+몸통을 감싸는 타원 위 반짝이 배치 (각도·거리 흔들림·크기 배율·반짝 주기 위상)
const SPARKLE_COUNT = 14;
const SPARKLE_SLOTS = Array.from({ length: SPARKLE_COUNT }, (_, i) => ({
  angle: (i / SPARKLE_COUNT) * Math.PI * 2 + (Math.random() - 0.5) * 0.25,
  dist: 0.92 + Math.random() * 0.16,
  size: 0.22 + Math.random() * 0.2,
  phase: Math.random() * Math.PI * 2,
  img: i % SPARKLE_URLS.length,
}));

export default function useMoonPhysics(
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

  const engineRef = useRef<Matter.Engine | null>(null);
  const faceBodyRef = useRef<Matter.Body | null>(null);
  const cakeBodies = useRef<CakeBody[]>([]);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);
  const isRunning = useRef(false);
  const imgs = useRef<Imgs | null>(null);

  // 촬영 시작 시 정해 두는 무작위 선택
  const rabbitPicks = useRef<number[]>([0, 1]);   // [테이크2(오른쪽), 테이크3(왼쪽)]
  const earsPicks = useRef<number[]>([0, 0, 0, 0]);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    rabbitPicks.current = pickDistinct(RABBIT_URLS.length, 2);
    earsPicks.current = pickPerTake(EARS_URLS.length);

    Promise.all([
      loadTrimmedList([moonUrl, cakeFrameUrl]),
      loadTrimmedList(RABBIT_URLS),
      loadTrimmedList(CAKE_URLS),
      loadTrimmedList(SPARKLE_URLS),
      loadTrimmedList(EARS_URLS),
    ]).then(([[moon, cakeFrame], rabbits, cakes, sparkles, ears]) => {
      imgs.current = { moon, cakeFrame, rabbits, cakes, sparkles, ears };
    });

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body } = Matter;
    const engine = Engine.create({ gravity: { x: 0, y: 0.9 } });
    engineRef.current = engine;

    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { isStatic: true });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    const face = Bodies.circle(-500, -500, 85, { isStatic: true });
    faceBodyRef.current = face;
    Composite.add(engine.world, [floor, wallL, wallR, face]);

    // ── 송편 낙하: 테이크4에서만 ──
    spawnTimerRef.current = window.setInterval(() => {
      const im = imgs.current;
      if (!im || !engineRef.current || !stageCanvasRef.current) return;
      if (takeOf(shotsRef.current) !== 4) return;
      const w = stageCanvasRef.current.width;
      const img = im.cakes[randInt(im.cakes.length)];
      const scale = frameType === 'B' ? 0.8 : 1.0;
      const size = (36 + Math.random() * 14) * scale;
      const body = Bodies.circle(Math.random() * w, -40, size * 0.4, {
        frictionAir: 0.03,
        restitution: 0.25,
        friction: 0.6,
        mass: 0.4,
      }) as CakeBody;
      body._img = img;
      body._size = size;
      body._opacity = 1;
      Body.setVelocity(body, { x: (Math.random() - 0.5) * 1.5, y: 2 });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.12);
      cakeBodies.current.push(body);
      Composite.add(engine.world, body);

      const LIMIT = frameType === 'B' ? 45 : 60;
      if (cakeBodies.current.length > LIMIT) {
        const excess = cakeBodies.current.length - LIMIT;
        for (let i = 0; i < excess; i++) {
          const target = cakeBodies.current[i];
          target._opacity = Math.max(0, (target._opacity ?? 1) - 0.2);
          if (target._opacity <= 0) {
            Composite.remove(engine.world, target);
            cakeBodies.current.splice(i, 1);
          }
        }
      }
    }, 260);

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
      const im = imgs.current;

      // 1. 영상
      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);

      // 2. 테이크1: 살짝 어둡게 (밤하늘 느낌)
      if (take === 1) {
        ctx.fillStyle = 'rgba(12, 16, 48, 0.3)';
        ctx.fillRect(0, 0, W, H);
      }

      // 3. 테이크가 바뀌면 남은 송편 정리
      if (take !== 4 && cakeBodies.current.length) {
        for (const b of cakeBodies.current) Matter.Composite.remove(engineRef.current.world, b);
        cakeBodies.current = [];
      }

      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];

      // 4. 머리 충돌체 (송편이 머리에 톡톡)
      if (faces[0]) Body.setPosition(faceBodyRef.current!, toCanvas(faces[0][1]));
      else Body.setPosition(faceBodyRef.current!, { x: -500, y: -500 });

      Matter.Engine.update(engineRef.current, 1000 / 60);
      for (const b of cakeBodies.current) {
        if (!b._img) continue;
        if (b._opacity !== undefined && b._opacity < 1) b._opacity = Math.max(0, b._opacity - 0.02);
        drawSprite(ctx, b._img, b.position.x, b.position.y, widthForMaxSide(b._img, b._size ?? 40), {
          rot: b.angle,
          alpha: b._opacity ?? 1,
        });
      }

      if (im) {
        // 5. 제스처 (V → 꽃받침)
        const peace = hands.some((h) => isPeace(h, ar));
        const cup = !peace && isFlowerCup(hands, faces[0], ar);

        if (peace) {
          const ears = im.ears[earsPicks.current[Math.min(take, 4) - 1]];
          for (const lms of faces) {
            const g = faceGeo(lms, toCanvas);
            const base = moveAlong(g.forehead, g.up, g.faceW * 0.12);
            drawSprite(ctx, ears, base.x, base.y, g.faceW * 1.0, { rot: g.roll, anchorY: 0.92 });
          }
        } else if (cup && faces[0]) {
          // 얼굴과 몸통(가슴께)을 둘러싸는 타원 위에서 천천히 돌며 반짝
          const g = faceGeo(faces[0], toCanvas);
          const top = moveAlong(g.forehead, g.up, g.faceH * 0.35);
          const bottom = moveAlong(g.chin, g.up, -g.faceH * 2.0);
          const cx = (top.x + bottom.x) / 2;
          const cy = (top.y + bottom.y) / 2;
          const rx = g.faceW * 1.3;
          const ry = Math.hypot(bottom.x - top.x, bottom.y - top.y) / 2;
          for (const s of SPARKLE_SLOTS) {
            const tw = 0.5 + 0.5 * Math.sin(now / 280 + s.phase);
            const a = s.angle + now / 4000;
            const img = im.sparkles[s.img];
            const lx = Math.cos(a) * rx * s.dist;
            const ly = Math.sin(a) * ry * s.dist;
            // 머리 기울기만큼 타원도 회전
            const x = cx + lx * Math.cos(g.roll) - ly * Math.sin(g.roll);
            const y = cy + lx * Math.sin(g.roll) + ly * Math.cos(g.roll);
            drawSprite(ctx, img, x, y, widthForMaxSide(img, g.faceW * s.size * (0.7 + 0.5 * tw)),
              { alpha: 0.35 + 0.65 * tw });
          }
        }

        // 6. 테이크별 고정 장식 (맨 위 레이어)
        if (take === 1) {
          ctx.save();
          ctx.shadowColor = 'rgba(255, 236, 170, 0.9)';
          ctx.shadowBlur = 28;
          drawAnchored(ctx, im.moon, W, H, 'top-right', 0.17, 0.22, Math.min(W, H) * 0.04);
          ctx.restore();
        } else if (take === 2) {
          drawAnchoredByArea(ctx, im.rabbits[rabbitPicks.current[0]], W, H, 'right', RABBIT_AREA, 0.42, 0.6);
        } else if (take === 3) {
          drawAnchoredByArea(ctx, im.rabbits[rabbitPicks.current[1]], W, H, 'left', RABBIT_AREA, 0.42, 0.6);
        } else if (take === 4) {
          drawAnchored(ctx, im.cakeFrame, W, H, 'bottom', 0.46, 0.32);
        }
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      const take = takeOf(shotsRef.current);
      const label = ['🌕 보름달', '🐰 토끼(오른쪽)', '🐰 토끼(왼쪽)', '🍡 송편'][Math.min(take, 4) - 1];
      setHudText(take === 4 ? `${label}: ${cakeBodies.current.length}` : label);
    }, 150);
    return () => clearInterval(iv);
  }, []);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    clearInterval(spawnTimerRef.current);
    if (engineRef.current) {
      Matter.World.clear(engineRef.current.world, false);
      Matter.Engine.clear(engineRef.current);
      engineRef.current = null;
    }
    cakeBodies.current = [];
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
