/**
 * useOceanPhysics – Ocean theme rendering hook.
 *
 * Key features:
 * - Water level rises per shot (1/4, 1/2, 2/3, full)
 * - Water surface wave animation (sine-based ripple)
 * - Bubble images (1~6.png) 1.5x size, randomly spawn in water area
 * - Vigorous movement detection → burst bubbles near person (2x amount)
 * - Sea creatures (7~19.png) 2x size, 2.5x speed, 3~4 at a time from shot 2+
 * - No person masking — water covers entire lower area uniformly
 * - Gesture overlays:
 *   - peace: random crown image on head (Crown.png / 21~24.png)
 *   - heart (손 위치 무관): pearls dotted on both cheeks
 *   - both hands open (손 위치 무관): tropical fish floating above head
 * - Sea-floor coral (27~39.png): random, fixed on the top layer during shots 3-4
 * - Rare drifting creatures (jellyfish 25 / seahorse 26): fade in/out + vertical bob
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { RefObject } from 'react';
import type { AIResults } from './useMediaPipe';

// Import bubble images (1~6)
import bubble1 from '../assets/S01/1.png';
import bubble2 from '../assets/S01/2.png';
import bubble3 from '../assets/S01/3.png';
import bubble4 from '../assets/S01/4.png';
import bubble5 from '../assets/S01/5.png';
import bubble6 from '../assets/S01/6.png';

// Import sea creature images (7~19)
import creature7 from '../assets/S01/7.png';
import creature8 from '../assets/S01/8.png';
import creature9 from '../assets/S01/9.png';
import creature10 from '../assets/S01/10.png';
import creature11 from '../assets/S01/11.png';
import creature12 from '../assets/S01/12.png';
import creature13 from '../assets/S01/13.png';
import creature14 from '../assets/S01/14.png';
import creature15 from '../assets/S01/15.png';
import creature16 from '../assets/S01/16.png';
import creature17 from '../assets/S01/17.png';
import creature18 from '../assets/S01/18.png';
import creature19 from '../assets/S01/19.png';

// Crown images for peace gesture (random each V)
import crownImg from '../assets/S01/Crown.png';
import crown21 from '../assets/S01/21.png';
import crown22 from '../assets/S01/22.png';
import crown23 from '../assets/S01/23.png';
import crown24 from '../assets/S01/24.png';

// Special drifting creatures (jellyfish / seahorse)
import jellyfishImg from '../assets/S01/25.png';
import seahorseImg from '../assets/S01/26.png';

// Sea-floor (coral reef) images for shots 3-4
import floor27 from '../assets/S01/27.png';
import floor28 from '../assets/S01/28.png';
import floor29 from '../assets/S01/29.png';
import floor30 from '../assets/S01/30.png';
import floor31 from '../assets/S01/31.png';
import floor32 from '../assets/S01/32.png';
import floor33 from '../assets/S01/33.png';
import floor34 from '../assets/S01/34.png';
import floor35 from '../assets/S01/35.png';
import floor36 from '../assets/S01/36.png';
import floor37 from '../assets/S01/37.png';
import floor38 from '../assets/S01/38.png';
import floor39 from '../assets/S01/39.png';

const BUBBLE_URLS = [bubble1, bubble2, bubble3, bubble4, bubble5, bubble6];
const CREATURE_URLS = [creature7, creature8, creature9, creature10, creature11, creature12, creature13, creature14, creature15, creature16, creature17, creature18, creature19];
const CROWN_URLS = [crownImg, crown21, crown22, crown23, crown24];
const SPECIAL_URLS = [jellyfishImg, seahorseImg];
const FLOOR_URLS = [floor27, floor28, floor29, floor30, floor31, floor32, floor33, floor34, floor35, floor36, floor37, floor38, floor39];

async function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
  });
}

interface BubbleSprite {
  img: HTMLImageElement;
  x: number;
  y: number;
  size: number;
  speedY: number;
  wobbleOffset: number;
}

interface CreatureSprite {
  img: HTMLImageElement;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  direction: 'left' | 'right';
  flipped: boolean;
}

interface FloorSprite {
  img: HTMLImageElement;
  x: number; // center x
  width: number;
  height: number;
}

interface SpecialSprite {
  img: HTMLImageElement;
  x: number; // center x
  baseY: number; // top y
  width: number;
  height: number;
  born: number;
  life: number; // total lifetime (ms)
  bobAmp: number;
  bobSpeed: number;
}

// Water level ratios per shot count
const WATER_LEVELS = [0.25, 0.5, 0.667, 1.0];

export default function useOceanPhysics(
  stageCanvasRef: RefObject<HTMLCanvasElement | null>,
  videoRef: RefObject<HTMLVideoElement | null>,
  aiResults: AIResults,
  frameType: 'A' | 'B' = 'A',
  shotsTaken: number = 0
) {
  const [particleCount] = useState(0);

  const aiRef = useRef(aiResults);
  useEffect(() => { aiRef.current = aiResults; }, [aiResults]);

  const rafRef = useRef<number>(0);
  const isRunning = useRef(false);
  const bubbleImgs = useRef<HTMLImageElement[]>([]);
  const creatureImgs = useRef<HTMLImageElement[]>([]);
  const crownImgsRef = useRef<HTMLImageElement[]>([]);
  const floorImgsRef = useRef<HTMLImageElement[]>([]);
  const specialImgsRef = useRef<HTMLImageElement[]>([]);
  const imgsLoaded = useRef(false);

  // Peace crown selection (random each time V is raised)
  const crownIndexRef = useRef(0);
  const wasPeaceRef = useRef(false);

  // Sprites
  const bubbles = useRef<BubbleSprite[]>([]);
  const creatures = useRef<CreatureSprite[]>([]);
  const lastCreatureSpawn = useRef(0);
  const shotsTakenRef = useRef(shotsTaken);

  // Sea-floor coral (shots 3-4) + rare drifting creatures
  const floorSprites = useRef<FloorSprite[]>([]);
  const floorShotKey = useRef<number>(-1);
  const specialCreatures = useRef<SpecialSprite[]>([]);
  const nextSpecialSpawn = useRef(0);

  // Movement detection for burst bubbles
  const lastFacePosRef = useRef<{ x: number; y: number }>({ x: -1, y: -1 });
  const movementHistory = useRef<number[]>([]);

  useEffect(() => { shotsTakenRef.current = shotsTaken; }, [shotsTaken]);

  // Load images
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      Promise.all(BUBBLE_URLS.map(loadImage)),
      Promise.all(CREATURE_URLS.map(loadImage)),
      Promise.all(CROWN_URLS.map(loadImage)),
      Promise.all(SPECIAL_URLS.map(loadImage)),
      Promise.all(FLOOR_URLS.map(loadImage)),
    ]).then(([bubbleImgList, creatureImgList, crownImgList, specialImgList, floorImgList]) => {
      if (cancelled) return;
      bubbleImgs.current = bubbleImgList;
      creatureImgs.current = creatureImgList;
      crownImgsRef.current = crownImgList;
      specialImgsRef.current = specialImgList;
      floorImgsRef.current = floorImgList;
      imgsLoaded.current = true;
    });
    return () => { cancelled = true; };
  }, []);

  const getCropParams = useCallback((vW: number, vH: number, cW: number, cH: number) => {
    const aspectVid = vW / vH;
    const aspectCv = cW / cH;
    let sx = 0, sy = 0, sw = vW, sh = vH;
    if (aspectVid > aspectCv) { sw = vH * aspectCv; sx = (vW - sw) / 2; }
    else { sh = vW / aspectCv; sy = (vH - sh) / 2; }
    return { sx, sy, sw, sh };
  }, []);

  // ── Gesture overlay ─────────────────────────────────────────────────────
  const drawGestureOverlay = useCallback((ctx: CanvasRenderingContext2D, W: number, H: number, ai: AIResults, vid: HTMLVideoElement) => {
    const { gesture, face } = ai;
    const vW = vid.videoWidth || 1280;
    const vH = vid.videoHeight || 720;
    const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);

    // Position-independent gesture checks (ocean theme only) so that
    // heart(볼 진주)와 both-open-hands(열대어)가 손 위치와 상관없이 인식되도록 함.
    const handList = ai.hands?.landmarks ?? [];
    const isOpenHand = (lm: typeof handList[number]) => {
      const ext = (tip: number, pip: number) => lm[tip].y < lm[pip].y;
      return ext(8, 6) && ext(12, 10) && ext(16, 14) && ext(20, 18);
    };
    const isHeartShape = () => {
      if (handList.length < 2) return false;
      const a = handList[0];
      const b = handList[1];
      const idxDist = Math.hypot(a[8].x - b[8].x, a[8].y - b[8].y);
      const thumbDist = Math.hypot(a[4].x - b[4].x, a[4].y - b[4].y);
      const aCurled = a[12].y > a[9].y && a[16].y > a[13].y;
      const bCurled = b[12].y > b[9].y && b[16].y > b[13].y;
      return idxDist < 0.15 && thumbDist < 0.15 && aCurled && bCurled;
    };
    const heartActive = gesture === 'heart' || isHeartShape();
    const bothHandsOpen = handList.length >= 2 && isOpenHand(handList[0]) && isOpenHand(handList[1]);

    // Pick a new random crown on the rising edge of the V gesture (V할 때마다 랜덤)
    const isPeaceGesture = gesture === 'peace';
    if (isPeaceGesture && !wasPeaceRef.current && crownImgsRef.current.length > 0) {
      crownIndexRef.current = Math.floor(Math.random() * crownImgsRef.current.length);
    }
    wasPeaceRef.current = isPeaceGesture;

    if (isPeaceGesture && face?.faceLandmarks?.[0] && crownImgsRef.current.length > 0) {
      // Random crown image on forehead
      const forehead = face.faceLandmarks[0][10];
      const nx = (forehead.x * vW - sx) / sw;
      const ny = (forehead.y * vH - sy) / sh;
      const px = (1 - nx) * W;
      const py = ny * H;

      const crown = crownImgsRef.current[crownIndexRef.current] ?? crownImgsRef.current[0];
      const crownW = 180;
      const crownH = crownW * (crown.height / crown.width);
      const bob = Math.sin(Date.now() / 600) * 5;

      ctx.save();
      ctx.drawImage(crown, px - crownW / 2, py - crownH + bob, crownW, crownH);
      ctx.restore();

    } else if (heartActive && face?.faceLandmarks?.[0]) {
      // Pearl dotted one on each cheek (below the eyes)
      const lm = face.faceLandmarks[0];
      const cheeks = [lm[50], lm[280]]; // left / right cheek

      const drawPearl = (cx: number, cy: number, r: number) => {
        const grad = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.35, r * 0.1, cx, cy, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.45, '#fdeef6');
        grad.addColorStop(1, '#e9aecf');
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        // shiny highlight
        ctx.beginPath();
        ctx.arc(cx - r * 0.3, cy - r * 0.32, r * 0.28, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.fill();
      };

      ctx.save();
      cheeks.forEach((c, i) => {
        if (!c) return;
        const nx = (c.x * vW - sx) / sw;
        const ny = (c.y * vH - sy) / sh;
        const px = (1 - nx) * W;
        const py = ny * H;
        const twinkle = Math.sin(Date.now() / 400 + i * Math.PI) * 1.2;
        drawPearl(px, py + twinkle, 9);
      });
      ctx.restore();

    } else if (bothHandsOpen && face?.faceLandmarks?.[0]) {
      // Tropical fish floating above head — triggered when both hands are open
      // (손 위치와 상관없이 양손이 펼쳐지면 동작)
      const forehead = face.faceLandmarks[0][10];
      const nx = (forehead.x * vW - sx) / sw;
      const ny = (forehead.y * vH - sy) / sh;
      const px = (1 - nx) * W;
      const py = ny * H;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const fishEmojis = ['🐠', '🐟', '🐡', '🐠', '🐟', '🐡'];
      const now = Date.now();

      for (let k = 0; k < fishEmojis.length; k++) {
        const xOffset = (k - 2.5) * 45;
        const yBase = py - 100 - (k % 2) * 30;
        const floatY = Math.sin(now / 800 + k * 1.2) * 12;
        const floatX = Math.sin(now / 1200 + k * 0.8) * 8;
        ctx.font = '30px serif';
        ctx.fillText(fishEmojis[k], px + xOffset + floatX, yBase + floatY);
      }
      ctx.restore();
    }
  }, [getCropParams]);

  // ── Init ────────────────────────────────────────────────────────────────
  const initPhysics = useCallback(() => {
    if (isRunning.current || !stageCanvasRef.current) return;
    isRunning.current = true;

    // ── Render loop ──────────────────────────────────────────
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

      // 1. Draw mirrored video
      ctx.save();
      ctx.scale(-1, 1);
      const vW = vid.videoWidth || 1280;
      const vH = vid.videoHeight || 720;
      const { sx, sy, sw, sh } = getCropParams(vW, vH, W, H);
      ctx.drawImage(vid, sx, sy, sw, sh, -W, 0, W, H);
      ctx.restore();

      // 2. Calculate water level
      const currentShot = shotsTakenRef.current;
      const levelIndex = Math.min(currentShot, WATER_LEVELS.length - 1);
      const waterRatio = WATER_LEVELS[levelIndex];
      const waterHeight = H * waterRatio;
      const waterTop = H - waterHeight;

      // 3. Track person position (for movement detection / burst bubbles only)
      let personCenterX = W / 2;
      let personCenterY = H / 2;
      const ai = aiRef.current;
      if (ai.face?.faceLandmarks?.[0]) {
        const landmarks = ai.face.faceLandmarks[0];
        const nose = landmarks[1];
        const noseNx = (nose.x * vW - sx) / sw;
        const noseNy = (nose.y * vH - sy) / sh;
        personCenterX = (1 - noseNx) * W;
        personCenterY = noseNy * H;

        // Movement detection
        const prevX = lastFacePosRef.current.x;
        const prevY = lastFacePosRef.current.y;
        if (prevX >= 0) {
          const movement = Math.hypot(personCenterX - prevX, personCenterY - prevY);
          movementHistory.current.push(movement);
          if (movementHistory.current.length > 10) movementHistory.current.shift();
        }
        lastFacePosRef.current = { x: personCenterX, y: personCenterY };
      }

      // 4. Draw water layer (covers entire lower area uniformly — no person masking)
      const waveAmplitude = 12;
      const waveFrequency = 0.02;
      const waveSpeed = now * 0.003;

      ctx.save();
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const waveY = waterTop + Math.sin(x * waveFrequency + waveSpeed) * waveAmplitude;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      ctx.lineTo(W, H);
      ctx.lineTo(0, H);
      ctx.closePath();
      ctx.fillStyle = 'rgba(20, 100, 180, 0.35)';
      ctx.fill();

      // Surface highlight
      ctx.beginPath();
      for (let x = 0; x <= W; x += 4) {
        const waveY = waterTop + Math.sin(x * waveFrequency + waveSpeed) * waveAmplitude;
        if (x === 0) ctx.moveTo(x, waveY);
        else ctx.lineTo(x, waveY);
      }
      for (let x = W; x >= 0; x -= 4) {
        const waveY = waterTop + Math.sin(x * waveFrequency + waveSpeed) * waveAmplitude + 8;
        ctx.lineTo(x, waveY);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(100, 200, 255, 0.25)';
      ctx.fill();
      ctx.restore();

      // 5. Draw bubbles (1.5x size)
      if (imgsLoaded.current) {
        // Check for vigorous movement → burst bubbles near person
        const avgMovement = movementHistory.current.length > 0
          ? movementHistory.current.reduce((a, b) => a + b, 0) / movementHistory.current.length
          : 0;
        const isVigorous = avgMovement > 15;

        // Normal bubble spawn
        if (Math.random() < 0.03 && bubbles.current.length < 8) {
          const img = bubbleImgs.current[Math.floor(Math.random() * bubbleImgs.current.length)];
          // 1.5x size: base 37.5 ~ 90
          const size = 37.5 + Math.random() * 52.5;
          const bx = Math.random() * W;
          bubbles.current.push({
            img,
            x: bx,
            y: H + 10,
            size,
            speedY: 0.5 + Math.random() * 1.0,
            wobbleOffset: Math.random() * Math.PI * 2,
          });
        }

        // Vigorous movement: burst 4~6 bubbles near person (2x normal)
        if (isVigorous && Math.random() < 0.15 && bubbles.current.length < 14) {
          const burstCount = 4 + Math.floor(Math.random() * 3);
          for (let i = 0; i < burstCount; i++) {
            const img = bubbleImgs.current[Math.floor(Math.random() * bubbleImgs.current.length)];
            const size = 37.5 + Math.random() * 52.5;
            const bx = personCenterX + (Math.random() - 0.5) * 120;
            const by = personCenterY + 30 + Math.random() * 60;
            bubbles.current.push({
              img,
              x: bx,
              y: Math.min(by, H - 10),
              size,
              speedY: 1.0 + Math.random() * 1.5,
              wobbleOffset: Math.random() * Math.PI * 2,
            });
          }
          movementHistory.current = [];
        }

        // Update & draw bubbles
        const remainingBubbles: BubbleSprite[] = [];
        for (const b of bubbles.current) {
          b.y -= b.speedY;
          b.x += Math.sin(now * 0.003 + b.wobbleOffset) * 0.5;
          if (b.y < waterTop - 30) continue;
          if (b.y >= waterTop - 15) {
            ctx.drawImage(b.img, b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
          }
          remainingBubbles.push(b);
        }
        bubbles.current = remainingBubbles;

        // 6. Sea creatures (from shot 2+): 2x size, 2.5x speed, 3~4 at a time
        if (currentShot >= 1) {
          // Spawn 3~4 creatures at once every 2.5 seconds
          if (now - lastCreatureSpawn.current > 2500 && creatures.current.length < 6) {
            lastCreatureSpawn.current = now;
            const spawnCount = 3 + Math.floor(Math.random() * 2); // 3~4
            for (let s = 0; s < spawnCount; s++) {
              const img = creatureImgs.current[Math.floor(Math.random() * creatureImgs.current.length)];
              // 2x size (was 50~90 → now 100~180)
              const h = (100 + Math.random() * 80);
              const w = h * (img.width / img.height || 1.5);
              const goingRight = Math.random() < 0.5;
              // Stagger spawn positions slightly so they don't overlap
              const xOffset = s * 60 * (goingRight ? -1 : 1);
              creatures.current.push({
                img,
                x: goingRight ? -w + xOffset : W + w + xOffset,
                y: waterTop + 30 + Math.random() * (waterHeight - 60),
                width: w,
                height: h,
                // 2.5x speed (was 0.8~2.0 → now 2.0~5.0)
                speed: 2.0 + Math.random() * 3.0,
                direction: goingRight ? 'right' : 'left',
                flipped: goingRight,
              });
            }
          }

          const remainingCreatures: CreatureSprite[] = [];
          for (const c of creatures.current) {
            if (c.direction === 'right') {
              c.x += c.speed;
              if (c.x > W + c.width) continue;
            } else {
              c.x -= c.speed;
              if (c.x < -c.width) continue;
            }

            const bobY = Math.sin(now * 0.002 + c.x * 0.01) * 5;
            ctx.save();
            ctx.translate(c.x, c.y + bobY);
            if (c.flipped) {
              ctx.scale(-1, 1);
              ctx.drawImage(c.img, -c.width / 2, -c.height / 2, c.width, c.height);
            } else {
              ctx.drawImage(c.img, -c.width / 2, -c.height / 2, c.width, c.height);
            }
            ctx.restore();
            remainingCreatures.push(c);
          }
          creatures.current = remainingCreatures;
        }

        // 6.5 Rare drifting creatures (jellyfish / seahorse): fade in/out + vertical bob
        //     두 번째 촬영(shotsTaken >= 1)부터 등장
        if (currentShot >= 1 && specialImgsRef.current.length > 0 && waterHeight > 120) {
          if (now > nextSpecialSpawn.current && specialCreatures.current.length === 0) {
            const img = specialImgsRef.current[Math.floor(Math.random() * specialImgsRef.current.length)];
            const targetH = 100 + Math.random() * 50;
            const targetW = targetH * (img.width / img.height || 0.6);
            const minY = waterTop + 50;
            const maxY = H - targetH - 30;
            const baseY = maxY > minY ? minY + Math.random() * (maxY - minY) : minY;
            const margin = 30;
            const spanX = Math.max(1, W - targetW - margin * 2);
            const x = margin + targetW / 2 + Math.random() * spanX;
            specialCreatures.current.push({
              img,
              x,
              baseY,
              width: targetW,
              height: targetH,
              born: now,
              life: 4500 + Math.random() * 2500, // 4.5~7s visible
              bobAmp: 10 + Math.random() * 10,
              bobSpeed: 0.0015 + Math.random() * 0.001,
            });
            // Next appearance in 9~21s → 아주 가끔씩 출몰
            nextSpecialSpawn.current = now + 9000 + Math.random() * 12000;
          }

          const remainingSpecial: SpecialSprite[] = [];
          for (const s of specialCreatures.current) {
            const age = now - s.born;
            if (age > s.life) continue;
            const fadeIn = 900;
            const fadeOut = 1200;
            let alpha = 1;
            if (age < fadeIn) alpha = age / fadeIn;
            else if (age > s.life - fadeOut) alpha = Math.max(0, (s.life - age) / fadeOut);
            const bobY = Math.sin(age * s.bobSpeed) * s.bobAmp;
            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.drawImage(s.img, s.x - s.width / 2, s.baseY + bobY, s.width, s.height);
            ctx.restore();
            remainingSpecial.push(s);
          }
          specialCreatures.current = remainingSpecial;
        }
      }

      // 7. Gesture overlays
      drawGestureOverlay(ctx, W, H, aiRef.current, vid);

      // 8. Sea-floor coral — topmost fixed layer during shots 3-4 (water risen high)
      if (imgsLoaded.current && currentShot >= 2 && floorImgsRef.current.length > 0) {
        // (Re)generate a random layout when entering a new shot → 매번 랜덤
        if (floorShotKey.current !== currentShot) {
          floorShotKey.current = currentShot;
          const count = frameType === 'A' ? 5 : 3; // 세로네컷 5개 / 가로네컷 3개
          const indices = floorImgsRef.current.map((_, i) => i);
          for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
          }
          const chosen = indices.slice(0, Math.min(count, indices.length));
          const slotW = W / chosen.length;
          floorSprites.current = chosen.map((idx, k) => {
            const img = floorImgsRef.current[idx];
            const targetH = 130 + Math.random() * 90; // 130~220px
            const targetW = targetH * (img.width / img.height || 1);
            const cx = slotW * k + slotW / 2 + (Math.random() - 0.5) * slotW * 0.4;
            return { img, x: cx, width: targetW, height: targetH };
          });
        }
        for (const f of floorSprites.current) {
          ctx.drawImage(f.img, f.x - f.width / 2, H - f.height, f.width, f.height);
        }
      } else if (currentShot < 2) {
        floorShotKey.current = -1;
        floorSprites.current = [];
      }

      rafRef.current = requestAnimationFrame(renderLoop);
    };

    rafRef.current = requestAnimationFrame(renderLoop);
  }, [stageCanvasRef, videoRef, getCropParams, drawGestureOverlay, frameType]);

  const destroyPhysics = useCallback(() => {
    isRunning.current = false;
    cancelAnimationFrame(rafRef.current);
    bubbles.current = [];
    creatures.current = [];
    specialCreatures.current = [];
    floorSprites.current = [];
    floorShotKey.current = -1;
    nextSpecialSpawn.current = 0;
    wasPeaceRef.current = false;
    movementHistory.current = [];
    lastFacePosRef.current = { x: -1, y: -1 };
  }, []);

  return { initPhysics, destroyPhysics, particleCount };
}
