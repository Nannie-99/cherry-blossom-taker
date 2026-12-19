/**
 * useMagicPhysics – "🪄 마법 네컷" (F04)
 *
 *  - 모자1·모자2 중 하나를 시작할 때 정해 촬영 내내 머리 위에 씌움
 *  - 테이크2: 구슬프레임 하단 가운데 / 테이크3: 연기프레임 하단 / 테이크4: 마을프레임 하단
 *  - ☝️ 검지 하나만 펴서 움직이기 → 검지 끝에 봉1~4(테이크마다 무작위), 봉 끝을 따라 연기2·연기3 마법 가루
 *  - 🤲 양손 펼침(두 손 모두 손가락 3개 이상 펴짐) → 두 손 사이에 책1~4(테이크마다 무작위) 한 권 + 책 위로 연기1이 피어오름
 *    (인식이 잠깐 끊겨도 0.45초 동안은 유지해 깜빡이지 않게)
 *  - ✌️ V → V 손 위를 나비 마법(연기5) 2~3마리가 팔랑팔랑 떠다님
 *  - 🫶 손하트 → 사람을 뺀 배경 전체에 마법 오라(연기4 + 보랏빛) + 양 볼 발그레
 *    사람 영역은 MediaPipe 인물 분리(selfie_segmenter)로 구함. 브라우저 안에서만 처리하고 서버로 보내지 않는다.
 *    인물 분리 모델을 못 불러오면 오라를 화면 전체에 반투명으로 깐다.
 *  제스처 우선순위: 손하트 → V → 양손 펼침 → 검지 하나
 *  (V와 검지 하나는 '중지가 펴졌는지', 양손 펼침과 검지 하나는 '중지·약지가 펴졌는지'로 갈림)
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import { FilesetResolver, ImageSegmenter } from '@mediapipe/tasks-vision';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, videoCrop, drawAnchored, drawSprite, faceGeo, moveAlong, fingerState,
  isHeart, isPeace, isIndexOnly, palmCenter, handSizePx, randInt, pickPerTake, takeOf,
} from './autumnShared';
import type { HandLm } from './autumnShared';

import hat1 from '../assets/F04/모자1.png';
import hat2 from '../assets/F04/모자2.png';
import orbFrameUrl from '../assets/F04/구슬프레임.png';
import smokeFrameUrl from '../assets/F04/연기프레임.png';
import villageFrameUrl from '../assets/F04/마을프레임.png';
import wand1 from '../assets/F04/봉1.png';
import wand2 from '../assets/F04/봉2.png';
import wand3 from '../assets/F04/봉3.png';
import wand4 from '../assets/F04/봉4.png';
import smoke1 from '../assets/F04/연기1.png';
import smoke2 from '../assets/F04/연기2.png';
import smoke3 from '../assets/F04/연기3.png';
import smoke4 from '../assets/F04/연기4.png';
import smoke5 from '../assets/F04/연기5.png';
import book1 from '../assets/F04/책1.png';
import book2 from '../assets/F04/책2.png';
import book3 from '../assets/F04/책3.png';
import book4 from '../assets/F04/책4.png';

const HAT_URLS = [hat1, hat2];
const FRAME_URLS = [orbFrameUrl, smokeFrameUrl, villageFrameUrl];
const WAND_URLS = [wand1, wand2, wand3, wand4];
const SMOKE_URLS = [smoke1, smoke2, smoke3, smoke4, smoke5];
const BOOK_URLS = [book1, book2, book3, book4];

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const SEGMENTER_MODEL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

// 봉 그림에서 손끝이 잡는 위치(위=0, 아래=1)와 봉 끝(마법이 나오는 별/보석) 위치
const WAND_GRIP = 0.72;
const WAND_TIP = 0.18;

const BOOK_HOLD_MS = 450;
const PEACE_HOLD_MS = 250;
const AURA_HOLD_MS = 300;

// 배경 오라에 흩뿌릴 연기4 자리 (화면 비율 좌표, 크기 배율, 회전 속도)
const AURA_SLOTS = [
  { x: 0.1, y: 0.15, s: 0.55, spin: 1 }, { x: 0.5, y: 0.05, s: 0.5, spin: -1 },
  { x: 0.9, y: 0.15, s: 0.55, spin: 1 }, { x: 0.05, y: 0.55, s: 0.6, spin: -1 },
  { x: 0.95, y: 0.55, s: 0.6, spin: 1 }, { x: 0.15, y: 0.95, s: 0.55, spin: 1 },
  { x: 0.5, y: 1.0, s: 0.5, spin: -1 }, { x: 0.85, y: 0.95, s: 0.55, spin: -1 },
];

interface Imgs {
  hats: HTMLCanvasElement[];
  frames: HTMLCanvasElement[];
  wands: HTMLCanvasElement[];
  smokes: HTMLCanvasElement[];
  books: HTMLCanvasElement[];
}

interface Dust { x: number; y: number; vx: number; vy: number; size: number; life: number; maxLife: number; img: number; rot: number }
interface Puff { x: number; y: number; size: number; born: number; drift: number }

type Active = 'none' | 'heart' | 'peace' | 'book' | 'wand';

/** 손가락 네 개 중 '폄'인 개수 */
/**
 * 펴져 있는(접히지 않은) 손가락 수. 손바닥을 위로 펴면 손가락이 카메라 쪽을 향해 짧아 보여서
 * 'straight' 대신 'unclear'로 판정되는 경우가 많으므로 둘 다 '펴짐'으로 센다.
 */
const openishCount = (lm: HandLm, ar: number) =>
  (['index', 'middle', 'ring', 'pinky'] as const).filter((f) => {
    const s = fingerState(lm, f, ar);
    return s === 'straight' || s === 'unclear';
  }).length;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export default function useMagicPhysics(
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

  const hatIdx = useRef(0);
  const wandPicks = useRef<number[]>([0, 0, 0, 0]);
  const bookPicks = useRef<number[]>([0, 0, 0, 0]);

  const dust = useRef<Dust[]>([]);
  const puffs = useRef<Puff[]>([]);
  const lastPuffAt = useRef(0);

  // 마법책: 유지 시간 + 부드럽게 따라가는 위치/크기
  const bookUntil = useRef(0);
  const bookPos = useRef<{ x: number; y: number; w: number } | null>(null);

  // 나비: 유지 시간 + V 손 위 기준점 + 나타남 정도(0~1)
  const peaceUntil = useRef(0);
  const peaceAnchors = useRef<{ x: number; y: number; hs: number }[]>([]);
  const butterflyAlpha = useRef(0);

  // 오라: 인물 분리
  const segmenter = useRef<ImageSegmenter | null>(null);
  const segFailed = useRef(false);
  const maskCanvas = useRef<HTMLCanvasElement | null>(null);
  const maskReady = useRef(false);
  const auraLayer = useRef<HTMLCanvasElement | null>(null);
  const auraUntil = useRef(0);
  const auraAlpha = useRef(0);
  const frameNo = useRef(0);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    hatIdx.current = randInt(HAT_URLS.length);
    wandPicks.current = pickPerTake(WAND_URLS.length);
    bookPicks.current = pickPerTake(BOOK_URLS.length);

    Promise.all([
      loadTrimmedList(HAT_URLS),
      loadTrimmedList(FRAME_URLS),
      loadTrimmedList(WAND_URLS),
      loadTrimmedList(SMOKE_URLS),
      loadTrimmedList(BOOK_URLS),
    ]).then(([hats, frames, wands, smokes, books]) => {
      imgs.current = { hats, frames, wands, smokes, books };
    });

    // 인물 분리 모델 (마법 테마에서만 불러옴)
    if (!segmenter.current && !segFailed.current) {
      (async () => {
        try {
          const vision = await FilesetResolver.forVisionTasks(WASM_URL);
          const make = (delegate: 'GPU' | 'CPU') => ImageSegmenter.createFromOptions(vision, {
            baseOptions: { modelAssetPath: SEGMENTER_MODEL, delegate },
            runningMode: 'VIDEO',
            outputCategoryMask: false,
            outputConfidenceMasks: true,
          });
          let seg: ImageSegmenter;
          try { seg = await make('GPU'); } catch { seg = await make('CPU'); }
          if (!isRunning.current) { seg.close(); return; }
          segmenter.current = seg;
        } catch (e) {
          console.error('ImageSegmenter init error', e);
          segFailed.current = true;
        }
      })();
    }

    const sizeScale = frameType === 'B' ? 0.85 : 1;

    /** 현재 영상 프레임의 사람 영역을 maskCanvas(알파=사람일 확률)에 담는다 */
    const updateMask = (vid: HTMLVideoElement, faceNose: { x: number; y: number } | null) => {
      const seg = segmenter.current;
      if (!seg || vid.readyState < 2) return;
      try {
        seg.segmentForVideo(vid, performance.now(), (res) => {
          const m = res.confidenceMasks?.[0];
          if (!m) return;
          const mw = m.width;
          const mh = m.height;
          const data = m.getAsFloat32Array();
          // 마스크가 '배경 확률'로 나오는 경우를 대비해, 코 위치 값이 낮으면 뒤집는다
          let invert = false;
          if (faceNose) {
            const px = Math.min(mw - 1, Math.max(0, Math.round(faceNose.x * mw)));
            const py = Math.min(mh - 1, Math.max(0, Math.round(faceNose.y * mh)));
            invert = data[py * mw + px] < 0.5;
          }
          let mc = maskCanvas.current;
          if (!mc) { mc = document.createElement('canvas'); maskCanvas.current = mc; }
          if (mc.width !== mw || mc.height !== mh) { mc.width = mw; mc.height = mh; }
          const mctx = mc.getContext('2d')!;
          const img = mctx.createImageData(mw, mh);
          for (let i = 0; i < data.length; i++) {
            const v = invert ? 1 - data[i] : data[i];
            img.data[i * 4 + 3] = Math.max(0, Math.min(255, v * 255));
          }
          mctx.putImageData(img, 0, 0);
          maskReady.current = true;
        });
      } catch (e) {
        console.error('segment error', e);
      }
    };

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
      const takeIdx = Math.min(take, 4) - 1;
      const im = imgs.current;
      frameNo.current += 1;

      // 1. 영상 + 은은한 보랏빛
      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);
      ctx.fillStyle = 'rgba(70, 30, 120, 0.08)';
      ctx.fillRect(0, 0, W, H);

      if (!im) {
        rafRef.current = requestAnimationFrame(renderLoop);
        return;
      }

      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];
      const geos = faces.map((lms) => faceGeo(lms, toCanvas));

      // 2. 제스처 판정 (손하트 → V → 양손 펼침 → 검지 하나)
      const heart = isHeart(hands, ar);
      const peace = !heart && hands.some((h) => isPeace(h, ar));
      const twoHands = hands.length >= 2;
      // 두 손 모두 네 손가락 중 3개 이상 펴져 있으면 마법책 (주먹·검지 하나·V는 여기서 걸러짐)
      const bookPose = twoHands && openishCount(hands[0], ar) >= 3 && openishCount(hands[1], ar) >= 3;
      if (!heart && !peace && bookPose) bookUntil.current = now + BOOK_HOLD_MS;
      if (heart || peace) bookUntil.current = 0;
      const bookOn = now < bookUntil.current;

      let active: Active = 'none';
      if (heart) active = 'heart';
      else if (peace) active = 'peace';
      else if (bookOn) active = 'book';
      else if (hands.some((h) => isIndexOnly(h, ar))) active = 'wand';

      // 3. 🫶 마법 오라 (사람 뒤 배경 전체) – 영상 바로 위, 모자·볼 홍조보다 아래
      if (heart) auraUntil.current = now + AURA_HOLD_MS;
      const auraOn = now < auraUntil.current;
      auraAlpha.current = lerp(auraAlpha.current, auraOn ? 1 : 0, 0.15);
      // 오라가 켜져 있으면 매 프레임, 아니면 가끔씩 마스크를 갱신해 켜지는 순간 바로 쓸 수 있게
      if (segmenter.current && (auraOn || frameNo.current % 12 === 0)) {
        updateMask(vid, faces[0] ? faces[0][1] : null);
      }
      if (auraAlpha.current > 0.02) {
        let layer = auraLayer.current;
        if (!layer) { layer = document.createElement('canvas'); auraLayer.current = layer; }
        if (layer.width !== W || layer.height !== H) { layer.width = W; layer.height = H; }
        const lctx = layer.getContext('2d')!;
        lctx.globalCompositeOperation = 'source-over';
        lctx.clearRect(0, 0, W, H);

        const glow = lctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.15, W / 2, H / 2, Math.max(W, H) * 0.75);
        glow.addColorStop(0, 'rgba(160, 90, 255, 0.18)');
        glow.addColorStop(1, 'rgba(110, 40, 200, 0.55)');
        lctx.fillStyle = glow;
        lctx.fillRect(0, 0, W, H);

        const aura = im.smokes[3];
        const big = Math.max(W, H);
        AURA_SLOTS.forEach((s, k) => {
          const pulse = 0.55 + 0.3 * Math.sin(now / 600 + k);
          drawSprite(lctx, aura, s.x * W, s.y * H, big * s.s, { alpha: pulse, rot: (now / 4000) * s.spin + k });
        });

        if (maskReady.current && maskCanvas.current) {
          const mc = maskCanvas.current;
          const { vW, vH, sx, sy, sw, sh } = videoCrop(vid, W, H);
          const kx = mc.width / vW;
          const ky = mc.height / vH;
          lctx.globalCompositeOperation = 'destination-out';
          lctx.save();
          lctx.scale(-1, 1);
          lctx.drawImage(mc, sx * kx, sy * ky, sw * kx, sh * ky, -W, 0, W, H);
          lctx.restore();
          lctx.globalCompositeOperation = 'source-over';
          ctx.save();
          ctx.globalAlpha = auraAlpha.current;
        } else {
          // 인물 분리를 못 쓰면 화면 전체에 반투명으로
          ctx.save();
          ctx.globalAlpha = auraAlpha.current * 0.55;
        }
        ctx.drawImage(layer, 0, 0);
        ctx.restore();

        // 양 볼 발그레
        for (const g of geos) {
          for (const c of [g.cheekL, g.cheekR]) {
            const r = g.faceW * 0.2;
            const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
            grad.addColorStop(0, `rgba(255, 95, 140, ${0.5 * auraAlpha.current})`);
            grad.addColorStop(1, 'rgba(255, 95, 140, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 4. 마법사 모자 (항상)
      const hat = im.hats[hatIdx.current];
      for (const g of geos) {
        const base = moveAlong(g.forehead, g.up, g.faceW * 0.1);
        drawSprite(ctx, hat, base.x, base.y, g.faceW * 1.45, { rot: g.roll, anchorY: 0.9 });
      }

      // 5. 🤲 마법책 한 권 (두 손 사이) + 피어오르는 연기1
      if (active === 'book') {
        const book = im.books[bookPicks.current[takeIdx]];
        if (twoHands) {
          const a = toCanvas(palmCenter(hands[0]));
          const b = toCanvas(palmCenter(hands[1]));
          const hs = (handSizePx(hands[0], toCanvas) + handSizePx(hands[1], toCanvas)) / 2;
          const target = {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            w: Math.min(W * 0.5, Math.max(hs * 2, Math.hypot(a.x - b.x, a.y - b.y) * 1.1)),
          };
          const p = bookPos.current;
          bookPos.current = p
            ? { x: lerp(p.x, target.x, 0.35), y: lerp(p.y, target.y, 0.35), w: lerp(p.w, target.w, 0.25) }
            : target;
        }
        const p = bookPos.current;
        if (p) {
          const bh = p.w * (book.height / book.width);
          drawSprite(ctx, book, p.x, p.y, p.w, { anchorY: 0.75 });
          if (now - lastPuffAt.current > 220) {
            lastPuffAt.current = now;
            puffs.current.push({ x: p.x, y: p.y - bh * 0.55, size: p.w * 0.5, born: now, drift: (Math.random() - 0.5) * 0.6 });
          }
        }
      } else {
        bookPos.current = null;
      }
      const PUFF_LIFE = 1600;
      puffs.current = puffs.current.filter((p) => now - p.born < PUFF_LIFE);
      for (const p of puffs.current) {
        const t = (now - p.born) / PUFF_LIFE;
        const alpha = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
        drawSprite(ctx, im.smokes[0], p.x + p.drift * t * 60, p.y - t * 120 * sizeScale, p.size * (0.6 + t * 0.9),
          { alpha: alpha * 0.85 });
      }

      // 6. ☝️ 마법봉 + 마법 가루
      if (active === 'wand') {
        const wand = im.wands[wandPicks.current[takeIdx]];
        for (const h of hands) {
          if (!isIndexOnly(h, ar)) continue;
          const tip = toCanvas(h[8]);
          const base = toCanvas(h[5]);
          let ux = tip.x - base.x;
          let uy = tip.y - base.y;
          const ul = Math.hypot(ux, uy) || 1;
          ux /= ul; uy /= ul;
          const rot = Math.atan2(ux, -uy);
          const ww = handSizePx(h, toCanvas) * 0.95;
          const wh = ww * (wand.height / wand.width);
          drawSprite(ctx, wand, tip.x, tip.y, ww, { rot, anchorY: WAND_GRIP });
          const star = { x: tip.x + ux * wh * (WAND_GRIP - WAND_TIP), y: tip.y + uy * wh * (WAND_GRIP - WAND_TIP) };
          const emit = 2 + randInt(2);
          for (let e = 0; e < emit; e++) {
            const maxLife = 50 + Math.random() * 40;
            dust.current.push({
              x: star.x + (Math.random() - 0.5) * 6,
              y: star.y + (Math.random() - 0.5) * 6,
              vx: (Math.random() - 0.5) * 0.5,
              vy: -0.1 - Math.random() * 0.4,
              size: (16 + Math.random() * 22) * sizeScale,
              life: maxLife,
              maxLife,
              img: 1 + randInt(2), // 연기2 또는 연기3
              rot: Math.random() * Math.PI * 2,
            });
          }
        }
        if (dust.current.length > 360) dust.current.splice(0, dust.current.length - 360);
      }
      const remaining: Dust[] = [];
      for (const d of dust.current) {
        d.x += d.vx;
        d.y += d.vy;
        d.life -= 1;
        if (d.life <= 0) continue;
        drawSprite(ctx, im.smokes[d.img], d.x, d.y, d.size * (0.7 + 0.3 * (d.life / d.maxLife)),
          { alpha: d.life / d.maxLife, rot: d.rot });
        remaining.push(d);
      }
      dust.current = remaining;

      // 7. ✌️ 나비 마법: V 손 위를 2~3마리가 팔랑팔랑 떠다님
      if (active === 'peace') {
        peaceUntil.current = now + PEACE_HOLD_MS;
        const vHands = hands.filter((h) => isPeace(h, ar)).slice(0, 2);
        const next = vHands.map((h) => {
          const a = toCanvas(h[8]);
          const b = toCanvas(h[12]);
          return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hs: handSizePx(h, toCanvas) };
        });
        peaceAnchors.current = next.map((t, i) => {
          const p = peaceAnchors.current[i];
          return p ? { x: lerp(p.x, t.x, 0.35), y: lerp(p.y, t.y, 0.35), hs: lerp(p.hs, t.hs, 0.2) } : t;
        });
      }
      const peaceOn = now < peaceUntil.current;
      butterflyAlpha.current = lerp(butterflyAlpha.current, peaceOn ? 1 : 0, 0.18);
      if (butterflyAlpha.current > 0.02) {
        const fly = im.smokes[4];
        const t = now / 1000;
        peaceAnchors.current.forEach((p, hi) => {
          const count = 3;
          for (let k = 0; k < count; k++) {
            const ph = k * 2.1 + hi * 1.3;
            // 손끝 위쪽에서 작은 8자 궤도로 맴돌기
            const x = p.x + Math.sin(t * 1.4 + ph) * p.hs * 0.9;
            const y = p.y - p.hs * (0.9 + 0.35 * k) + Math.sin(t * 2.8 + ph) * p.hs * 0.3;
            const flap = 0.85 + 0.15 * Math.sin(now / 90 + ph);
            drawSprite(ctx, fly, x, y, p.hs * (1.0 - 0.15 * k) * flap, {
              alpha: butterflyAlpha.current,
              rot: Math.sin(t * 3 + ph) * 0.18,
            });
          }
        });
      } else {
        peaceAnchors.current = [];
      }

      // 8. 테이크별 프레임 (맨 위 레이어)
      const [orb, smokeFrame, village] = im.frames;
      if (take === 2) drawAnchored(ctx, orb, W, H, 'bottom', 0.3, 0.42);
      else if (take === 3) drawAnchored(ctx, smokeFrame, W, H, 'bottom', 1, 0.6);
      else if (take === 4) drawAnchored(ctx, village, W, H, 'bottom', 1, 0.55);

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      setHudText(`✨ 마법 가루: ${dust.current.length}`);
    }, 150);
    return () => clearInterval(iv);
  }, []);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    dust.current = [];
    puffs.current = [];
    peaceAnchors.current = [];
    bookPos.current = null;
    maskReady.current = false;
    if (segmenter.current) {
      segmenter.current.close();
      segmenter.current = null;
    }
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
