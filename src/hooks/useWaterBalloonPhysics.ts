/**
 * useWaterBalloonPhysics – Dedicated physics & rendering hook for the
 * "🏖️ 물풍선 대전 네컷" (Water Balloon Fight) theme.
 *
 * Behaviour (feature request):
 *  1. Balloons emerge from the top / left / right edges (random) and bounce
 *     around the screen (no gravity, elastic walls) until popped. The number
 *     kept ON SCREEN depends on the cut:
 *       cut1 → 1, cut2 → 2, cut3 → 4, cut4 → 6. (always maintained)
 *  2. Balloon images S04/1~13. They rotate a little when bouncing off the
 *     screen edges for a natural feel. Fall from random x. No two balloons
 *     on screen share the same image at the same time.
 *  3. Poking a balloon with a finger → balloon disappears and a random splash
 *     image (S04/21~28) appears, holds 2s, then fades out. Splash size is
 *     random between 1x and 4x of its base size.
 *  4. ✌️ (peace)  → rainbow image (S04/29) above the head.
 *  5. 🫶 (heart)  → all balloons grow to 1.2x over 0.8s, then pop at once
 *                   (balloon reset gesture).
 *  6. ✊ (fist) → a random water gun image (S04/14~20) is drawn over the fist.
 *     Guns face right by default; if the fist is on the left half of the screen
 *     the image is mirrored. Only ONE gun is shown at a time (random). If both
 *     hands make a fist, only one hand (random) holds it.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults, Gesture } from './useMediaPipe';

// ─── Asset URLs (Vite resolves these at build time) ─────────────────────────
import balloon1 from '../assets/S04/1.png';
import balloon2 from '../assets/S04/2.png';
import balloon3 from '../assets/S04/3.png';
import balloon4 from '../assets/S04/4.png';
import balloon5 from '../assets/S04/5.png';
import balloon6 from '../assets/S04/6.png';
import balloon7 from '../assets/S04/7.png';
import balloon8 from '../assets/S04/8.png';
import balloon9 from '../assets/S04/9.png';
import balloon10 from '../assets/S04/10.png';
import balloon11 from '../assets/S04/11.png';
import balloon12 from '../assets/S04/12.png';
import balloon13 from '../assets/S04/13.png';
import gun14 from '../assets/S04/14.png';
import gun15 from '../assets/S04/15.png';
import gun16 from '../assets/S04/16.png';
import gun17 from '../assets/S04/17.png';
import gun18 from '../assets/S04/18.png';
import gun19 from '../assets/S04/19.png';
import gun20 from '../assets/S04/20.png';
import splash21 from '../assets/S04/21.png';
import splash22 from '../assets/S04/22.png';
import splash23 from '../assets/S04/23.png';
import splash24 from '../assets/S04/24.png';
import splash25 from '../assets/S04/25.png';
import splash26 from '../assets/S04/26.png';
import splash27 from '../assets/S04/27.png';
import splash28 from '../assets/S04/28.png';
import rainbow29 from '../assets/S04/29.png';

const BALLOON_URLS = [
  balloon1, balloon2, balloon3, balloon4, balloon5, balloon6, balloon7,
  balloon8, balloon9, balloon10, balloon11, balloon12, balloon13,
];
const GUN_URLS = [gun14, gun15, gun16, gun17, gun18, gun19, gun20];
const SPLASH_URLS = [splash21, splash22, splash23, splash24, splash25, splash26, splash27, splash28];

// 컷(촬영 횟수)별 화면에 항상 유지할 물풍선 개수
const TARGETS = [1, 2, 4, 6];

// 손하트 초기화 애니메이션 길이(ms)
const RESET_DURATION = 800;
// splash 유지 시간(ms) + 페이드 아웃 시간(ms)
const SPLASH_HOLD = 2000;
const SPLASH_FADE = 800;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

interface BalloonBody extends Matter.Body {
  _img?: HTMLImageElement;
  _imgIdx?: number; // 현재 화면에서 이미지 중복을 막기 위한 인덱스
  _size?: number;   // 그려지는 폭(px)
}

interface Splash {
  img: HTMLImageElement;
  x: number;
  y: number;
  size: number;    // 최종 폭(px)
  bornAt: number;  // 생성 시각(ms)
}

export default function useWaterBalloonPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0
) {
  const [particleCount, setParticleCount] = useState(0);

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);

  const shotsRef = useRef(shotsTaken);
  useEffect(() => { shotsRef.current = shotsTaken; }, [shotsTaken]);

  const engineRef = useRef<Matter.Engine | null>(null);
  const balloonBodies = useRef<BalloonBody[]>([]);
  const splashes = useRef<Splash[]>([]);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);
  const isRunning = useRef(false);

  // Loaded images
  const balloonImgs = useRef<HTMLImageElement[]>([]);
  const gunImgs = useRef<HTMLImageElement[]>([]);
  const splashImgs = useRef<HTMLImageElement[]>([]);
  const rainbowImg = useRef<HTMLImageElement | null>(null);
  const imgsLoaded = useRef(false);

  // Gesture / animation state
  const prevGestureRef = useRef<Gesture>('none');
  const resetRef = useRef<{ startedAt: number } | null>(null);

  // Water gun state (kept stable while the gesture is held)
  const gunActiveRef = useRef(false);
  const gunImgIdxRef = useRef(0);
  const gunHandRef = useRef(0);

  const getCropParams = useCallback((vW: number, vH: number, cW: number, cH: number) => {
    const aspectVid = vW / vH;
    const aspectCv = cW / cH;
    let sx = 0, sy = 0, sw = vW, sh = vH;
    if (aspectVid > aspectCv) { sw = vH * aspectCv; sx = (vW - sw) / 2; }
    else { sh = vW / aspectCv; sy = (vH - sh) / 2; }
    return { sx, sy, sw, sh };
  }, []);

  // ── Load images once ─────────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      ...BALLOON_URLS.map(loadImage),
      ...GUN_URLS.map(loadImage),
      ...SPLASH_URLS.map(loadImage),
      loadImage(rainbow29),
    ]).then((imgs) => {
      let off = 0;
      balloonImgs.current = imgs.slice(off, off += BALLOON_URLS.length);
      gunImgs.current = imgs.slice(off, off += GUN_URLS.length);
      splashImgs.current = imgs.slice(off, off += SPLASH_URLS.length);
      rainbowImg.current = imgs[off];
      imgsLoaded.current = true;
    });
  }, []);

  // ── Helper: spawn a splash where a balloon popped ────────────────────────
  const spawnSplash = useCallback((x: number, y: number, baseSize: number) => {
    if (!splashImgs.current.length) return;
    const img = splashImgs.current[Math.floor(Math.random() * splashImgs.current.length)];
    const scale = 1 + Math.random() * 3; // 1x ~ 4x
    splashes.current.push({ img, x, y, size: baseSize * scale, bornAt: Date.now() });
  }, []);

  // ── Finger-gun detection & water gun drawing ─────────────────────────────
  const drawGunOverlay = useCallback((
    ctx: CanvasRenderingContext2D,
    ai: AIResults,
    toCanvas: (lm: { x: number; y: number }) => { x: number; y: number },
  ) => {
    const hands = ai.hands?.landmarks;
    if (!hands || !hands.length || !gunImgs.current.length) { gunActiveRef.current = false; return; }

    // 주먹 판정: 네 손가락(검지·중지·약지·새끼)이 모두 접힘
    const isFistHand = (lm: { x: number; y: number }[]) => {
      const d = (a: number, b: number) => Math.hypot(lm[a].x - lm[b].x, lm[a].y - lm[b].y);
      const indexCurl = d(8, 0) < d(6, 0);
      const middleCurl = d(12, 0) < d(10, 0);
      const ringCurl = d(16, 0) < d(14, 0);
      const pinkyCurl = d(20, 0) < d(18, 0);
      return indexCurl && middleCurl && ringCurl && pinkyCurl;
    };

    const halfW = ctx.canvas.width / 2;
    const gunHands: { idx: number; dirRight: boolean; center: { x: number; y: number }; size: number }[] = [];
    hands.forEach((hand, i) => {
      if (!isFistHand(hand)) return;
      const palm = toCanvas(hand[9]);
      const wrist = toCanvas(hand[0]);
      const size = Math.hypot(palm.x - wrist.x, palm.y - wrist.y) || 40;
      // 주먹이 놓인 화면 쪽으로 물총이 향함(왼쪽 절반이면 좌우 반전)
      gunHands.push({ idx: i, dirRight: palm.x >= halfW, center: palm, size });
    });

    if (!gunHands.length) { gunActiveRef.current = false; return; }

    // 한 번에 하나만 랜덤 생성. 제스처가 새로 시작될 때만 이미지/손 재추첨.
    if (!gunActiveRef.current) {
      gunImgIdxRef.current = Math.floor(Math.random() * gunImgs.current.length);
      gunHandRef.current = gunHands[Math.floor(Math.random() * gunHands.length)].idx;
      gunActiveRef.current = true;
    } else if (!gunHands.some((g) => g.idx === gunHandRef.current)) {
      // 잡고 있던 손이 총모양을 풀면 남은 손 중 하나로 이동
      gunHandRef.current = gunHands[Math.floor(Math.random() * gunHands.length)].idx;
    }

    const chosen = gunHands.find((g) => g.idx === gunHandRef.current) ?? gunHands[0];
    const img = gunImgs.current[gunImgIdxRef.current];
    if (!img || !img.naturalWidth) return;

    const gunW = chosen.size * 4.0;
    const gunH = gunW * (img.naturalHeight / img.naturalWidth);
    const dir = chosen.dirRight ? 1 : -1; // 왼쪽을 가리키면 좌우 반전

    ctx.save();
    ctx.translate(chosen.center.x, chosen.center.y - gunH * 0.12);
    ctx.scale(dir, 1);
    ctx.drawImage(img, -gunW / 2, -gunH / 2, gunW, gunH);
    ctx.restore();
  }, []);

  // ── Init ──────────────────────────────────────────────────────────────────
  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body, Events } = Matter;

    // 무중력 상자: 물풍선이 관성으로 움직이다 사방 벽에 튕기며 계속 돌아다님.
    const engine = Engine.create({ gravity: { x: 0, y: 0 } });
    engineRef.current = engine;

    const wallOpt = { isStatic: true, restitution: 1, friction: 0, render: { visible: false } };
    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { ...wallOpt });
    const ceiling = Bodies.rectangle(canvas.width / 2, -25, canvas.width * 2, 50, { ...wallOpt });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 2, { ...wallOpt });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 2, { ...wallOpt });
    Composite.add(engine.world, [floor, ceiling, wallL, wallR]);

    // Give balloons a natural spin whenever they bounce off an edge/floor.
    Events.on(engine, 'collisionStart', (evt) => {
      for (const pair of evt.pairs) {
        const b = balloonBodies.current.find((bb) => bb === pair.bodyA || bb === pair.bodyB);
        if (b) Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.28);
      }
    });

    const spawnBalloon = () => {
      if (!balloonImgs.current.length) return;
      // 화면에 이미 떠 있는 이미지와 겹치지 않는 인덱스만 후보로.
      const used = new Set(balloonBodies.current.map((b) => b._imgIdx));
      const available = balloonImgs.current
        .map((_, i) => i)
        .filter((i) => !used.has(i));
      if (available.length === 0) return;
      const imgIdx = available[Math.floor(Math.random() * available.length)];
      const img = balloonImgs.current[imgIdx];

      const scale = frameType === 'B' ? 0.85 : 1.0;
      const size = (95 + Math.random() * 35) * scale; // 그려지는 폭
      const r = size * 0.42;
      const w = canvas.width;
      const h = canvas.height;

      // 위·왼쪽·오른쪽 세 방향 중 랜덤으로 화면 안쪽을 향해 튀어나옴.
      const speed = 3.5 + Math.random() * 3;
      const edge = Math.floor(Math.random() * 3); // 0: 위, 1: 왼쪽, 2: 오른쪽
      let x: number, y: number, vx: number, vy: number;
      if (edge === 0) {
        x = r + Math.random() * Math.max(1, w - 2 * r);
        y = r + 1;
        vx = (Math.random() - 0.5) * 4;
        vy = speed;
      } else if (edge === 1) {
        x = r + 1;
        y = r + Math.random() * Math.max(1, h - 2 * r);
        vx = speed;
        vy = (Math.random() - 0.5) * 4;
      } else {
        x = w - r - 1;
        y = r + Math.random() * Math.max(1, h - 2 * r);
        vx = -speed;
        vy = (Math.random() - 0.5) * 4;
      }

      const body = Bodies.circle(x, y, r, {
        frictionAir: 0,
        restitution: 1,
        friction: 0,
        frictionStatic: 0,
        mass: 0.5,
        render: { visible: false },
      }) as BalloonBody;
      body._img = img;
      body._imgIdx = imgIdx;
      body._size = size;

      Body.setVelocity(body, { x: vx, y: vy });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.12);

      balloonBodies.current.push(body);
      Composite.add(engine.world, body);
    };

    // ── Spawn loop: keep the target number of balloons on screen ──
    spawnTimerRef.current = window.setInterval(() => {
      if (!imgsLoaded.current || !engineRef.current || !stageCanvasRef.current) return;
      if (resetRef.current) return; // 초기화 애니메이션 중에는 새로 만들지 않음
      const target = TARGETS[Math.min(shotsRef.current, TARGETS.length - 1)];
      if (balloonBodies.current.length < target) spawnBalloon();
    }, 260);

    // ── Render loop ──────────────────────────────────────────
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

      // 1. Mirrored video
      ctx.save();
      ctx.scale(-1, 1);
      const vW = vid.videoWidth || 1280;
      const vH = vid.videoHeight || 720;
      const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);
      ctx.drawImage(vid, sx, sy, sw, sh, -W, 0, W, H);
      ctx.restore();

      // 살짝 시원한 톤(사람은 잘 보이도록 아주 옅게)
      ctx.fillStyle = 'rgba(130, 200, 255, 0.05)';
      ctx.fillRect(0, 0, W, H);

      // 정규화 랜드마크 → 미러링된 캔버스 좌표
      const toCanvas = (lm: { x: number; y: number }) => ({
        x: (1 - (lm.x * vW - sx) / sw) * W,
        y: ((lm.y * vH - sy) / sh) * H,
      });

      const ai = aiRef.current;
      const gesture = ai.gesture;

      // 2. 손하트 초기화 트리거 (heart로 처음 진입할 때 1회)
      if (gesture === 'heart' && prevGestureRef.current !== 'heart' && !resetRef.current && balloonBodies.current.length > 0) {
        resetRef.current = { startedAt: now };
      }
      prevGestureRef.current = gesture;

      // 초기화 진행: 전체 물풍선을 1.2배까지 키운 뒤 한번에 터뜨림
      let resetScale = 1;
      if (resetRef.current) {
        const t = Math.min(1, (now - resetRef.current.startedAt) / RESET_DURATION);
        resetScale = 1 + 0.2 * t;
        if (t >= 1) {
          for (const b of balloonBodies.current) {
            spawnSplash(b.position.x, b.position.y, (b._size ?? 100) * 1.2);
            Composite.remove(engineRef.current.world, b);
          }
          balloonBodies.current = [];
          resetRef.current = null;
          resetScale = 1;
        }
      }

      // 3. Step physics
      Matter.Engine.update(engineRef.current, 1000 / 60);

      // 무중력이라 멈추거나 너무 빨라지지 않도록 속도를 일정 범위로 유지
      for (const b of balloonBodies.current) {
        const v = b.velocity;
        const sp = Math.hypot(v.x, v.y);
        if (sp > 9) {
          Matter.Body.setVelocity(b, { x: (v.x / sp) * 9, y: (v.y / sp) * 9 });
        } else if (sp < 1.2) {
          const ang = Math.random() * Math.PI * 2;
          Matter.Body.setVelocity(b, { x: Math.cos(ang) * 3, y: Math.sin(ang) * 3 });
        }
      }

      // 안전장치: 어쩌다 화면 밖으로 크게 벗어난 풍선 제거
      for (let i = balloonBodies.current.length - 1; i >= 0; i--) {
        const b = balloonBodies.current[i];
        if (b.position.y > H + 250 || b.position.x < -250 || b.position.x > W + 250) {
          Composite.remove(engineRef.current.world, b);
          balloonBodies.current.splice(i, 1);
        }
      }

      // 4. 손가락 콕 찌르기 → 닿은 풍선 pop + splash
      //    (peace/heart/초기화 중에는 오작동 방지를 위해 비활성)
      if (gesture !== 'heart' && gesture !== 'peace' && !resetRef.current && ai.hands?.landmarks?.length) {
        for (const hand of ai.hands.landmarks) {
          const d = (a: number, b: number) => Math.hypot(hand[a].x - hand[b].x, hand[a].y - hand[b].y);
          // 검지가 펴져 있을 때만 '찌르기'로 인정
          if (d(8, 0) <= d(6, 0)) continue;
          const tip = toCanvas(hand[8]);
          for (let i = balloonBodies.current.length - 1; i >= 0; i--) {
            const b = balloonBodies.current[i];
            const r = (b._size ?? 100) * 0.55;
            if (Math.hypot(tip.x - b.position.x, tip.y - b.position.y) < r) {
              spawnSplash(b.position.x, b.position.y, b._size ?? 100);
              Composite.remove(engineRef.current.world, b);
              balloonBodies.current.splice(i, 1);
            }
          }
        }
      }

      // 5. Draw balloons
      for (const b of balloonBodies.current) {
        if (!b._img || !b._img.naturalWidth) continue;
        const s = (b._size ?? 100) * resetScale;
        const aspect = b._img.naturalHeight / b._img.naturalWidth || 1;
        ctx.save();
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        ctx.drawImage(b._img, -s / 2, -(s * aspect) / 2, s, s * aspect);
        ctx.restore();
      }

      // 6. Draw splashes (2초 유지 후 페이드 아웃)
      splashes.current = splashes.current.filter((sp) => now - sp.bornAt < SPLASH_HOLD + SPLASH_FADE);
      for (const sp of splashes.current) {
        if (!sp.img.naturalWidth) continue;
        const age = now - sp.bornAt;
        const alpha = age <= SPLASH_HOLD ? 1 : Math.max(0, 1 - (age - SPLASH_HOLD) / SPLASH_FADE);
        const aspect = sp.img.naturalHeight / sp.img.naturalWidth || 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(sp.img, sp.x - sp.size / 2, sp.y - (sp.size * aspect) / 2, sp.size, sp.size * aspect);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // 7. 물총 오버레이 (총모양 제스처)
      drawGunOverlay(ctx, ai, toCanvas);

      // 8. 무지개 오버레이 (V 제스처)
      if (gesture === 'peace' && ai.face?.faceLandmarks?.length && rainbowImg.current?.naturalWidth) {
        const img = rainbowImg.current;
        for (const lms of ai.face.faceLandmarks) {
          const forehead = toCanvas(lms[10]);
          const left = toCanvas(lms[234]);
          const right = toCanvas(lms[454]);
          const faceW = Math.hypot(right.x - left.x, right.y - left.y) || 160;
          const rw = faceW * 2.6;
          const rh = rw * (img.naturalHeight / img.naturalWidth);
          const bob = Math.sin(now / 500) * 5;
          // 머리가 무지개 아치 안쪽에 들어오도록 훨씬 아래로 내림
          ctx.drawImage(img, forehead.x - rw / 2, forehead.y - rh + faceW * 0.55 + bob, rw, rh);
        }
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };

    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, getCropParams, frameType, spawnSplash, drawGunOverlay]);

  // ── HUD count = balloons currently on screen ─────────────────────────────
  useEffect(() => {
    const iv = setInterval(() => setParticleCount(balloonBodies.current.length), 150);
    return () => clearInterval(iv);
  }, []);

  // ── Destroy ────────────────────────────────────────────────────────────────
  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    clearInterval(spawnTimerRef.current);
    if (engineRef.current) {
      Matter.World.clear(engineRef.current.world, false);
      Matter.Engine.clear(engineRef.current);
      engineRef.current = null;
    }
    balloonBodies.current = [];
    splashes.current = [];
    resetRef.current = null;
    gunActiveRef.current = false;
  }, []);

  return { initPhysics, destroyPhysics, particleCount };
}
