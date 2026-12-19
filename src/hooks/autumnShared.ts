/**
 * autumnShared – 가을 테마 4종(단풍·보름달·운동회·마법)이 함께 쓰는 도구 모음.
 *
 *  - 에셋 로딩: 500×500 투명 PNG의 투명 여백을 잘라낸 "실제 그림 영역"만 캔버스로 보관
 *  - 화면 좌표: 좌우반전 + 가운데 크롭된 스테이지 좌표로 랜드마크 변환
 *  - 배치: 화면 모서리/가장자리 고정(프레임), 기준점 중심 배치(스티커)
 *  - 얼굴 기준점: 이마·턱·볼·얼굴 폭·기울기
 *  - 손 모양 판정: 손가락 상태(폄/반쯤 굽힘/접힘)를 구간으로 나눠 비슷한 손 모양끼리 겹치지 않게 함
 *
 * 모든 처리는 브라우저 안(캔버스)에서만 이뤄지며 서버로 아무것도 보내지 않는다.
 */
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';

export type Pt = { x: number; y: number; z?: number };
export type HandLm = NormalizedLandmark[];

// ─── 에셋 로딩 (투명 여백 자르기) ────────────────────────────────────────────
const ALPHA_THRESHOLD = 8;

function emptyCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = 1;
  return c;
}

/** 이미지를 불러와 알파값이 있는 영역만 잘라낸 캔버스를 돌려준다. */
export function loadTrimmed(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth;
      const h = img.naturalHeight;
      if (!w || !h) { resolve(emptyCanvas()); return; }
      const src = document.createElement('canvas');
      src.width = w;
      src.height = h;
      const sctx = src.getContext('2d', { willReadFrequently: true });
      if (!sctx) { resolve(emptyCanvas()); return; }
      sctx.drawImage(img, 0, 0);
      const { data } = sctx.getImageData(0, 0, w, h);
      let minX = w, minY = h, maxX = -1, maxY = -1;
      for (let y = 0; y < h; y++) {
        const row = y * w * 4;
        for (let x = 0; x < w; x++) {
          if (data[row + x * 4 + 3] > ALPHA_THRESHOLD) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxX < 0) { resolve(emptyCanvas()); return; }
      const out = document.createElement('canvas');
      out.width = maxX - minX + 1;
      out.height = maxY - minY + 1;
      out.getContext('2d')!.drawImage(src, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
      resolve(out);
    };
    img.onerror = () => resolve(emptyCanvas());
    img.src = url;
  });
}

export function loadTrimmedList(urls: string[]): Promise<HTMLCanvasElement[]> {
  return Promise.all(urls.map(loadTrimmed));
}

/** 흰색 실루엣(피격 번쩍임용) */
export function makeWhiteSilhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

export const randInt = (n: number) => Math.floor(Math.random() * n);

/** 0..n-1 중 서로 다른 count개 */
export function pickDistinct(n: number, count: number): number[] {
  const arr = Array.from({ length: n }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.slice(0, count);
}

/** 테이크 1~4 각각에 대한 무작위 선택 */
export const pickPerTake = (n: number) => [0, 1, 2, 3].map(() => randInt(n));

// ─── 스테이지(좌우반전 + 가운데 크롭) ────────────────────────────────────────
export interface StageView {
  W: number;
  H: number;
  /** 영상 가로/세로 비율 – 손 모양 판정 시 x축 보정용 */
  ar: number;
  toCanvas: (p: Pt) => { x: number; y: number };
}

/** 영상을 스테이지(W×H) 비율에 맞춰 가운데 크롭할 영역 */
export function videoCrop(vid: HTMLVideoElement, W: number, H: number) {
  const vW = vid.videoWidth || 1280;
  const vH = vid.videoHeight || 720;
  const aspectVid = vW / vH;
  const aspectCv = W / H;
  let sx = 0, sy = 0, sw = vW, sh = vH;
  if (aspectVid > aspectCv) { sw = vH * aspectCv; sx = (vW - sw) / 2; }
  else { sh = vW / aspectCv; sy = (vH - sh) / 2; }
  return { vW, vH, sx, sy, sw, sh };
}

/** 좌우반전된 카메라 영상을 스테이지에 그리고, 좌표 변환 함수를 돌려준다. */
export function drawMirroredVideo(ctx: CanvasRenderingContext2D, vid: HTMLVideoElement, W: number, H: number): StageView {
  const { vW, vH, sx, sy, sw, sh } = videoCrop(vid, W, H);
  const aspectVid = vW / vH;

  ctx.save();
  ctx.scale(-1, 1);
  ctx.drawImage(vid, sx, sy, sw, sh, -W, 0, W, H);
  ctx.restore();

  return {
    W,
    H,
    ar: aspectVid,
    toCanvas: (p: Pt) => ({
      x: (1 - (p.x * vW - sx) / sw) * W,
      y: ((p.y * vH - sy) / sh) * H,
    }),
  };
}

// ─── 배치 ────────────────────────────────────────────────────────────────────
export type Anchor =
  | 'top-left' | 'top' | 'top-right'
  | 'left' | 'right'
  | 'bottom-left' | 'bottom' | 'bottom-right';

/**
 * 화면 가장자리에 고정하는 프레임 그리기.
 * (W*maxW) × (H*maxH) 상자 안에 비율을 지켜 최대로 맞춘 뒤 anchor 위치에 붙인다.
 */
export function drawAnchored(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  W: number,
  H: number,
  anchor: Anchor,
  maxW: number,
  maxH: number,
  margin = 0,
) {
  if (img.width <= 1) return;
  const scale = Math.min((W * maxW) / img.width, (H * maxH) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  let x = (W - w) / 2;
  let y = (H - h) / 2;
  if (anchor.includes('left')) x = margin;
  if (anchor.includes('right')) x = W - w - margin;
  if (anchor.startsWith('top')) y = margin;
  if (anchor.startsWith('bottom')) y = H - h - margin;
  if (anchor === 'left' || anchor === 'right') y = H - h - margin; // 좌/우 고정은 바닥에 서 있게
  ctx.drawImage(img, x, y, w, h);
}

/**
 * 그림 비율이 서로 달라도 화면에서 비슷한 크기로 보이도록 '면적' 기준으로 맞춰 고정.
 * 면적 = W*H*areaRatio, 단 (W*maxW) × (H*maxH) 상자를 넘지 않는다.
 */
export function drawAnchoredByArea(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  W: number,
  H: number,
  anchor: Anchor,
  areaRatio: number,
  maxW: number,
  maxH: number,
  margin = 0,
) {
  if (img.width <= 1) return;
  const byArea = Math.sqrt((W * H * areaRatio) / (img.width * img.height));
  const scale = Math.min(byArea, (W * maxW) / img.width, (H * maxH) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  let x = (W - w) / 2;
  let y = (H - h) / 2;
  if (anchor.includes('left')) x = margin;
  if (anchor.includes('right')) x = W - w - margin;
  if (anchor.startsWith('top')) y = margin;
  if (anchor.startsWith('bottom')) y = H - h - margin;
  if (anchor === 'left' || anchor === 'right') y = H - h - margin;
  ctx.drawImage(img, x, y, w, h);
}

/**
 * 기준점(cx, cy)에 스티커 그리기. 폭 w 기준으로 높이는 그림 비율대로.
 * anchorY: 기준점이 그림의 세로 어디에 오는지(0=위, 0.5=가운데, 1=아래)
 */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  cx: number,
  cy: number,
  w: number,
  opts: { rot?: number; alpha?: number; anchorY?: number; flipX?: boolean } = {},
) {
  if (img.width <= 1 || w <= 0) return;
  const h = w * (img.height / img.width);
  const ay = opts.anchorY ?? 0.5;
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha = Math.max(0, Math.min(1, opts.alpha));
  ctx.translate(cx, cy);
  if (opts.rot) ctx.rotate(opts.rot);
  if (opts.flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, -w / 2, -h * ay, w, h);
  ctx.restore();
}

/** 가로·세로 중 긴 쪽이 size가 되도록 맞춘 폭 */
export function widthForMaxSide(img: HTMLCanvasElement, size: number) {
  if (img.width <= 1) return size;
  return img.width >= img.height ? size : size * (img.width / img.height);
}

// ─── 얼굴 기준점 ─────────────────────────────────────────────────────────────
export interface FaceGeo {
  forehead: { x: number; y: number };  // 10번: 이마 꼭대기
  chin: { x: number; y: number };      // 152번: 턱 끝
  nose: { x: number; y: number };      // 1번: 코끝
  cheekL: { x: number; y: number };    // 화면 왼쪽 볼
  cheekR: { x: number; y: number };    // 화면 오른쪽 볼
  faceW: number;                       // 얼굴 양옆(234~454) 너비
  faceH: number;                       // 이마~턱 길이
  roll: number;                        // 머리 기울기(라디안)
  up: { x: number; y: number };        // 머리 기준 '위쪽' 단위벡터
}

export function faceGeo(lms: Pt[], toCanvas: StageView['toCanvas']): FaceGeo {
  // 좌우반전 후: 454번이 화면 왼쪽, 234번이 화면 오른쪽
  const L = toCanvas(lms[454]);
  const R = toCanvas(lms[234]);
  const roll = Math.atan2(R.y - L.y, R.x - L.x);
  const forehead = toCanvas(lms[10]);
  const chin = toCanvas(lms[152]);
  return {
    forehead,
    chin,
    nose: toCanvas(lms[1]),
    cheekL: toCanvas(lms[280]),
    cheekR: toCanvas(lms[50]),
    faceW: Math.hypot(R.x - L.x, R.y - L.y) || 160,
    faceH: Math.hypot(chin.x - forehead.x, chin.y - forehead.y) || 200,
    roll,
    up: { x: Math.sin(roll), y: -Math.cos(roll) },
  };
}

/** 점 p에서 dir 방향으로 d만큼 이동 */
export const moveAlong = (p: { x: number; y: number }, dir: { x: number; y: number }, d: number) => ({
  x: p.x + dir.x * d,
  y: p.y + dir.y * d,
});

// ─── 손 모양 판정 ────────────────────────────────────────────────────────────
// 영상 비율(ar)로 x·z를 보정해 실제 길이에 가깝게 계산한다.
function v3(a: Pt, b: Pt, ar: number) {
  return { x: (b.x - a.x) * ar, y: b.y - a.y, z: ((b.z ?? 0) - (a.z ?? 0)) * ar };
}
function len3(v: { x: number; y: number; z: number }) {
  return Math.hypot(v.x, v.y, v.z);
}
export function dist3(a: Pt, b: Pt, ar: number) {
  return len3(v3(a, b, ar));
}
function bendDeg(a: Pt, b: Pt, c: Pt, ar: number) {
  const u = v3(a, b, ar);
  const w = v3(b, c, ar);
  const lu = len3(u), lw = len3(w);
  if (!lu || !lw) return 0;
  const cos = (u.x * w.x + u.y * w.y + u.z * w.z) / (lu * lw);
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** 손목(0)~중지 뿌리(9) 길이 = 손 크기 기준 */
export function handSize(lm: HandLm, ar: number) {
  return dist3(lm[0], lm[9], ar) || 1e-6;
}

const FINGERS = {
  index: [5, 6, 7, 8],
  middle: [9, 10, 11, 12],
  ring: [13, 14, 15, 16],
  pinky: [17, 18, 19, 20],
} as const;
type FingerName = keyof typeof FINGERS;

/**
 * 손가락 상태. 구간 사이에 일부러 빈틈('unclear')을 둬서
 * 경계에서 두 손 모양이 번갈아 판정되며 깜빡이지 않게 한다.
 *  - ext : 손목~손끝 거리 ÷ 손목~손가락 뿌리 거리 (펴면 ≈1.7~1.9, 주먹 ≈0.8~1.0)
 *  - bend: 두 마디에서 꺾인 각도 합 (곧으면 0°)
 */
export type FingerState = 'straight' | 'half' | 'folded' | 'unclear';
export function fingerState(lm: HandLm, f: FingerName, ar: number): FingerState {
  const [mcp, pip, dip, tip] = FINGERS[f];
  const ext = dist3(lm[tip], lm[0], ar) / (dist3(lm[mcp], lm[0], ar) || 1e-6);
  const bend = bendDeg(lm[mcp], lm[pip], lm[dip], ar) + bendDeg(lm[pip], lm[dip], lm[tip], ar);
  if (ext >= 1.5 && bend <= 55) return 'straight';
  if (ext <= 1.15) return 'folded';
  if (ext >= 1.22 && ext <= 1.62 && bend >= 65) return 'half';
  return 'unclear';
}

function states(lm: HandLm, ar: number) {
  return {
    index: fingerState(lm, 'index', ar),
    middle: fingerState(lm, 'middle', ar),
    ring: fingerState(lm, 'ring', ar),
    pinky: fingerState(lm, 'pinky', ar),
  };
}

/** ✌️ V: 검지·중지 폄 + 약지·새끼 안 폄 (중지가 '폄'이어야 함 → 검지만 펴기와 구분) */
export function isPeace(lm: HandLm, ar: number) {
  const s = states(lm, ar);
  return s.index === 'straight' && s.middle === 'straight' && s.ring !== 'straight' && s.pinky !== 'straight';
}

/** ☝️ 검지 하나만: 검지 폄 + 중지·약지는 확실히 굽힘/접힘 (중지가 'unclear'면 V도 검지도 아님) */
export function isIndexOnly(lm: HandLm, ar: number) {
  const s = states(lm, ar);
  const bent = (x: FingerState) => x === 'folded' || x === 'half';
  return s.index === 'straight' && bent(s.middle) && bent(s.ring) && s.pinky !== 'straight';
}

/** 🖐️ 네 손가락 모두 폄 */
export function isOpenHand(lm: HandLm, ar: number) {
  const s = states(lm, ar);
  return s.index === 'straight' && s.middle === 'straight' && s.ring === 'straight' && s.pinky === 'straight';
}

/**
 * 손이 위를 향해 세워져 있는지(손바닥을 화면에 보여 주는 자세).
 * 손목→중지 뿌리 방향이 화면 위쪽에서 35° 이내이고, 카메라 쪽으로 눕혀져 있지 않아야 한다.
 */
function isUpright(lm: HandLm, ar: number) {
  const dx = (lm[9].x - lm[0].x) * ar;
  const dy = lm[9].y - lm[0].y;
  const len2 = Math.hypot(dx, dy);
  if (!len2) return false;
  const angleFromUp = (Math.acos(Math.max(-1, Math.min(1, -dy / len2))) * 180) / Math.PI;
  const foreshortened = len2 / handSize(lm, ar) < 0.8;
  return angleFromUp < 35 && !foreshortened;
}

/** 🙌 손바닥을 화면에 보여 주며 쫙 편 손(손가락이 위로) */
export function isUprightOpen(lm: HandLm, ar: number) {
  return isOpenHand(lm, ar) && isUpright(lm, ar);
}

/** 🤲 손바닥을 위로 펼친 손(손이 눕혀져 있음) – isUprightOpen과 정확히 반대 */
export function isPalmUpOpen(lm: HandLm, ar: number) {
  return isOpenHand(lm, ar) && !isUpright(lm, ar);
}

/** ✊ 주먹: 네 손가락 모두 접힘 */
export function isFist(lm: HandLm, ar: number) {
  const s = states(lm, ar);
  return s.index === 'folded' && s.middle === 'folded' && s.ring === 'folded' && s.pinky === 'folded';
}

/** 🫶 양손 하트: 두 검지 끝·두 엄지 끝이 맞닿고 중지·약지는 안 폄 */
export function isHeart(hands: HandLm[], ar: number) {
  if (hands.length < 2) return false;
  const [a, b] = hands;
  const hs = (handSize(a, ar) + handSize(b, ar)) / 2;
  const idx = dist3(a[8], b[8], ar) / hs;
  const thumb = dist3(a[4], b[4], ar) / hs;
  const notOpen = (lm: HandLm) =>
    fingerState(lm, 'middle', ar) !== 'straight' && fingerState(lm, 'ring', ar) !== 'straight';
  return idx < 0.8 && thumb < 0.8 && notOpen(a) && notOpen(b);
}

/** 손바닥 중심(정규화 좌표) */
export function palmCenter(lm: HandLm): Pt {
  const ids = [0, 5, 9, 13, 17];
  let x = 0, y = 0;
  for (const i of ids) { x += lm[i].x; y += lm[i].y; }
  return { x: x / ids.length, y: y / ids.length };
}

/**
 * 🤲 양손 꽃받침: 두 손이 턱 아래(턱~가슴 높이)에서 서로 가깝게 모여 있고,
 * 손가락이 주먹처럼 접혀 있지 않음. (하트·V는 호출하는 쪽에서 먼저 걸러낸다)
 */
export function isFlowerCup(hands: HandLm[], faceLms: Pt[] | undefined, ar: number) {
  if (hands.length < 2 || !faceLms) return false;
  const chin = faceLms[152];
  const forehead = faceLms[10];
  const faceH = Math.abs(chin.y - forehead.y) || 0.2;
  const [a, b] = hands;
  const pa = palmCenter(a);
  const pb = palmCenter(b);
  const below = (p: Pt) => p.y > chin.y - faceH * 0.15 && p.y < chin.y + faceH * 1.3;
  const nearX = (p: Pt) => Math.abs(p.x - chin.x) * ar < faceH * 1.3;
  const hs = (handSize(a, ar) + handSize(b, ar)) / 2;
  const together = dist3(pa, pb, ar) / hs < 2.6;
  const notFist = (lm: HandLm) =>
    (['index', 'middle', 'ring', 'pinky'] as const).filter((f) => fingerState(lm, f, ar) !== 'folded').length >= 3;
  return below(pa) && below(pb) && nearX(pa) && nearX(pb) && together && notFist(a) && notFist(b);
}

/** 손 크기를 캔버스 픽셀로 */
export function handSizePx(lm: HandLm, toCanvas: StageView['toCanvas']) {
  const a = toCanvas(lm[0]);
  const b = toCanvas(lm[9]);
  return Math.hypot(a.x - b.x, a.y - b.y) || 40;
}

/** 현재 테이크(1~4). 4컷을 모두 찍은 뒤엔 5 */
export const takeOf = (shotsTaken: number) => shotsTaken + 1;
