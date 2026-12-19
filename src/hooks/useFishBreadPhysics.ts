/**
 * useFishBreadPhysics – "🐟 붕어빵 네컷" (W03)
 *
 *  - 화면 전체를 살짝 따뜻한 색감으로(코드 필터)
 *  - 프레임: 테이크1 붕어빵프레임(포장마차) / 테이크2 프레임 없음 / 테이크3 붕어빵프레임 (2)
 *  - 테이크4: 붕어빵1~3이 하늘에서 떨어지고, 머리나 손에 닿으면 톡 튕겨 나감
 *  - 🖐️ 손바닥 펼치기 → 손바닥 조금 아래쪽에 붕어빵1~3(손을 펼 때마다 무작위) + 위로 일렁이며 올라가는 열기
 *  - 🫶 손하트 → 양 볼에 붕어빵 볼터치
 *  - 😮 입 크게 벌리기 → 입 옆에 '냠!' 글자가 톡
 *  - ✌️ V → 머리 위 비니1~7 (눈송이 네컷과 같은 방식)
 *  손 제스처 우선순위: 손하트 → V → 손바닥 (입 동작은 얼굴이라 함께 나올 수 있음)
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawSprite, faceGeo,
  isHeart, isPeace, isOpenHand, palmCenter, handSizePx, widthForMaxSide, randInt, takeOf,
} from './autumnShared';
import {
  createSnow, createHold, createMouthLatch, pickNoRepeat, nextDifferent, beanieFit, mouthCenter, mouthOpenRatio,
} from './winterShared';
import type { SnowLevel } from './winterShared';

import bread1 from '../assets/W03/붕어빵1.png';
import bread2 from '../assets/W03/붕어빵2.png';
import bread3 from '../assets/W03/붕어빵3.png';
import cheekUrl from '../assets/W03/붕어빵 볼터치.png';
import heatUrl from '../assets/W03/열기.png';
import cartFrameUrl from '../assets/W03/붕어빵프레임.png';
import pileFrameUrl from '../assets/W03/붕어빵프레임 (2).png';
import beanie1 from '../assets/W03/비니1.png';
import beanie2 from '../assets/W03/비니2.png';
import beanie3 from '../assets/W03/비니3.png';
import beanie4 from '../assets/W03/비니4.png';
import beanie5 from '../assets/W03/비니5.png';
import beanie6 from '../assets/W03/비니6.png';
import beanie7 from '../assets/W03/비니7.png';

const BREAD_URLS = [bread1, bread2, bread3];
const FRAME_URLS = [cartFrameUrl, pileFrameUrl];
const BEANIE_URLS = [beanie1, beanie2, beanie3, beanie4, beanie5, beanie6, beanie7];

interface Imgs {
  breads: HTMLCanvasElement[];
  cheek: HTMLCanvasElement;
  heat: HTMLCanvasElement;
  frames: HTMLCanvasElement[];
  beanies: HTMLCanvasElement[];
}

interface Faller { x: number; y: number; vx: number; vy: number; rot: number; vr: number; size: number; img: number; bounced: number }
interface Yum { faceIdx: number; born: number; side: number }

type HandGesture = 'none' | 'heart' | 'peace' | 'palm';

const GRAVITY = 0.32;
const YUM_LIFE = 1100;

export default function useFishBreadPhysics(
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

  // 손바닥 붕어빵: 손을 새로 펼 때마다(=palm 제스처가 새로 시작될 때마다) 바로 전과 다른 붕어빵
  const palmBread = useRef(0);
  const palmStartSeen = useRef(-1);
  const beaniePicks = useRef<number[]>([0, 0, 0, 0]);

  const fallers = useRef<Faller[]>([]);
  const lastSpawnAt = useRef(0);
  const bounceCount = useRef(0);
  const yums = useRef<Yum[]>([]);
  const mouthWasOpen = useRef<boolean[]>([]);
  const lastYumAt = useRef<number[]>([]);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    palmBread.current = randInt(BREAD_URLS.length);
    palmStartSeen.current = -1;
    beaniePicks.current = pickNoRepeat(BEANIE_URLS.length);

    Promise.all([
      loadTrimmedList(BREAD_URLS),
      loadTrimmedList([cheekUrl, heatUrl]),
      loadTrimmedList(FRAME_URLS),
      loadTrimmedList(BEANIE_URLS),
    ]).then(([breads, [cheek, heat], frames, beanies]) => {
      imgs.current = { breads, cheek, heat, frames, beanies };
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
      const take = takeOf(shotsRef.current);
      const takeIdx = Math.min(take, 4) - 1;

      // 1. 영상 + 따뜻한 색감 필터
      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.fillStyle = 'rgba(255, 150, 60, 0.45)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(255, 190, 120, 0.07)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      const im = imgs.current;
      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];
      const geos = faces.map((lms) => faceGeo(lms, toCanvas));

      if (im) {
        const hd = hold.current;
        // 2. 손 제스처 (손하트 → V → 손바닥)
        let gesture: HandGesture = 'none';
        if (hd.update('heart', isHeart(hands, ar), now)) gesture = 'heart';
        else if (hd.update('peace', hands.some((h) => isPeace(h, ar)), now)) gesture = 'peace';
        else if (hd.update('palm', hands.some((h) => isOpenHand(h, ar)), now)) gesture = 'palm';

        if (gesture === 'peace') {
          const bi = beaniePicks.current[takeIdx];
          for (const g of geos) {
            const { p, w, anchorY } = beanieFit(bi, g);
            drawSprite(ctx, im.beanies[bi], p.x, p.y, w, { rot: g.roll, anchorY });
          }
        } else if (gesture === 'heart') {
          for (const g of geos) {
            const w = widthForMaxSide(im.cheek, g.faceW * 0.26);
            const bob = Math.sin(now / 300) * 0.06;
            drawSprite(ctx, im.cheek, g.cheekL.x, g.cheekL.y, w, { rot: g.roll + bob });
            drawSprite(ctx, im.cheek, g.cheekR.x, g.cheekR.y, w, { rot: g.roll - bob, flipX: true });
          }
        } else if (gesture === 'palm') {
          const started = hd.startedAt('palm');
          if (started !== palmStartSeen.current) {
            palmStartSeen.current = started;
            palmBread.current = nextDifferent(BREAD_URLS.length, palmBread.current);
          }
          const bread = im.breads[palmBread.current];
          for (const h of hands.slice(0, 2)) {
            if (!isOpenHand(h, ar)) continue;
            const c = toCanvas(palmCenter(h));
            const hs = handSizePx(h, toCanvas);
            const bw = widthForMaxSide(bread, hs * 2.0);
            const bh = bw * (bread.height / bread.width);
            // 손바닥 가운데보다 조금 아래(손목 쪽)에 붕어빵 중심이 오게
            const by = c.y + hs * 0.15;
            drawSprite(ctx, bread, c.x, by, bw, { anchorY: 0.5, rot: Math.sin(now / 700) * 0.04 });
            // 열기: 세 줄기가 시차를 두고 일렁이며 올라감
            const topY = by - bh * 0.5;
            for (let k = 0; k < 3; k++) {
              const t = ((now / 1500) + k / 3) % 1;
              const wob = Math.sin(now / 160 + k * 2) * hs * 0.08;
              drawSprite(ctx, im.heat, c.x + wob + (k - 1) * hs * 0.25, topY - t * hs * 1.3, hs * 0.75 * (0.8 + 0.4 * t), {
                alpha: Math.sin(Math.PI * t) * 0.9,
                rot: Math.sin(now / 240 + k) * 0.12,
              });
            }
          }
        }

        // 3. 😮 입 크게 벌리기 → '냠!'
        faces.forEach((lms, fi) => {
          const open = mouthLatch.current(fi, mouthOpenRatio(lms, toCanvas));
          const was = mouthWasOpen.current[fi] ?? false;
          mouthWasOpen.current[fi] = open;
          if (!open) return;
          if (!was || now - (lastYumAt.current[fi] ?? 0) > 1300) {
            lastYumAt.current[fi] = now;
            yums.current.push({ faceIdx: fi, born: now, side: Math.random() < 0.5 ? -1 : 1 });
          }
        });
        yums.current = yums.current.filter((y) => now - y.born < YUM_LIFE && geos[y.faceIdx]);
        for (const y of yums.current) {
          const g = geos[y.faceIdx];
          const m = mouthCenter(faces[y.faceIdx], toCanvas);
          const t = (now - y.born) / YUM_LIFE;
          const scale = t < 0.15 ? (t / 0.15) * 1.3 : t < 0.3 ? 1.3 - ((t - 0.15) / 0.15) * 0.3 : 1;
          const alpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
          const x = m.x + y.side * g.faceW * 0.62;
          const yy = m.y - g.faceH * 0.05 - t * g.faceH * 0.25;
          const fs = Math.max(18, g.faceW * 0.28) * scale;
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.translate(x, yy);
          ctx.rotate(y.side * 0.18);
          ctx.font = `${fs}px 'Jua', 'Black Han Sans', sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = fs * 0.16;
          ctx.strokeStyle = '#7A3B10';
          ctx.strokeText('냠!', 0, 0);
          ctx.fillStyle = '#FFD25A';
          ctx.fillText('냠!', 0, 0);
          ctx.restore();
        }
      }

      // 4. 테이크4: 붕어빵이 떨어지고 머리·손에 닿으면 톡 튕겨 나감
      if (take === 4 && im) {
        if (now - lastSpawnAt.current > 380 && fallers.current.length < 40) {
          lastSpawnAt.current = now;
          fallers.current.push({
            x: W * (0.05 + Math.random() * 0.9),
            y: -60,
            vx: (Math.random() - 0.5) * 1.2,
            vy: 1 + Math.random() * 1.5,
            rot: Math.random() * Math.PI * 2,
            vr: (Math.random() - 0.5) * 0.05,
            size: (52 + Math.random() * 22) * sizeScale,
            img: randInt(BREAD_URLS.length),
            bounced: 0,
          });
        }
        // 부딪히는 원: 머리(얼굴 가운데)와 펼친 손바닥
        const bumpers: { x: number; y: number; r: number }[] = [];
        for (const g of geos) {
          bumpers.push({ x: (g.forehead.x + g.chin.x) / 2, y: (g.forehead.y + g.chin.y) / 2 - g.faceH * 0.1, r: g.faceH * 0.58 });
        }
        for (const h of hands) {
          const c = toCanvas(palmCenter(h));
          bumpers.push({ x: c.x, y: c.y, r: handSizePx(h, toCanvas) * 0.95 });
        }
        fallers.current = fallers.current.filter((f) => {
          f.vy += GRAVITY;
          f.x += f.vx;
          f.y += f.vy;
          f.rot += f.vr;
          const fr = f.size * 0.38;
          for (const b of bumpers) {
            const dx = f.x - b.x, dy = f.y - b.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d >= b.r + fr) continue;
            const nx = dx / d, ny = dy / d;
            f.x = b.x + nx * (b.r + fr);
            f.y = b.y + ny * (b.r + fr);
            const vn = f.vx * nx + f.vy * ny;
            if (vn < 0) {
              f.vx -= 1.75 * vn * nx;
              f.vy -= 1.75 * vn * ny;
              // 톡! 옆으로 튕겨 나가도록 살짝 더 밀어 줌
              f.vx += nx * 2.5 + (nx >= 0 ? 1 : -1) * 1.2;
              f.vy += ny * 2.5 - 2;
              f.vr = (Math.random() - 0.5) * 0.4;
              f.bounced++;
              bounceCount.current++;
            }
          }
          if (f.y > H + 80 || f.x < -100 || f.x > W + 100) return false;
          const img = im.breads[f.img];
          drawSprite(ctx, img, f.x, f.y, widthForMaxSide(img, f.size), { rot: f.rot });
          return true;
        });
      } else if (fallers.current.length) {
        fallers.current = [];
      }

      // 5. 눈 내리기
      snow.current.render(ctx, snowRef.current, W, H, now);

      // 6. 테이크별 프레임 (맨 위 레이어)
      if (im) {
        const [cart, pile] = im.frames;
        if (take === 1) drawAnchored(ctx, cart, W, H, 'bottom-left', 0.38, 0.62);
        else if (take === 3) drawAnchored(ctx, pile, W, H, 'bottom-right', 0.34, 0.42);
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      setHudText(takeOf(shotsRef.current) === 4 ? `🐟 붕어빵 톡톡: ${bounceCount.current}` : '');
    }, 150);
    return () => clearInterval(iv);
  }, []);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    snow.current.reset();
    hold.current.reset();
    fallers.current = [];
    yums.current = [];
    bounceCount.current = 0;
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
