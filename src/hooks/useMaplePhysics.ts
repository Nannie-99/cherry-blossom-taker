/**
 * useMaplePhysics – "🍁 단풍 네컷" (F01)
 *
 *  - 배경: 단풍1~7이 벚꽃 네컷과 같은 물리(중력 0.7, 600ms 간격, 화면 한도 초과 시 오래된 잎부터 사라짐)로 낙하.
 *          크기만 벚꽃잎보다 조금 크게.
 *  - 🖐️ 손바닥 펼치기 → 손 위에 단풍잎이 쌓임(벚꽃과 같은 보이지 않는 손 판 + 쌓인 개수 세기)
 *  - ✌️ V → 머리 위 단풍화환
 *  - 🫶 손하트 → 양 볼에 작은 단풍잎(단풍2 또는 단풍6)
 *  - 프레임: 테이크1 단풍나무 / 테이크3 단풍가랜드 / 테이크4 호박 (테이크2 없음)
 *  제스처 우선순위: 손하트 → V → 손바닥 (한 번에 하나만)
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults } from './useMediaPipe';
import {
  loadTrimmedList, drawMirroredVideo, drawAnchored, drawSprite, faceGeo, moveAlong,
  isHeart, isPeace, isOpenHand, widthForMaxSide, randInt, takeOf,
} from './autumnShared';

import leaf1 from '../assets/F01/단풍1.png';
import leaf2 from '../assets/F01/단풍2.png';
import leaf3 from '../assets/F01/단풍3.png';
import leaf4 from '../assets/F01/단풍4.png';
import leaf5 from '../assets/F01/단풍5.png';
import leaf6 from '../assets/F01/단풍6.png';
import leaf7 from '../assets/F01/단풍7.png';
import wreathUrl from '../assets/F01/단풍화환.png';
import treeFrameUrl from '../assets/F01/단풍나무프레임.png';
import garlandFrameUrl from '../assets/F01/단풍가랜드프레임.png';
import pumpkinFrameUrl from '../assets/F01/호박프레임.png';

const LEAF_URLS = [leaf1, leaf2, leaf3, leaf4, leaf5, leaf6, leaf7];
const OTHER_URLS = [wreathUrl, treeFrameUrl, garlandFrameUrl, pumpkinFrameUrl];
// 볼 장식에 쓸 단풍(단풍2, 단풍6)의 LEAF_URLS 인덱스
const CHEEK_LEAF_IDX = [1, 5];

interface LeafBody extends Matter.Body {
  _img?: HTMLCanvasElement;
  _size?: number;
  _opacity?: number;
}

type Active = 'none' | 'heart' | 'peace' | 'palm';

export default function useMaplePhysics(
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
  const handBodies = useRef<Matter.Body[]>([]);
  const lastHandPos = useRef<{ x: number; y: number }[]>([{ x: -500, y: -500 }, { x: -500, y: -500 }]);
  const lastFacePos = useRef<{ x: number; y: number }>({ x: -500, y: -500 });
  const leafBodies = useRef<LeafBody[]>([]);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);
  const isRunning = useRef(false);

  const leafImgs = useRef<HTMLCanvasElement[]>([]);
  const otherImgs = useRef<HTMLCanvasElement[]>([]);
  const imgsLoaded = useRef(false);

  const prevActive = useRef<Active>('none');
  const cheekLeafIdx = useRef(CHEEK_LEAF_IDX[0]);

  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    Promise.all([loadTrimmedList(LEAF_URLS), loadTrimmedList(OTHER_URLS)]).then(([leaves, others]) => {
      leafImgs.current = leaves;
      otherImgs.current = others;
      imgsLoaded.current = true;
    });

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body } = Matter;

    const engine = Engine.create({ gravity: { x: 0, y: 0.7 } });
    engineRef.current = engine;

    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { isStatic: true });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    const face = Bodies.circle(-500, -500, 90, { isStatic: true });
    const hand1 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2 });
    const hand2 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2 });
    faceBodyRef.current = face;
    handBodies.current = [hand1, hand2];
    Composite.add(engine.world, [floor, wallL, wallR, face, hand1, hand2]);

    // ── 낙하 (벚꽃과 같은 간격·한도, 크기만 1.2배) ──
    spawnTimerRef.current = window.setInterval(() => {
      if (!imgsLoaded.current || !engineRef.current || !stageCanvasRef.current) return;
      const w = stageCanvasRef.current.width;
      const img = leafImgs.current[randInt(leafImgs.current.length)];
      const scale = frameType === 'B' ? 0.8 : 1.0;
      const size = (60 + Math.random() * 10) * scale;

      const r = Math.random();
      const speedMult = r < 0.33 ? 0.7 : r < 0.66 ? 1.0 : 1.4;

      const body = Bodies.circle(Math.random() * w, -60, size / 2, {
        frictionAir: 0.08 * speedMult,
        restitution: 0.15,
        friction: 0.5,
        mass: 0.3,
      }) as LeafBody;
      body._img = img;
      body._size = size;
      body._opacity = 1;
      Body.setVelocity(body, { x: (Math.random() - 0.5) * 1.5, y: 0.5 });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05);
      leafBodies.current.push(body);
      Composite.add(engine.world, body);

      const LIMIT = frameType === 'B' ? 38 : 50;
      if (leafBodies.current.length > LIMIT) {
        const excess = leafBodies.current.length - LIMIT;
        for (let i = 0; i < excess; i++) {
          const target = leafBodies.current[i];
          target._opacity = Math.max(0, (target._opacity ?? 1) - 0.18);
          if (target._opacity <= 0) {
            Composite.remove(engine.world, target);
            leafBodies.current.splice(i, 1);
          }
        }
      }
    }, 600);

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

      // 1. 영상
      const view = drawMirroredVideo(ctx, vid, W, H);
      const { toCanvas, ar } = view;

      // 2. 제스처 판정 (손하트 → V → 손바닥)
      const ai = aiRef.current;
      const hands = ai.hands?.landmarks ?? [];
      const faces = ai.face?.faceLandmarks ?? [];
      let active: Active = 'none';
      if (isHeart(hands, ar)) active = 'heart';
      else if (hands.some((h) => isPeace(h, ar))) active = 'peace';
      else if (hands.some((h) => isOpenHand(h, ar))) active = 'palm';

      if (active === 'heart' && prevActive.current !== 'heart') {
        cheekLeafIdx.current = CHEEK_LEAF_IDX[randInt(CHEEK_LEAF_IDX.length)];
      }
      prevActive.current = active;

      // 3. 얼굴 / 손 충돌체 동기화
      if (faces[0]) {
        const nose = toCanvas(faces[0][1]);
        const lp = lastFacePos.current;
        Body.setPosition(faceBodyRef.current!, nose);
        Body.setVelocity(faceBodyRef.current!, lp.x === -500 ? { x: 0, y: 0 } : { x: nose.x - lp.x, y: nose.y - lp.y });
        lastFacePos.current = nose;
      } else {
        Body.setPosition(faceBodyRef.current!, { x: -500, y: -500 });
        Body.setVelocity(faceBodyRef.current!, { x: 0, y: 0 });
        lastFacePos.current = { x: -500, y: -500 };
      }

      handBodies.current.forEach((hb, i) => {
        const h = hands[i];
        if (h && active === 'palm' && isOpenHand(h, ar)) {
          const p = toCanvas(h[9]);
          const lp = lastHandPos.current[i];
          Body.setPosition(hb, p);
          Body.setVelocity(hb, lp.x === -500 ? { x: 0, y: 0 } : { x: p.x - lp.x, y: p.y - lp.y });
          lastHandPos.current[i] = p;
        } else {
          Body.setPosition(hb, { x: -500, y: -500 });
          Body.setVelocity(hb, { x: 0, y: 0 });
          lastHandPos.current[i] = { x: -500, y: -500 };
        }
      });

      // 4. 물리 진행 + 단풍잎
      Matter.Engine.update(engineRef.current, 1000 / 60);
      for (const b of leafBodies.current) {
        if (!b._img) continue;
        if (b._opacity !== undefined && b._opacity < 1) b._opacity = Math.max(0, b._opacity - 0.009);
        drawSprite(ctx, b._img, b.position.x, b.position.y, widthForMaxSide(b._img, b._size ?? 60), {
          rot: b.angle,
          alpha: b._opacity ?? 1,
        });
      }

      // 5. 제스처 효과
      if (imgsLoaded.current) {
        const [wreath] = otherImgs.current;
        if (active === 'peace') {
          const bob = Math.sin(now / 500) * 4;
          for (const lms of faces) {
            const g = faceGeo(lms, toCanvas);
            const p = moveAlong(g.forehead, g.up, g.faceW * 0.12 + bob);
            drawSprite(ctx, wreath, p.x, p.y, g.faceW * 1.5, { rot: g.roll });
          }
        } else if (active === 'heart') {
          const leaf = leafImgs.current[cheekLeafIdx.current];
          for (const lms of faces) {
            const g = faceGeo(lms, toCanvas);
            const size = g.faceW * 0.2 * (1 + Math.sin(now / 260) * 0.06);
            drawSprite(ctx, leaf, g.cheekL.x, g.cheekL.y, widthForMaxSide(leaf, size), { rot: g.roll - 0.3 });
            drawSprite(ctx, leaf, g.cheekR.x, g.cheekR.y, widthForMaxSide(leaf, size), { rot: g.roll + 0.3, flipX: true });
          }
        }

        // 6. 테이크별 프레임 (맨 위 레이어)
        const [, tree, garland, pumpkin] = otherImgs.current;
        const take = takeOf(shotsRef.current);
        if (take === 1) drawAnchored(ctx, tree, W, H, 'top-left', 0.62, 0.62);
        else if (take === 3) drawAnchored(ctx, garland, W, H, 'top', 1, 0.3);
        else if (take === 4) drawAnchored(ctx, pumpkin, W, H, 'bottom-right', 0.32, 0.55);
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };
    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, frameType]);

  // ── 손 위에 쌓인 단풍잎 개수 (벚꽃과 같은 계산) ──
  useEffect(() => {
    const iv = setInterval(() => {
      if (!isRunning.current) return;
      const onHand = new Set<number>();
      const arr = leafBodies.current;
      arr.forEach((p) => {
        const speedOk = p.speed < 2.5;
        handBodies.current.forEach((hb) => {
          if (hb.position.x === -500) return;
          if (speedOk && Math.abs(p.position.y - (hb.position.y - 20)) < 60 && Math.abs(p.position.x - hb.position.x) < 120) {
            onHand.add(p.id);
          }
        });
      });
      for (let pass = 0; pass < 3; pass++) {
        let added = false;
        arr.forEach((p) => {
          if (onHand.has(p.id)) return;
          for (const other of arr) {
            if (!onHand.has(other.id) || other.id === p.id) continue;
            const hDist = Math.abs(p.position.x - other.position.x);
            const vDist = other.position.y - p.position.y;
            if (hDist < 55 && vDist > 2 && vDist < 66 && p.speed < 2.5) {
              onHand.add(p.id);
              added = true;
              break;
            }
          }
        });
        if (!added) break;
      }
      setHudText(`🍁 손 위 단풍: ${onHand.size}`);
    }, 100);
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
    leafBodies.current = [];
    prevActive.current = 'none';
  }, []);

  return { initPhysics, destroyPhysics, hudText };
}
