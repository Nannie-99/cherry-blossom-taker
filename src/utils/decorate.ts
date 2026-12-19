/**
 * decorate – 꾸미기 화면의 네 컷 합성 도구.
 *
 * 미리보기 캔버스를 인쇄 해상도(A형 600×1800, B형 1200×1800) 그대로 그리고,
 * '결정'하면 그 캔버스를 그대로 이미지로 바꾸므로 미리보기 = 저장 = 프린트 결과가 같다.
 * 모든 처리는 브라우저 안(캔버스)에서만 이뤄진다.
 */

export type FrameType = 'A' | 'B';
export type PhotoEffect = 'original' | 'soft' | 'mono' | 'flip';

export const PHOTO_EFFECTS: { id: PhotoEffect; label: string }[] = [
  { id: 'original', label: '원본' },
  { id: 'soft', label: '보정' },
  { id: 'mono', label: '흑백' },
  { id: 'flip', label: '반전' },
];

export interface SolidFrame { id: string; name: string; color: string }
export const SOLID_FRAMES: SolidFrame[] = [
  { id: 'white', name: '화이트', color: '#FFFFFF' },
  { id: 'black', name: '블랙', color: '#1C1C1E' },
  { id: 'cream', name: '크림', color: '#FFF3D6' },
  { id: 'pink', name: '벚꽃 핑크', color: '#FFC6D5' },
  { id: 'coral', name: '코랄', color: '#FF8A78' },
  { id: 'maple', name: '단풍 주황', color: '#EE7A2F' },
  { id: 'mint', name: '민트', color: '#9EE5CC' },
  { id: 'sky', name: '하늘', color: '#A8D6FF' },
  { id: 'lavender', name: '라벤더', color: '#C8B5F0' },
  { id: 'navy', name: '네이비', color: '#1E2A55' },
];

export const SEASON_DEFAULT_SOLID: Record<'spring' | 'summer' | 'autumn' | 'winter', string> = {
  spring: 'pink',
  summer: 'sky',
  autumn: 'maple',
  winter: 'white',
};

// 패턴 프레임: 원본(1414×2000, 2~7MB)이 아니라 미리 만들어 둔 사본만 쓴다 (npm run frames).
// 주소만 묶이고 실제 그림은 화면에 보이거나 고를 때 처음 내려받는다.
const fullUrls = import.meta.glob('../assets/Frame/full/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const thumbUrls = import.meta.glob('../assets/Frame/thumb/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export interface PatternFrame { id: string; name: string; thumb: string; full: string }
export const PATTERN_FRAMES: PatternFrame[] = Object.keys(fullUrls)
  .map((path) => {
    const id = path.split('/').pop()!.replace('.jpg', '');
    const thumb = Object.entries(thumbUrls).find(([p]) => p.endsWith(`/${id}.jpg`))?.[1] ?? '';
    return { id, name: `패턴 ${id.slice(1)}`, thumb, full: fullUrls[path] };
  })
  .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));

// ─── 규격 ────────────────────────────────────────────────────────────────────
const PAD = 14;
const TEXT = 118;

export function layoutOf(type: FrameType) {
  const isA = type === 'A';
  const W = isA ? 600 : 1200;
  const H = 1800;
  const cols = isA ? 1 : 2;
  const rows = isA ? 4 : 2;
  const cellW = Math.floor((W - PAD * (cols + 1)) / cols);
  const cellH = Math.floor((H - TEXT - PAD * (rows + 1)) / rows);
  return { isA, W, H, cols, rows, cellW, cellH };
}

// ─── 이미지 불러오기 ─────────────────────────────────────────────────────────
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// ─── 사진 효과 ───────────────────────────────────────────────────────────────
function clamp255(v: number) {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/** 사진 한 장을 칸 크기에 맞춰 가운데 자르고 효과를 입힌 캔버스 */
function makeCell(img: HTMLImageElement, w: number, h: number, effect: PhotoEffect): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: effect === 'soft' || effect === 'mono' })!;

  const iAR = img.width / img.height;
  const cAR = w / h;
  let sx = 0, sy = 0, sw = img.width, sh = img.height;
  if (iAR > cAR) { sw = img.height * cAR; sx = (img.width - sw) / 2; }
  else { sh = img.width / cAR; sy = (img.height - sh) / 2; }

  ctx.save();
  if (effect === 'flip') {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  if (effect === 'mono' || effect === 'soft') {
    const data = ctx.getImageData(0, 0, w, h);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (effect === 'mono') {
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = clamp255((y - 128) * 1.08 + 128);
        d[i] = d[i + 1] = d[i + 2] = v;
      } else {
        // 살짝 밝게 + 대비를 조금 낮춰 부드럽게 + 아주 약간 따뜻하게
        d[i] = clamp255(((r * 1.06 + 12) - 128) * 0.9 + 128 + 3);
        d[i + 1] = clamp255(((g * 1.06 + 12) - 128) * 0.9 + 128);
        d[i + 2] = clamp255(((b * 1.06 + 12) - 128) * 0.9 + 128 - 2);
      }
    }
    ctx.putImageData(data, 0, 0);
  }

  if (effect === 'soft') {
    // 흐리게 줄였다 키운 사본을 '스크린'으로 살짝 겹쳐 뽀얀 느낌
    const small = document.createElement('canvas');
    small.width = Math.max(1, Math.round(w / 10));
    small.height = Math.max(1, Math.round(h / 10));
    const sctx = small.getContext('2d')!;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(c, 0, 0, small.width, small.height);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.22;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, w, h);
    ctx.restore();
  }
  return c;
}

/** 네 장 모두 칸 크기·효과에 맞춰 준비 (효과/규격이 바뀔 때만 다시 계산) */
export function prepareCells(photos: HTMLImageElement[], type: FrameType, effect: PhotoEffect): HTMLCanvasElement[] {
  const { cellW, cellH } = layoutOf(type);
  return photos.map((p) => makeCell(p, cellW, cellH, effect));
}

// ─── 글자 색 자동 선택 ───────────────────────────────────────────────────────
function luminanceOfHex(hex: string) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** 패턴 그림에서 글자가 들어갈 아래쪽 띠 부분의 평균 밝기 */
export function luminanceOfPatternStrip(img: HTMLImageElement): number {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  const stripH = img.height * (TEXT / 1800);
  ctx.drawImage(img, 0, img.height - stripH, img.width, stripH, 0, 0, 32, 32);
  const d = ctx.getImageData(0, 0, 32, 32).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return sum / (d.length / 4) / 255;
}

// ─── 합성 ────────────────────────────────────────────────────────────────────
export type FrameBackground =
  | { kind: 'solid'; color: string }
  | { kind: 'pattern'; img: HTMLImageElement; luminance: number };

const FONT_STACK = '"Jua", "Apple SD Gothic Neo", sans-serif';

function formatDate(d = new Date()) {
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}.`;
}

/** 글자를 최대 2줄로 나누고, 넘치면 글자 크기를 줄인다 */
function fitLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, size: number, minSize: number) {
  let fs = size;
  for (; fs >= minSize; fs -= 2) {
    ctx.font = `700 ${fs}px ${FONT_STACK}`;
    if (ctx.measureText(text).width <= maxW) return { lines: [text], fs };
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (ctx.measureText(next).width <= maxW || !cur) cur = next;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= 2 && lines.every((l) => ctx.measureText(l).width <= maxW)) return { lines, fs };
  }
  ctx.font = `700 ${minSize}px ${FONT_STACK}`;
  return { lines: [text], fs: minSize };
}

export function composeFrame(
  canvas: HTMLCanvasElement,
  opts: { type: FrameType; cells: HTMLCanvasElement[]; background: FrameBackground; message: string; title: string },
) {
  const { isA, W, H, cols, cellW, cellH } = layoutOf(opts.type);
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  // 1. 프레임 배경
  const bg = opts.background;
  if (bg.kind === 'solid') {
    ctx.fillStyle = bg.color;
    ctx.fillRect(0, 0, W, H);
  } else {
    const s = Math.max(W / bg.img.width, H / bg.img.height);
    const dw = bg.img.width * s, dh = bg.img.height * s;
    ctx.drawImage(bg.img, (W - dw) / 2, (H - dh) / 2, dw, dh);
  }

  // 2. 사진 칸
  opts.cells.forEach((cell, idx) => {
    const x = PAD + (idx % cols) * (cellW + PAD);
    const y = PAD + Math.floor(idx / cols) * (cellH + PAD);
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, cellW, cellH);
    ctx.restore();
    ctx.drawImage(cell, x, y, cellW, cellH);
  });

  // 3. 글자 색: 배경이 밝으면 어둡게, 어두우면 밝게
  const lum = bg.kind === 'solid' ? luminanceOfHex(bg.color) : bg.luminance;
  const dark = lum > 0.55;
  const ink = dark ? '#2A2420' : '#FFFFFF';
  const sub = dark ? 'rgba(42,36,32,0.75)' : 'rgba(255,255,255,0.88)';

  const stripY = H - TEXT;
  if (bg.kind === 'pattern') {
    // 패턴 위에서는 글자 뒤에 반투명 띠
    ctx.save();
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.72)' : 'rgba(20,16,14,0.5)';
    ctx.beginPath();
    ctx.roundRect(PAD, stripY + 6, W - PAD * 2, TEXT - 14, 14);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.shadowColor = dark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;

  // 문구 (가운데)
  const msg = opts.message.trim();
  const footerH = isA ? 26 : 32;
  const msgAreaH = TEXT - footerH - 10;
  if (msg) {
    const { lines, fs } = fitLines(ctx, msg, W - PAD * 2 - 28, isA ? 30 : 44, isA ? 16 : 22);
    ctx.font = `700 ${fs}px ${FONT_STACK}`;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    const lineH = fs * 1.22;
    const startY = stripY + 8 + msgAreaH / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((l, i) => ctx.fillText(l, W / 2, startY + i * lineH));
  }

  // 테마 이름(왼쪽) · 날짜(오른쪽)
  const footY = H - footerH / 2 - 8;
  ctx.font = `700 ${isA ? 15 : 20}px ${FONT_STACK}`;
  ctx.fillStyle = sub;
  ctx.textAlign = 'left';
  ctx.fillText(opts.title, PAD + 12, footY);
  ctx.textAlign = 'right';
  ctx.fillText(formatDate(), W - PAD - 12, footY);
  ctx.restore();
}
