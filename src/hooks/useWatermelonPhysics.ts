/**
 * useWatermelonPhysics – Dedicated physics & rendering hook for the
 * "🍉 수박 파티 네컷" (Watermelon Party) theme.
 *
 * Behaviour (see public/summer.md + feature request):
 *  1. Each of the 4 cuts gets ONE large watermelon image (S02/1~7) stamped
 *     onto the bottom 1/3 as the top-most layer. The 4 cuts never repeat.
 *  2. Physics (falling objects) is DISABLED for cuts 1~3.
 *  3. ✌️ (peace)      → random sunglasses (S02/13~17) placed over the eyes.
 *  4. 🫶 (heart)      → 🍉 emoji poked onto the cheeks (below the eyes), anywhere.
 *  5. Cut 4 ONLY      → watermelon seeds (S02/8~12) fall from the sky and
 *                       stack on the head / hands (same as the cherry theme).
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults, Gesture } from './useMediaPipe';

// ─── Asset URLs (Vite resolves these at build time) ─────────────────────────
import melon1 from '../assets/S02/1.png';
import melon2 from '../assets/S02/2.png';
import melon3 from '../assets/S02/3.png';
import melon4 from '../assets/S02/4.png';
import melon5 from '../assets/S02/5.png';
import melon6 from '../assets/S02/6.png';
import melon7 from '../assets/S02/7.png';
import seed8 from '../assets/S02/8.png';
import seed9 from '../assets/S02/9.png';
import seed10 from '../assets/S02/10.png';
import seed11 from '../assets/S02/11.png';
import seed12 from '../assets/S02/12.png';
import sun13 from '../assets/S02/13.png';
import sun14 from '../assets/S02/14.png';
import sun15 from '../assets/S02/15.png';
import sun16 from '../assets/S02/16.png';
import sun17 from '../assets/S02/17.png';

const MELON_URLS = [melon1, melon2, melon3, melon4, melon5, melon6, melon7];
const SEED_URLS = [seed8, seed9, seed10, seed11, seed12];
const SUN_URLS = [sun13, sun14, sun15, sun16, sun17];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

interface SeedBody extends Matter.Body {
  _img?: HTMLImageElement;
  _size?: number;
  _opacity?: number;
  _age?: number;
}

// Fisher–Yates shuffle → returns the first `count` distinct indices of [0..n-1]
function pickDistinct(n: number, count: number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

export default function useWatermelonPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0
) {
  const [particleCount, setParticleCount] = useState(0);

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);

  // Latest shot index visible inside the (long-lived) render / spawn closures.
  const shotsRef = useRef(shotsTaken);
  useEffect(() => { shotsRef.current = shotsTaken; }, [shotsTaken]);

  const engineRef = useRef<Matter.Engine | null>(null);
  const faceBodyRef = useRef<Matter.Body | null>(null);
  const handBodies = useRef<Matter.Body[]>([]);
  const lastHandPos = useRef<{ x: number; y: number }[]>([{ x: -500, y: -500 }, { x: -500, y: -500 }]);
  const lastFacePos = useRef<{ x: number; y: number }>({ x: -500, y: -500 });
  const seedBodies = useRef<SeedBody[]>([]);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);
  const isRunning = useRef(false);

  // Loaded images
  const melonImgs = useRef<HTMLImageElement[]>([]);
  const seedImgs = useRef<HTMLImageElement[]>([]);
  const sunImgs = useRef<HTMLImageElement[]>([]);
  const imgsLoaded = useRef(false);

  // Distinct watermelon assigned to each of the 4 cuts (no repeats).
  const cutMelonOrder = useRef<number[]>([]);

  // Keep the random sunglasses pick stable while the peace gesture is held.
  const prevGestureRef = useRef<Gesture>('none');
  const sunIdxRef = useRef(0);

  const getCropParams = useCallback((vW: number, vH: number, cW: number, cH: number) => {
    const aspectVid = vW / vH;
    const aspectCv = cW / cH;
    let sx = 0, sy = 0, sw = vW, sh = vH;
    if (aspectVid > aspectCv) { sw = vH * aspectCv; sx = (vW - sw) / 2; }
    else { sh = vW / aspectCv; sy = (vH - sh) / 2; }
    return { sx, sy, sw, sh };
  }, []);

  // ── Load images once ───────────────────────────────────────────────────
  useEffect(() => {
    Promise.all([
      ...MELON_URLS.map(loadImage),
      ...SEED_URLS.map(loadImage),
      ...SUN_URLS.map(loadImage),
    ]).then((imgs) => {
      let off = 0;
      melonImgs.current = imgs.slice(off, off += MELON_URLS.length);
      seedImgs.current = imgs.slice(off, off += SEED_URLS.length);
      sunImgs.current = imgs.slice(off, off += SUN_URLS.length);
      imgsLoaded.current = true;
    });
  }, []);

  // ── Bounding box of the big stamped watermelon (shared by draw + gesture) ──
  const getBottomMelonRect = useCallback((W: number, H: number) => {
    if (!imgsLoaded.current || melonImgs.current.length === 0 || cutMelonOrder.current.length === 0) return null;
    const cut = Math.min(shotsRef.current, cutMelonOrder.current.length - 1);
    const img = melonImgs.current[cutMelonOrder.current[cut]];
    if (!img || !img.naturalWidth) return null;

    let dh = H * 0.42;
    let dw = dh * (img.naturalWidth / img.naturalHeight);
    const maxW = W * 0.95;
    if (dw > maxW) { dw = maxW; dh = dw * (img.naturalHeight / img.naturalWidth); }
    const x = (W - dw) / 2;
    const y = H - dh; // bottom-aligned inside the lower third
    return { x, y, w: dw, h: dh, img };
  }, []);

  // ── Gesture overlays (✌️ sunglasses / 🫶 cheek watermelon) ──
  const drawGestureOverlay = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number, ai: AIResults, vid: HTMLVideoElement) => {
    const { gesture, face } = ai;
    const vW = vid.videoWidth || 1280;
    const vH = vid.videoHeight || 720;
    const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);

    // Landmark → mirrored canvas coordinate
    const toCanvas = (lm: { x: number; y: number }) => ({
      x: (1 - (lm.x * vW - sx) / sw) * W,
      y: ((lm.y * vH - sy) / sh) * H,
    });

    // Re-roll the sunglasses pick only when peace first appears.
    if (gesture === 'peace' && prevGestureRef.current !== 'peace' && sunImgs.current.length) {
      sunIdxRef.current = Math.floor(Math.random() * sunImgs.current.length);
    }
    prevGestureRef.current = gesture;

    // ── ✌️ (peace) → sunglasses on every detected face ──
    if (gesture === 'peace' && face?.faceLandmarks?.length && sunImgs.current.length) {
      const img = sunImgs.current[sunIdxRef.current];
      if (img && img.naturalWidth) {
        for (const lms of face.faceLandmarks) {
          const eyeR = toCanvas(lms[33]);   // shown on the RIGHT after mirroring
          const eyeL = toCanvas(lms[263]);  // shown on the LEFT after mirroring
          const cx = (eyeR.x + eyeL.x) / 2;
          const cy = (eyeR.y + eyeL.y) / 2;
          // Measure left-eye → right-eye so the glasses stay upright
          // (angle ≈ 0 when the head is level; previously flipped upside down).
          const dx = eyeR.x - eyeL.x;
          const dy = eyeR.y - eyeL.y;
          const angle = Math.atan2(dy, dx);
          const eyeDist = Math.hypot(dx, dy);
          const gw = eyeDist * 2.1 * 0.9;
          const gh = gw * (img.naturalHeight / img.naturalWidth);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angle);
          ctx.drawImage(img, -gw / 2, -gh / 2, gw, gh);
          ctx.restore();
        }
      }
    }
    // ── 🫶 (heart) → 🍉 poked onto the cheeks (below the eyes) ──
    else if (gesture === 'heart' && face?.faceLandmarks?.length) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const lms of face.faceLandmarks) {
        const leftCheek = toCanvas(lms[50]);
        const rightCheek = toCanvas(lms[280]);
        const fL = toCanvas(lms[234]);
        const fR = toCanvas(lms[454]);
        const faceW = Math.hypot(fR.x - fL.x, fR.y - fL.y);
        const size = Math.max(16, faceW * 0.22);
        const pop = 1 + Math.sin(Date.now() / 250) * 0.08;
        ctx.font = `${size * pop}px serif`;
        ctx.fillText('🍉', leftCheek.x, leftCheek.y);
        ctx.fillText('🍉', rightCheek.x, rightCheek.y);
      }
      ctx.restore();
    }
  }, [getCropParams]);

  // ── Big bottom watermelon stamped onto each cut (top-most layer) ─────────
  const drawBottomMelon = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number) => {
    const rect = getBottomMelonRect(W, H);
    if (!rect) return;
    ctx.drawImage(rect.img, rect.x, rect.y, rect.w, rect.h);
  }, [getBottomMelonRect]);

  // ── Init ────────────────────────────────────────────────────────────────
  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body } = Matter;

    // Slightly stronger gravity than the cherry theme → seeds fall a bit faster.
    const engine = Engine.create({ gravity: { x: 0, y: 1.0 } });
    engineRef.current = engine;

    // Assign a distinct watermelon to each of the 4 cuts.
    cutMelonOrder.current = pickDistinct(MELON_URLS.length, 4);

    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { isStatic: true, render: { visible: false } });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true, render: { visible: false } });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true, render: { visible: false } });

    const face = Bodies.circle(-500, -500, 90, { isStatic: true, isSensor: false, render: { visible: false } });
    const hand1 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2, render: { visible: false } });
    const hand2 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2, render: { visible: false } });

    faceBodyRef.current = face;
    handBodies.current = [hand1, hand2];

    Composite.add(engine.world, [floor, wallL, wallR, face, hand1, hand2]);

    // ── Spawn loop (seeds fall ONLY during the 4th cut) ──────
    spawnTimerRef.current = window.setInterval(() => {
      if (!imgsLoaded.current || !engineRef.current || !stageCanvasRef.current) return;
      if (shotsRef.current !== 3) return; // cut 4 only → physics disabled for cuts 1~3
      const w = stageCanvasRef.current.width;
      const idx = Math.floor(Math.random() * seedImgs.current.length);
      const img = seedImgs.current[idx];

      const scale = frameType === 'B' ? 0.8 : 1.0;
      const size = (26 + Math.random() * 16) * scale;

      const body = Bodies.circle(Math.random() * w, -40, size / 2, {
        frictionAir: 0.02,
        restitution: 0.35,
        friction: 0.6,
        mass: 0.3,
        render: { visible: false },
      }) as SeedBody;
      body._img = img;
      body._size = size;
      body._opacity = 1;
      body._age = 0;

      // Extra downward kick so the seeds drop quickly.
      Body.setVelocity(body, { x: (Math.random() - 0.5) * 1.5, y: 3 });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.2);

      seedBodies.current.push(body);
      Composite.add(engine.world, body);

      const LIMIT = frameType === 'B' ? 70 : 90;
      if (seedBodies.current.length > LIMIT) {
        const excess = seedBodies.current.length - LIMIT;
        for (let i = 0; i < excess; i++) {
          const target = seedBodies.current[i];
          target._opacity = Math.max(0, (target._opacity ?? 1) - 0.18);
          if (target._opacity <= 0) {
            Composite.remove(engine.world, target);
            seedBodies.current.splice(i, 1);
          }
        }
      }
    }, 220);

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

      // 1. Mirrored video
      ctx.save();
      ctx.scale(-1, 1);
      const vW = vid.videoWidth || 1280;
      const vH = vid.videoHeight || 720;
      const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);
      ctx.drawImage(vid, sx, sy, sw, sh, -W, 0, W, H);
      ctx.restore();

      // 2. Sync face / hands with the AI landmarks
      const { face: faceData, hands, gesture } = aiRef.current;
      if (faceData?.faceLandmarks?.[0]) {
        const nose = faceData.faceLandmarks[0][1];
        const fnx = (nose.x * vW - sx) / sw;
        const fny = (nose.y * vH - sy) / sh;
        const newX = (1 - fnx) * W;
        const newY = fny * H;
        const lx = lastFacePos.current.x;
        const ly = lastFacePos.current.y;
        const dx = lx === -500 ? 0 : (newX - lx);
        const dy = ly === -500 ? 0 : (newY - ly);
        Matter.Body.setPosition(faceBodyRef.current!, { x: newX, y: newY });
        Matter.Body.setVelocity(faceBodyRef.current!, { x: dx, y: dy });
        lastFacePos.current = { x: newX, y: newY };
      } else {
        Matter.Body.setPosition(faceBodyRef.current!, { x: -500, y: -500 });
        Matter.Body.setVelocity(faceBodyRef.current!, { x: 0, y: 0 });
        lastFacePos.current = { x: -500, y: -500 };
      }

      handBodies.current.forEach((hb, i) => {
        const h = hands?.landmarks?.[i];
        if (h && gesture === 'open_palm') {
          const hnx = (h[9].x * vW - sx) / sw;
          const hny = (h[9].y * vH - sy) / sh;
          const newX = (1 - hnx) * W;
          const newY = hny * H;
          const lx = lastHandPos.current[i].x;
          const ly = lastHandPos.current[i].y;
          const dx = lx === -500 ? 0 : (newX - lx);
          const dy = ly === -500 ? 0 : (newY - ly);
          Matter.Body.setPosition(hb, { x: newX, y: newY });
          Matter.Body.setVelocity(hb, { x: dx, y: dy });
          lastHandPos.current[i] = { x: newX, y: newY };
        } else {
          Matter.Body.setPosition(hb, { x: -500, y: -500 });
          Matter.Body.setVelocity(hb, { x: 0, y: 0 });
          lastHandPos.current[i] = { x: -500, y: -500 };
        }
      });

      // 3. Step physics
      Matter.Engine.update(engineRef.current, 1000 / 60);

      // 4. Draw seeds
      for (const b of seedBodies.current) {
        if (!b._img) continue;
        b._age = (b._age ?? 0) + 1;
        if (b._opacity !== undefined && b._opacity < 1) {
          b._opacity = Math.max(0, b._opacity - 0.02);
        }
        ctx.save();
        ctx.globalAlpha = b._opacity ?? 1;
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        const s = b._size ?? 30;
        ctx.drawImage(b._img, -s / 2, -s / 2, s, s);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      // 5. Gesture overlays
      drawGestureOverlay(ctx, W, H, aiRef.current, vid);

      // 6. Big watermelon stamped onto the bottom (top-most layer)
      drawBottomMelon(ctx, W, H);

      rafRef.current = requestAnimationFrame(renderLoop);
    };

    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, getCropParams, drawGestureOverlay, drawBottomMelon, frameType]);

  // ── Count seeds stacked on the hands (HUD) ──────────────────────────────
  useEffect(() => {
    const checkCount = setInterval(() => {
      const onHandIds = new Set<number>();
      const arr = seedBodies.current;

      arr.forEach((p) => {
        const speedOk = p.speed < 2.5;
        handBodies.current.forEach((hb) => {
          if (hb.position.x === -500) return;
          const onHand = speedOk &&
            Math.abs(p.position.y - (hb.position.y - 20)) < 60 &&
            Math.abs(p.position.x - hb.position.x) < 120;
          if (onHand) onHandIds.add(p.id);
        });
      });

      // Multi-pass: seeds resting on other stacked seeds also count.
      for (let pass = 0; pass < 3; pass++) {
        let added = false;
        arr.forEach((p) => {
          if (onHandIds.has(p.id)) return;
          for (const other of arr) {
            if (onHandIds.has(other.id) && other.id !== p.id) {
              const hDist = Math.abs(p.position.x - other.position.x);
              const vDist = other.position.y - p.position.y;
              if (hDist < 50 && vDist > 2 && vDist < 60 && p.speed < 2.5) {
                onHandIds.add(p.id);
                added = true;
                break;
              }
            }
          }
        });
        if (!added) break;
      }

      setParticleCount(onHandIds.size);
    }, 100);
    return () => clearInterval(checkCount);
  }, []);

  // ── Destroy ─────────────────────────────────────────────────────────────
  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    clearInterval(spawnTimerRef.current);
    if (engineRef.current) {
      Matter.World.clear(engineRef.current.world, false);
      Matter.Engine.clear(engineRef.current);
      engineRef.current = null;
    }
    seedBodies.current = [];
  }, []);

  return { initPhysics, destroyPhysics, particleCount };
}
