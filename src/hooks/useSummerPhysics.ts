/**
 * useSummerPhysics – Summer theme physics & rendering hook.
 *
 * Same architecture as useMatterPhysics but with summer-themed objects,
 * different gravity settings, and summer gesture overlays per theme.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import Matter from 'matter-js';
import type { AIResults } from './useMediaPipe';
import type { SummerTheme } from '../components/SummerThemeSelect';

// ─── Starlight (별빛) assets ─────────────────────────────────────────────────
// 배경 별빛: S03/1~7.png, 왕관: S03/19.png, 후광: S03/20.png
import starBg1 from '../assets/S03/1.png';
import starBg2 from '../assets/S03/2.png';
import starBg3 from '../assets/S03/3.png';
import starBg4 from '../assets/S03/4.png';
import starBg5 from '../assets/S03/5.png';
import starBg6 from '../assets/S03/6.png';
import starBg7 from '../assets/S03/7.png';
import haloImgUrl from '../assets/S03/20.png';
// V 제스처 시 머리 위에 랜덤으로 띄울 장식 이미지들: S03/21~27.png
import crown21 from '../assets/S03/21.png';
import crown22 from '../assets/S03/22.png';
import crown23 from '../assets/S03/23.png';
import crown24 from '../assets/S03/24.png';
import crown25 from '../assets/S03/25.png';
import crown26 from '../assets/S03/26.png';
import crown27 from '../assets/S03/27.png';
// 손끝 별빛 가루 사이에 아주 작게 섞어 넣을 이미지들: S03/9~18.png
import dust9 from '../assets/S03/9.png';
import dust10 from '../assets/S03/10.png';
import dust11 from '../assets/S03/11.png';
import dust12 from '../assets/S03/12.png';
import dust13 from '../assets/S03/13.png';
import dust14 from '../assets/S03/14.png';
import dust15 from '../assets/S03/15.png';
import dust16 from '../assets/S03/16.png';
import dust17 from '../assets/S03/17.png';
import dust18 from '../assets/S03/18.png';

const STAR_BG_URLS = [starBg1, starBg2, starBg3, starBg4, starBg5, starBg6, starBg7];
const CROWN_URLS = [crown21, crown22, crown23, crown24, crown25, crown26, crown27];
const DUST_IMG_URLS = [dust9, dust10, dust11, dust12, dust13, dust14, dust15, dust16, dust17, dust18];

// 별빛 가루 색상 팔레트 (촬영 페이지 진입 시 하나가 랜덤으로 선택됨)
// dot: 둥근 가루 색, star: ✦ 별 색, glow: 발광(그림자) 색, filter: 이미지 가루(S03/9~18) 색 보정
interface DustPalette { dot: string; star: string; glow: string; filter: string; }
const DUST_PALETTES: DustPalette[] = [
  { dot: 'rgba(196,150,255,1)', star: 'rgba(215,180,255,1)', glow: 'rgba(180,120,255,0.95)', filter: 'none' },                      // 보라
  { dot: 'rgba(255,232,120,1)', star: 'rgba(255,245,175,1)', glow: 'rgba(255,205,70,0.95)',  filter: 'hue-rotate(150deg) saturate(1.3)' }, // 노랑
  { dot: 'rgba(255,158,208,1)', star: 'rgba(255,192,226,1)', glow: 'rgba(255,120,190,0.95)', filter: 'hue-rotate(60deg)' },          // 분홍
  { dot: 'rgba(150,196,255,1)', star: 'rgba(188,218,255,1)', glow: 'rgba(90,150,255,0.95)',  filter: 'hue-rotate(-40deg)' },         // 파랑
  { dot: 'rgba(242,242,255,1)', star: 'rgba(255,255,255,1)', glow: 'rgba(220,220,255,0.95)', filter: 'saturate(0) brightness(1.6)' },// 흰색
  { dot: 'rgba(160,240,180,1)', star: 'rgba(198,255,208,1)', glow: 'rgba(90,220,130,0.95)',  filter: 'hue-rotate(-130deg)' },        // 초록
  { dot: 'rgba(255,190,118,1)', star: 'rgba(255,212,150,1)', glow: 'rgba(255,150,60,0.95)',  filter: 'hue-rotate(115deg) saturate(1.3)' }, // 주황
];

async function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

// 배경에서 반짝이는 별빛 하나의 상태
interface BgStar {
  imgIdx: number;   // 어떤 별빛 이미지를 쓸지
  x: number;        // 0~1 정규화 좌표
  y: number;
  scale: number;    // 1~5배
  bornAt: number;   // 생성 시각(ms)
  delay: number;    // 페이드 시작까지 대기(ms)
  period: number;   // 페이드 인→아웃 한 주기(ms)
}

// 손끝을 따라 그려지는 보라색 별빛 가루 한 알
interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  star: boolean;     // true면 반짝이는 별 모양, false면 둥근 가루
  imgIdx: number;    // 0 이상이면 S03/9~18 이미지로 렌더링, -1이면 일반 가루
  rot: number;       // 이미지 가루 회전 각도
}

// ─── Emoji-based rendering (no external assets needed) ──────────────────────

interface ParticleBody extends Matter.Body {
  _emoji?: string;
  _size?: number;
  _opacity?: number;
  _age?: number;
  _glow?: boolean;
}

// ── 별빛 테마 전용 손 모양 판정 (손 위치와 무관하게 모양만 봄) ─────────────────
type HandLandmarks = { x: number; y: number; z?: number }[];

// 손바닥 펼침(다섯 손가락 폄)
function handIsOpenPalm(lm: HandLandmarks): boolean {
  const up = (tip: number, pip: number) => lm[tip].y < lm[pip].y;
  const fingersUp = up(8, 6) && up(12, 10) && up(16, 14) && up(20, 18);
  const palmUp = lm[0].y > lm[9].y && lm[0].y > lm[5].y;
  return fingersUp && palmUp;
}

// V(검지+중지만 폄)
function handIsPeace(lm: HandLandmarks): boolean {
  const up = (tip: number, pip: number) => lm[tip].y < lm[pip].y;
  const indexUp = up(8, 6) && lm[8].y < lm[5].y;
  const middleUp = up(12, 10) && lm[12].y < lm[9].y;
  const ringDown = lm[16].y > lm[14].y;
  const pinkyDown = lm[20].y > lm[18].y;
  return indexUp && middleUp && ringDown && pinkyDown;
}

// 두 손으로 만든 손하트 (위치 무관: 검지끝/엄지끝이 서로 닿고 나머지는 접힘)
function handsAreHeart(landmarks: HandLandmarks[] | undefined): boolean {
  if (!landmarks || landmarks.length < 2) return false;
  const a = landmarks[0];
  const b = landmarks[1];
  const idxDist = Math.hypot(a[8].x - b[8].x, a[8].y - b[8].y);
  const thumbDist = Math.hypot(a[4].x - b[4].x, a[4].y - b[4].y);
  const aCurled = a[12].y > a[9].y && a[16].y > a[13].y;
  const bCurled = b[12].y > b[9].y && b[16].y > b[13].y;
  return idxDist < 0.15 && thumbDist < 0.15 && aCurled && bCurled;
}

// 배경 별빛을 새 위치/크기/이미지로 재배치
function respawnBgStar(st: BgStar, imgCount: number) {
  st.imgIdx = Math.floor(Math.random() * imgCount);
  st.x = 0.05 + Math.random() * 0.9;
  st.y = 0.05 + Math.random() * 0.9;
  st.scale = 1 + Math.random() * 4;           // 1~5배
  st.bornAt = Date.now();
  st.delay = Math.random() * 1500;            // 서로 다른 타이밍
  st.period = 2000 + Math.random() * 2000;    // 2~4초 주기
}

// Theme-specific config
const THEME_CONFIG = {
  ocean: {
    gravity: { x: 0.15, y: -0.25 },
    emojis: ['🐠', '🐟', '🐡', '🫧', '🫧', '🫧', '🐚', '🪸'],
    spawnInterval: 800,
    limit: 35,
    frictionAir: 0.08,
    restitution: 0.1,
  },
  watermelon: {
    gravity: { x: 0, y: 0.8 },
    emojis: ['🍉', '🍉', '🌱', '🌱', '🌱', '💦', '💦'],
    spawnInterval: 600,
    limit: 40,
    frictionAir: 0.04,
    restitution: 0.7,
  },
  firefly: {
    gravity: { x: 0, y: 0.05 },
    emojis: ['✨', '💫', '⭐', '🌟', '✨', '💫'],
    spawnInterval: 500,
    limit: 50,
    frictionAir: 0.15,
    restitution: 0.0,
  },
  waterballoon: {
    gravity: { x: 0, y: 0.6 },
    emojis: ['🎈', '🎈', '🎈', '💧', '💧', '🔵', '🟣', '🟡', '🔴'],
    spawnInterval: 700,
    limit: 30,
    frictionAir: 0.03,
    restitution: 0.5,
  },
};

export default function useSummerPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  theme: SummerTheme = 'ocean'
) {
  const [particleCount, setParticleCount] = useState(0);

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);

  const engineRef = useRef<Matter.Engine | null>(null);
  const faceBodyRef = useRef<Matter.Body | null>(null);
  const handBodies = useRef<Matter.Body[]>([]);
  const lastHandPos = useRef<{ x: number; y: number }[]>([{ x: -500, y: -500 }, { x: -500, y: -500 }]);
  const lastFacePos = useRef<{ x: number; y: number }>({ x: -500, y: -500 });
  const particleBodies = useRef<ParticleBody[]>([]);
  const rafRef = useRef<number>(0);
  const spawnTimerRef = useRef<number>(0);
  const isRunning = useRef(false);
  // Track burst particles separately
  const burstParticles = useRef<{ x: number; y: number; vx: number; vy: number; emoji: string; life: number; }[]>([]);

  // ── Starlight(별빛) 전용 상태 ──────────────────────────────────────────────
  const starBgImgs = useRef<HTMLImageElement[]>([]);
  const crownImgs = useRef<HTMLImageElement[]>([]);
  const haloImg = useRef<HTMLImageElement | null>(null);
  const dustImgs = useRef<HTMLImageElement[]>([]);
  const bgStars = useRef<BgStar[]>([]);
  const dustParticles = useRef<DustParticle[]>([]);
  // 이번 촬영 세션의 별빛 가루 색상 (진입 시 랜덤 지정)
  const dustPalette = useRef<DustPalette>(DUST_PALETTES[0]);
  // V 제스처 시 띄울 머리 장식 인덱스 & 직전 프레임 V 여부(제스처 새로 시작될 때마다 랜덤 교체)
  const headpieceIdx = useRef(0);
  const prevPeace = useRef(false);

  const config = THEME_CONFIG[theme];

  // 별빛 테마일 때만 이미지 로딩
  useEffect(() => {
    if (theme !== 'firefly') return;
    let active = true;
    Promise.all([
      ...STAR_BG_URLS.map(loadImg),
      ...CROWN_URLS.map(loadImg),
      loadImg(haloImgUrl),
      ...DUST_IMG_URLS.map(loadImg),
    ]).then((imgs) => {
      if (!active) return;
      let o = 0;
      starBgImgs.current = imgs.slice(o, o += STAR_BG_URLS.length);
      crownImgs.current = imgs.slice(o, o += CROWN_URLS.length);
      haloImg.current = imgs[o++];
      dustImgs.current = imgs.slice(o, o += DUST_IMG_URLS.length);
    });
    return () => { active = false; };
  }, [theme]);

  const getCropParams = useCallback((vW: number, vH: number, cW: number, cH: number) => {
    const aspectVid = vW / vH;
    const aspectCv = cW / cH;
    let sx = 0, sy = 0, sw = vW, sh = vH;
    if (aspectVid > aspectCv) { sw = vH * aspectCv; sx = (vW - sw) / 2; }
    else { sh = vW / aspectCv; sy = (vH - sh) / 2; }
    return { sx, sy, sw, sh };
  }, []);

  // ── Starlight(별빛) 제스처 오버레이 ───────────────────────────────────────
  // 손 위치와 무관하게 '손 모양'만으로 판정한다.
  const drawStarlightOverlay = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number, ai: AIResults, vid: HTMLVideoElement) => {
    const { face } = ai;
    const vW = vid.videoWidth || 1280;
    const vH = vid.videoHeight || 720;
    const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);
    const lm = face?.faceLandmarks?.[0];

    // 얼굴 랜드마크(정규화) → 미러링된 캔버스 좌표
    const toCanvas = (p: { x: number; y: number }) => ({
      x: (1 - (p.x * vW - sx) / sw) * W,
      y: ((p.y * vH - sy) / sh) * H,
    });

    const handList = ai.hands?.landmarks ?? [];
    const openPalmCount = handList.filter(handIsOpenPalm).length;
    const peaceDetected = handList.some(handIsPeace);
    const heartDetected = handsAreHeart(handList);

    // V 제스처가 새로 시작될 때마다 머리 장식을 랜덤으로 새로 선택
    if (peaceDetected && !prevPeace.current && crownImgs.current.length > 0) {
      headpieceIdx.current = Math.floor(Math.random() * crownImgs.current.length);
    }
    prevPeace.current = peaceDetected;

    // 🫶 손하트 → (위치 무관) 눈 아래 볼쪽에 별이 콕콕
    if (heartDetected && lm) {
      const cheeks = [lm[50], lm[280]]; // 좌/우 볼
      const t = Date.now() / 300;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      cheeks.forEach((c, ci) => {
        if (!c) return;
        const p = toCanvas(c);
        for (let k = 0; k < 3; k++) {
          const tw = 0.55 + 0.45 * Math.sin(t + k * 1.7 + ci * 2);
          const size = (13 + k * 4) * (0.7 + 0.3 * tw);
          const ox = (k - 1) * 15;
          const oy = k % 2 === 0 ? -6 : 8;
          ctx.globalAlpha = 0.45 + 0.55 * Math.max(0, tw);
          ctx.font = `${size}px serif`;
          ctx.fillText('⭐', p.x + ox, p.y + oy);
        }
      });
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    // ✌️ V 제스처 → 머리 위에 랜덤 장식(S03/21~27)
    else if (peaceDetected && lm && crownImgs.current.length > 0) {
      const forehead = toCanvas(lm[10]);
      const left = toCanvas(lm[234]);
      const right = toCanvas(lm[454]);
      const faceW = Math.hypot(right.x - left.x, right.y - left.y) || 160;
      const img = crownImgs.current[headpieceIdx.current] ?? crownImgs.current[0];
      const cw = faceW * 1.7 * 0.8;
      const ch = cw * ((img.height || 1) / (img.width || 1));
      const bob = Math.sin(Date.now() / 500) * 3;
      ctx.save();
      ctx.drawImage(img, forehead.x - cw / 2, forehead.y - ch * 0.82 + bob - 8, cw, ch); // 현재보다 8px 위로
      ctx.restore();
    }
    // 👐 양손 펼침 → (위치 무관) 네컷 최상단 중앙에 후광 이미지(S03/20.png), 윗부분 고정
    else if (openPalmCount >= 2 && haloImg.current) {
      const img = haloImg.current;
      const hw = W * 0.95;
      const hh = hw * ((img.height || 1) / (img.width || 1));
      const glow = 0.85 + 0.15 * Math.sin(Date.now() / 400);
      ctx.save();
      ctx.globalAlpha = glow;
      ctx.drawImage(img, (W - hw) / 2, 0, hw, hh); // 이미지의 가장 윗부분을 y=0에 고정
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }, [getCropParams]);

  // ── Gesture overlay ─────────────────────────────────────────────────────
  const drawGestureOverlay = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number, ai: AIResults, vid: HTMLVideoElement) => {
    // 별빛 테마는 전용 오버레이 사용
    if (theme === 'firefly') {
      drawStarlightOverlay(ctx, W, H, ai, vid);
      return;
    }
    const { gesture, face } = ai;
    const vW = vid.videoWidth || 1280;
    const vH = vid.videoHeight || 720;
    const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);

    if (gesture === 'peace' && face?.faceLandmarks?.[0]) {
      const forehead = face.faceLandmarks[0][10];
      const nx = (forehead.x * vW - sx) / sw;
      const ny = (forehead.y * vH - sy) / sh;
      const px = (1 - nx) * W;
      const py = ny * H;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bob = Math.sin(Date.now() / 500) * 8;

      if (theme === 'ocean') {
        const crown = ['🪸', '🐚', '🪸', '🐚', '🪸'];
        const radius = 90;
        crown.forEach((e, i) => {
          const angle = -Math.PI / 4 + (i * (Math.PI / 2) / (crown.length - 1));
          ctx.font = '36px serif';
          ctx.fillText(e, px + Math.sin(angle) * radius, py - 50 + -Math.cos(angle) * radius * 0.3 + bob);
        });
      } else if (theme === 'watermelon') {
        ctx.font = '60px serif';
        ctx.fillText('🍉', px, py - 80 + bob);
      } else if (theme === 'waterballoon') {
        ctx.font = '50px serif';
        ctx.fillText('🌈', px, py - 90 + bob);
        ctx.font = '35px serif';
        ctx.fillText('☂️', px, py - 50 + bob);
      }
      ctx.restore();
    } else if (gesture === 'heart' && face?.faceLandmarks?.[0]) {
      const forehead = face.faceLandmarks[0][10];
      const nx = (forehead.x * vW - sx) / sw;
      const ny = (forehead.y * vH - sy) / sh;
      const px = (1 - nx) * W;
      const py = ny * H;
      const t = Date.now() / 400;

      ctx.save();
      if (theme === 'ocean') {
        for (let k = 0; k < 4; k++) {
          const angle = t + (k * Math.PI / 2);
          ctx.font = '30px serif';
          ctx.globalAlpha = 1;
          ctx.fillText('🐚', px + Math.cos(angle) * 50, py - 70 + Math.sin(angle) * 30);
        }
        ctx.font = '40px serif';
        ctx.globalAlpha = 1;
        ctx.fillText('🫧', px, py - 100);
      } else if (theme === 'watermelon') {
        for (let k = 0; k < 5; k++) {
          const angle = t + (k * 2 * Math.PI / 5);
          ctx.font = `${22 + k * 3}px serif`;
          ctx.globalAlpha = 1;
          ctx.fillText('💖', px + Math.cos(angle) * 55, py - 60 + Math.sin(angle) * 30);
        }
      } else if (theme === 'waterballoon') {
        for (let k = 0; k < 4; k++) {
          const angle = t + (k * Math.PI / 2);
          ctx.font = '35px serif';
          ctx.globalAlpha = 1;
          ctx.fillText('💧', px + Math.cos(angle) * 50, py - 70 + Math.sin(angle) * 25);
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    } else if (gesture === 'flowercup' && face?.faceLandmarks?.[0]) {
      const nose = face.faceLandmarks[0][1];
      const nx = (nose.x * vW - sx) / sw;
      const ny = (nose.y * vH - sy) / sh;
      const bx = (1 - nx) * W;
      const by = ny * H;

      ctx.save();
      ctx.textAlign = 'center';
      const t = Date.now() / 300;

      if (theme === 'ocean') {
        for (let k = 0; k < 5; k++) {
          const angle = t * 0.5 + (k * 2 * Math.PI / 5);
          const r = 80 + Math.sin(t + k) * 15;
          ctx.font = '28px serif';
          ctx.fillText('🐠', bx + Math.cos(angle) * r, by - 60 + Math.sin(angle) * 40);
        }
      } else if (theme === 'watermelon') {
        for (let k = 0; k < 6; k++) {
          const angle = t + (k * Math.PI / 3);
          const r = 60 + Math.sin(t) * 10;
          ctx.font = '22px serif';
          ctx.fillText('💦', bx + Math.cos(angle) * r, by - 50 + Math.sin(angle) * 30);
        }
      } else if (theme === 'waterballoon') {
        for (let k = 0; k < 4; k++) {
          const xOff = (k - 1.5) * 50;
          ctx.font = '30px serif';
          ctx.fillText('💦', bx + xOff, by - 80 + Math.sin(t + k) * 15);
        }
      }
      ctx.restore();
    }
  }, [getCropParams, theme, drawStarlightOverlay]);

  // ── Init ────────────────────────────────────────────────────────────────
  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    const canvas = stageCanvasRef.current;
    const { Engine, Bodies, Composite, Body } = Matter;

    const engine = Engine.create({ gravity: config.gravity });
    engineRef.current = engine;

    const floor = Bodies.rectangle(canvas.width / 2, canvas.height + 25, canvas.width * 2, 50, { isStatic: true });
    const wallL = Bodies.rectangle(-25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    const wallR = Bodies.rectangle(canvas.width + 25, canvas.height / 2, 50, canvas.height * 2, { isStatic: true });
    // For ocean theme (negative gravity), add a ceiling
    const ceiling = Bodies.rectangle(canvas.width / 2, -25, canvas.width * 2, 50, { isStatic: true });

    const face = Bodies.circle(-500, -500, 90, { isStatic: true, isSensor: false });
    const hand1 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2 });
    const hand2 = Bodies.rectangle(-500, -500, 180, 50, { isStatic: true, friction: 0.4, restitution: 0.2 });

    faceBodyRef.current = face;
    handBodies.current = [hand1, hand2];

    Composite.add(engine.world, [floor, wallL, wallR, ceiling, face, hand1, hand2]);

    // 별빛 테마: 배경에서 반짝이는 별빛 4~5개 초기화
    if (theme === 'firefly') {
      const count = 4 + Math.floor(Math.random() * 2); // 4~5개
      bgStars.current = Array.from({ length: count }, () => {
        const st: BgStar = { imgIdx: 0, x: 0, y: 0, scale: 1, bornAt: 0, delay: 0, period: 3000 };
        respawnBgStar(st, STAR_BG_URLS.length);
        // 시작 타이밍을 흩뜨려서 동시에 반짝이지 않도록
        st.bornAt = Date.now() - Math.random() * st.period;
        return st;
      });
      dustParticles.current = [];
      // 이번 촬영 세션의 별빛 가루 색상을 랜덤으로 지정
      dustPalette.current = DUST_PALETTES[Math.floor(Math.random() * DUST_PALETTES.length)];
    }

    // ── Spawn loop ───────────────────────────────────────────
    spawnTimerRef.current = window.setInterval(() => {
      if (!engineRef.current || !stageCanvasRef.current) return;
      // 별빛 테마는 낙하 파티클을 쓰지 않음 (손끝을 따라 그려지는 별빛 가루로 대체)
      if (theme === 'firefly') return;
      const w = stageCanvasRef.current.width;
      const h = stageCanvasRef.current.height;
      const emoji = config.emojis[Math.floor(Math.random() * config.emojis.length)];
      const scale = frameType === 'B' ? 0.8 : 1.0;
      const size = (35 + Math.random() * 20) * scale;

      // Spawn position depends on gravity direction
      let x = Math.random() * w;
      let y = -60;
      if (theme === 'ocean') {
        y = h + 60; // spawn from bottom for upward float
      }

      const body = Bodies.circle(x, y, size / 2, {
        frictionAir: config.frictionAir * (0.8 + Math.random() * 0.4),
        restitution: config.restitution,
        friction: 0.5,
        mass: 0.2 + Math.random() * 0.2,
      }) as ParticleBody;
      body._emoji = emoji;
      body._size = size;
      body._opacity = 1;
      body._age = 0;
      body._glow = false; // 별빛 테마는 낙하 파티클을 쓰지 않음 (위에서 early-return)

      Body.setVelocity(body, { x: (Math.random() - 0.5) * 2, y: theme === 'ocean' ? -(Math.random() * 1.5) : 0.5 });
      Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.05);

      particleBodies.current.push(body);
      Composite.add(engine.world, body);

      // FIFO removal
      if (particleBodies.current.length > config.limit) {
        const excess = particleBodies.current.length - config.limit;
        for (let i = 0; i < excess; i++) {
          const target = particleBodies.current[i];
          target._opacity = Math.max(0, (target._opacity ?? 1) - 0.2);
          if (target._opacity <= 0) {
            Composite.remove(engine.world, target);
            particleBodies.current.splice(i, 1);
          }
        }
      }
    }, config.spawnInterval);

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

      // 1. Draw mirrored video
      ctx.save();
      ctx.scale(-1, 1);
      const vW = vid.videoWidth || 1280;
      const vH = vid.videoHeight || 720;
      const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);
      ctx.drawImage(vid, sx, sy, sw, sh, -W, 0, W, H);
      ctx.restore();

      // Theme-specific overlay tint
      if (theme === 'ocean') {
        ctx.fillStyle = 'rgba(0, 100, 180, 0.08)';
        ctx.fillRect(0, 0, W, H);
      } else if (theme === 'firefly') {
        ctx.fillStyle = 'rgba(10, 10, 40, 0.3)';
        ctx.fillRect(0, 0, W, H);

        // 배경 별빛(S03/1~7): 랜덤 위치·크기(1~5배)로 페이드 인/아웃하며 반짝임
        if (starBgImgs.current.length) {
          const now = Date.now();
          for (const st of bgStars.current) {
            const elapsed = now - st.bornAt - st.delay;
            if (elapsed < 0) continue;
            if (elapsed > st.period) { respawnBgStar(st, starBgImgs.current.length); continue; }
            const img = starBgImgs.current[st.imgIdx];
            if (!img) continue;
            const alpha = Math.sin(Math.PI * (elapsed / st.period)); // 0 → 1 → 0
            const bw = 46 * st.scale;
            const bh = bw * ((img.height || 1) / (img.width || 1));
            ctx.save();
            ctx.globalAlpha = Math.max(0, alpha) * 0.9;
            ctx.drawImage(img, st.x * W - bw / 2, st.y * H - bh / 2, bw, bh);
            ctx.restore();
          }
          ctx.globalAlpha = 1;
        }
      }

      // Sync face/hand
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

          // Watermelon/waterballoon: burst on contact
          if (theme === 'watermelon' || theme === 'waterballoon') {
            const toRemove: number[] = [];
            particleBodies.current.forEach((p, idx) => {
              const dist = Math.hypot(p.position.x - newX, p.position.y - newY);
              if (dist < 60) {
                // Spawn burst
                for (let b = 0; b < 4; b++) {
                  burstParticles.current.push({
                    x: p.position.x,
                    y: p.position.y,
                    vx: (Math.random() - 0.5) * 8,
                    vy: (Math.random() - 0.5) * 8 - 3,
                    emoji: theme === 'watermelon' ? '💦' : '💧',
                    life: 30,
                  });
                }
                toRemove.push(idx);
              }
            });
            // Remove in reverse order
            toRemove.sort((a, b) => b - a).forEach(idx => {
              const p = particleBodies.current[idx];
              Matter.Composite.remove(engineRef.current!.world, p);
              particleBodies.current.splice(idx, 1);
            });
          }
        } else {
          Matter.Body.setPosition(hb, { x: -500, y: -500 });
          lastHandPos.current[i] = { x: -500, y: -500 };
        }
      });

      // 별빛 테마: 오직 검지 손가락 끝(landmark 8)만 추적해 별빛 가루를 뿌림 (그림 그려지듯)
      if (theme === 'firefly' && hands?.landmarks?.length) {
        const INDEX_TIP = 8; // 두 번째 손가락(검지) 끝점
        for (const hand of hands.landmarks) {
          const p = hand[INDEX_TIP];
          if (!p) continue;
          const hnx = (p.x * vW - sx) / sw;
          const hny = (p.y * vH - sy) / sh;
          const px = (1 - hnx) * W;
          const py = hny * H;
          // 검지 끝에서 매 프레임 2~3알씩 생성해 트레일이 이어지도록
          const emitCount = 2 + Math.floor(Math.random() * 2);
          for (let e = 0; e < emitCount; e++) {
            const maxLife = 55 + Math.random() * 45;
            // 약 12% 확률로 S03/9~18 이미지를 아주 작게 섞어 넣음
            const useImg = Math.random() < 0.12 && dustImgs.current.length > 0;
            dustParticles.current.push({
              // 검지 끝에 딱 붙어 생성되도록 흩어짐 최소화
              x: px + (Math.random() - 0.5) * 4,
              y: py + (Math.random() - 0.5) * 4,
              vx: (Math.random() - 0.5) * 0.4,
              vy: -0.1 - Math.random() * 0.35,
              size: 2.5 + Math.random() * 5,
              life: maxLife,
              maxLife,
              star: !useImg && Math.random() < 0.3,
              imgIdx: useImg ? Math.floor(Math.random() * dustImgs.current.length) : -1,
              rot: Math.random() * Math.PI * 2,
            });
          }
        }
        // 너무 많아지지 않도록 상한
        if (dustParticles.current.length > 500) {
          dustParticles.current.splice(0, dustParticles.current.length - 500);
        }
      }

      // 2. Step physics
      Matter.Engine.update(engineRef.current, 1000 / 60);

      // 3. Draw particles
      for (const b of particleBodies.current) {
        if (!b._emoji) continue;
        b._age = (b._age ?? 0) + 1;
        if (b._opacity !== undefined && b._opacity < 1) {
          b._opacity = Math.max(0, b._opacity - 0.01);
        }
        ctx.save();
        ctx.globalAlpha = b._opacity ?? 1;
        ctx.translate(b.position.x, b.position.y);
        ctx.rotate(b.angle);
        const s = b._size ?? 30;

        // Glow for firefly
        if (b._glow) {
          ctx.shadowColor = '#FFD700';
          ctx.shadowBlur = 15 + Math.sin(Date.now() / 200 + (b._age ?? 0)) * 8;
        }

        ctx.font = `${s}px serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b._emoji, 0, 0);
        ctx.restore();
      }

      // 4. Draw burst particles
      const remainingBursts: typeof burstParticles.current = [];
      for (const bp of burstParticles.current) {
        bp.x += bp.vx;
        bp.y += bp.vy;
        bp.vy += 0.3; // gravity on bursts
        bp.life -= 1;
        if (bp.life > 0) {
          ctx.save();
          ctx.globalAlpha = bp.life / 30;
          ctx.font = '18px serif';
          ctx.textAlign = 'center';
          ctx.fillText(bp.emoji, bp.x, bp.y);
          ctx.restore();
          remainingBursts.push(bp);
        }
      }
      burstParticles.current = remainingBursts;

      ctx.globalAlpha = 1;

      // 4.5 별빛 가루 (손끝을 따라 그려지고 서서히 사라짐) — 색상은 세션마다 랜덤
      if (theme === 'firefly') {
        const pal = dustPalette.current;
        const remainingDust: DustParticle[] = [];
        for (const d of dustParticles.current) {
          d.x += d.vx;
          d.y += d.vy;
          d.vy += 0.004; // 아주 약한 중력으로 천천히 흩어짐
          d.life -= 1;
          if (d.life <= 0) continue;
          const a = Math.min(1, d.life / d.maxLife);
          ctx.save();
          ctx.globalAlpha = a;
          ctx.shadowColor = pal.glow;
          ctx.shadowBlur = 12;
          if (d.imgIdx >= 0 && dustImgs.current[d.imgIdx]) {
            // 아주 작은 별빛 이미지 (S03/9~18) — 팔레트 색에 맞게 색보정
            const img = dustImgs.current[d.imgIdx];
            const s = d.size * 3.2; // 아주 작게
            const h = s * ((img.height || 1) / (img.width || 1));
            ctx.filter = pal.filter;
            ctx.translate(d.x, d.y);
            ctx.rotate(d.rot);
            ctx.drawImage(img, -s / 2, -h / 2, s, h);
          } else if (d.star) {
            // 반짝이는 별 모양 가루
            ctx.fillStyle = pal.star;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `${d.size * 3.2}px serif`;
            ctx.fillText('✦', d.x, d.y);
          } else {
            // 둥근 별빛 가루
            ctx.fillStyle = pal.dot;
            ctx.beginPath();
            ctx.arc(d.x, d.y, d.size * (0.6 + 0.4 * a), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          remainingDust.push(d);
        }
        dustParticles.current = remainingDust;
        ctx.globalAlpha = 1;
      }

      // 5. Gesture overlays
      drawGestureOverlay(ctx, W, H, aiRef.current, vid);

      rafRef.current = requestAnimationFrame(renderLoop);
    };

    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, getCropParams, drawGestureOverlay, frameType, theme, config]);

  // ── Count particles on hand ─────────────────────────────────────────────
  useEffect(() => {
    const checkCount = setInterval(() => {
      // 별빛 테마: 현재 떠 있는 별빛 가루 개수를 표시
      if (theme === 'firefly') {
        setParticleCount(dustParticles.current.length);
        return;
      }
      const onHandIds = new Set<number>();
      particleBodies.current.forEach((p) => {
        const speedOk = p.speed < 2.5;
        handBodies.current.forEach(hb => {
          if (hb.position.x === -500) return;
          const onHand = speedOk &&
            Math.abs(p.position.y - (hb.position.y - 20)) < 60 &&
            Math.abs(p.position.x - hb.position.x) < 120;
          if (onHand) onHandIds.add(p.id);
        });
      });
      setParticleCount(onHandIds.size);
    }, 100);
    return () => clearInterval(checkCount);
  }, [theme]);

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
    particleBodies.current = [];
    burstParticles.current = [];
    dustParticles.current = [];
    bgStars.current = [];
  }, []);

  return { initPhysics, destroyPhysics, particleCount };
}
