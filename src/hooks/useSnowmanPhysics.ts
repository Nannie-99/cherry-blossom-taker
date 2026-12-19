/**
 * useSnowmanPhysics – "⛄ 눈사람 네컷" (W02)
 *
 *  - 프레임: 테이크1 눈사람프레임3(하단 가운데) / 테이크2 눈사람프레임1(왼쪽 아래)
 *            테이크3 펭귄(오른쪽 아래) / 테이크4 눈마을(하단)
 *  - 🙌 양손 펼침 → 눈사람으로 변신: 얼굴에 눈사람얼굴2~5(테이크마다 무작위) + 얼굴 둘레 하얀 눈빛(코드)
 *  - ✌️ V → 코 위치에 눈사람코만
 *  얼굴 에셋은 한 번에 하나만: 두 제스처가 겹치면 "가장 마지막에 시작한 제스처"가 이긴다.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawSprite, faceGeo,
  isPeace, isOpenHand, takeOf,
} from './autumnShared';
import type { FaceGeo } from './autumnShared';
import {
  createSnow, createHold, pickNoRepeat, rightOf, eyesMid, mouthCenter, drawTwinkle,
} from './winterShared';
import type { SnowLevel } from './winterShared';

import face2 from '../assets/W02/눈사람얼굴2.png';
import face3 from '../assets/W02/눈사람얼굴3.png';
import face4 from '../assets/W02/눈사람얼굴4.png';
import face5 from '../assets/W02/눈사람얼굴5.png';
import noseUrl from '../assets/W02/눈사람코.png';
import villageFrameUrl from '../assets/W02/눈마을프레임.png';
import snowmanFrame1 from '../assets/W02/눈사람프레임1.png';
import snowmanFrame3 from '../assets/W02/눈사람프레임3.png';
import penguinFrameUrl from '../assets/W02/펭귄프레임1.png';

// 변신용 눈사람얼굴2~5
const FACE_URLS = [face2, face3, face4, face5];
const FRAME_URLS = [snowmanFrame3, snowmanFrame1, penguinFrameUrl, villageFrameUrl];

interface Imgs {
  faces: HTMLCanvasElement[];
  nose: HTMLCanvasElement;
  frames: HTMLCanvasElement[];
}

type Active = 'none' | 'transform' | 'peace';

/** 얼굴 가운데(두 눈 가운데와 입 가운데의 중간) */
function featureCenter(lms: { x: number; y: number }[], toCanvas: (p: { x: number; y: number }) => { x: number; y: number }) {
  const e = eyesMid(lms, toCanvas);
  const m = mouthCenter(lms, toCanvas);
  return { x: (e.x + m.x) / 2, y: (e.y + m.y) / 2 };
}

/** 하얀 눈빛: 얼굴을 하얗게 덮는 은은한 눈 얼굴 + 바깥으로 퍼지는 빛 + 반짝이 */
function drawSnowGlow(ctx: CanvasRenderingContext2D, c: { x: number; y: number }, g: FaceGeo, now: number) {
  const pulse = 0.85 + 0.15 * Math.sin(now / 420);
  const R = g.faceW * 1.15 * pulse;
  ctx.save();
  const outer = ctx.createRadialGradient(c.x, c.y, g.faceW * 0.35, c.x, c.y, R);
  outer.addColorStop(0, 'rgba(255,255,255,0.55)');
  outer.addColorStop(0.6, 'rgba(235,245,255,0.35)');
  outer.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = outer;
  ctx.beginPath();
  ctx.arc(c.x, c.y, R, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(c.x, c.y);
  ctx.rotate(g.roll);
  ctx.scale(1, g.faceH / g.faceW);
  const inner = ctx.createRadialGradient(0, 0, 0, 0, 0, g.faceW * 0.58);
  inner.addColorStop(0, 'rgba(255,255,255,0.7)');
  inner.addColorStop(0.75, 'rgba(250,252,255,0.6)');
  inner.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.arc(0, 0, g.faceW * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + now / 2600;
    const tw = 0.5 + 0.5 * Math.sin(now / 260 + k * 1.9);
    drawTwinkle(ctx, c.x + Math.cos(a) * g.faceW * 0.85, c.y + Math.sin(a) * g.faceH * 0.75, g.faceW * 0.06 * (0.5 + tw), tw);
  }
}

export default function useSnowmanPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0,
  snowLevel: SnowLevel = 'heavy',
) {
  const [hudText] = useState('');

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
  const hold = useRef(createHold(200));

  const facePicks = useRef<number[]>([0, 0, 0, 0]);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    facePicks.current = pickNoRepeat(FACE_URLS.length);

    Promise.all([
      loadTrimmedList(FACE_URLS),
      loadTrimmedList([noseUrl]),
      loadTrimmedList(FRAME_URLS),
    ]).then(([faces, [nose], frames]) => {
      imgs.current = { faces, nose, frames };
    });

    const frameScale = frameType === 'B' ? 1.15 : 1;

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

      const { toCanvas, ar } = drawMirroredVideo(ctx, vid, W, H);
      ctx.fillStyle = 'rgba(200, 225, 255, 0.1)';
      ctx.fillRect(0, 0, W, H);

      const im = imgs.current;
      if (im) {
        const ai = aiRef.current;
        const hands = ai.hands?.landmarks ?? [];
        const faces = ai.face?.faceLandmarks ?? [];
        const hd = hold.current;

        // 1. 제스처: 켜져 있는 것 중 가장 마지막에 시작한 하나만
        const both = hands.length >= 2 && isOpenHand(hands[0], ar) && isOpenHand(hands[1], ar);
        const on: Record<Exclude<Active, 'none'>, boolean> = {
          transform: hd.update('transform', both, now),
          peace: hd.update('peace', hands.some((h) => isPeace(h, ar)), now),
        };
        let active: Active = 'none';
        let latest = -1;
        for (const k of ['transform', 'peace'] as const) {
          if (on[k] && hd.startedAt(k) > latest) { latest = hd.startedAt(k); active = k; }
        }

        // 2. 얼굴 에셋 (하나만)
        for (const lms of faces) {
          const g = faceGeo(lms, toCanvas);
          if (active === 'transform') {
            const c = featureCenter(lms, toCanvas);
            drawSnowGlow(ctx, c, g, now);
            drawSprite(ctx, im.faces[facePicks.current[takeIdx]], c.x, c.y, g.faceW * 1.0, { rot: g.roll });
          } else if (active === 'peace') {
            // 당근 뿌리(그림 오른쪽 끝)를 코끝에 대고, 뾰족한 끝이 옆으로 나오게
            const w = g.faceW * 0.5;
            const r = rightOf(g);
            drawSprite(ctx, im.nose, g.nose.x - r.x * w * 0.38, g.nose.y - r.y * w * 0.38, w, { rot: g.roll });
          }
        }
      }

      // 3. 눈 내리기
      snow.current.render(ctx, snowRef.current, W, H, now);

      // 4. 테이크별 프레임 (맨 위 레이어)
      if (im) {
        const [sm3, sm1, penguin, village] = im.frames;
        if (take === 1) drawAnchored(ctx, sm3, W, H, 'bottom', 0.5 * frameScale, 0.42);
        else if (take === 2) drawAnchored(ctx, sm1, W, H, 'bottom-left', 0.32 * frameScale, 0.55);
        else if (take === 3) drawAnchored(ctx, penguin, W, H, 'bottom-right', 0.3 * frameScale, 0.5);
        else if (take === 4) drawAnchored(ctx, village, W, H, 'bottom', 1, 0.42);
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    snow.current.reset();
    hold.current.reset();
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
