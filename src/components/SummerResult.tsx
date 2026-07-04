/**
 * SummerResult – assembles the final collage canvas for summer themes.
 * Same logic as Result.tsx but with theme-specific colors and messages.
 */
import { useEffect, useRef, useState } from 'react';
import { Download, RefreshCcw, Printer, Home } from 'lucide-react';
import type { FrameConfig } from '../App';
import type { SummerTheme } from './SummerThemeSelect';
import { printImage } from '../utils/printImage';
import { drawFrameMessage, drawFrameDate } from '../utils/frameText';
import './Result.css';
import './SummerScreens.css';

// ── Theme-specific messages (10 per theme) ──────────────────────────────────
const MESSAGES: Record<SummerTheme, string[]> = {
  ocean: [
    '바다처럼 넓은 꿈을\n마음껏 펼쳐봐! 🐚',
    '깊은 바다에도 빛은\n반드시 닿는단다. 🌊',
    '파도가 두렵지 않은 건\n돌아올 바다를 믿기 때문이야. 🌊',
    '너의 용기는 바다보다\n더 깊고 넓어. 🐋',
    '조개 속 진주처럼\n너도 빛날 시간이 올 거야. 🦪',
    '물 흐르듯 자연스럽게,\n네 속도로 가면 돼. 🐟',
    '바다가 모든 강을 품듯\n너도 모든 걸 품을 수 있어. 🌊',
    '출렁이는 파도 위에서도\n균형을 잡는 게 성장이야. 🏄',
    '작은 물방울이 모여\n바다가 되듯, 네 노력도 그래. 💧',
    '오늘 네가 흘린 땀방울이\n내일의 바다가 될 거야. 🌊',
  ],
  watermelon: [
    '달콤한 여름 한 입!\n네가 제일 시원해 🍉',
    '씨앗 하나도 심으면\n수박이 되듯, 꿈도 그래. 🌱',
    '빨갛게 익은 수박처럼\n너의 열정도 무르익고 있어. 🍉',
    '한 입 베어 물면 행복해지는\n너는 수박 같은 사람이야. 😋',
    '여름의 단맛은 기다림 끝에\n찾아오는 거야, 네 노력처럼. 🍉',
    '시원한 수박 한 조각처럼\n네 웃음이 교실을 시원하게 해. 😄',
    '씨앗을 뱉어내도 괜찮아,\n다시 한 입 베어 물면 돼. 🌱',
    '초록 껍질 안의 빨간 속살처럼\n네 안에도 달콤함이 가득해. 🍉',
    '수박은 두드려봐야 알 듯이\n도전해봐야 네 힘을 알 수 있어. 💪',
    '오늘 하루도 수박처럼\n달콤하게 마무리하자! 🍉',
  ],
  firefly: [
    '너의 반짝임은 밤하늘\n별보다 빛나! ✨',
    '어둠 속에서도 빛나는 건\n작은 존재의 큰 용기란다. 🌟',
    '별빛처럼 네 빛은\n누군가의 길을 밝히고 있어. 💫',
    '밤이 깊을수록 별은\n더 밝게 빛나는 법이야. 🌙',
    '작은 빛 하나가 어둠을\n이기는 걸 넌 증명하고 있어. ✨',
    '네가 빛나는 건\n노력의 온도가 높기 때문이야. ⭐',
    '별은 절대 자기 빛을\n숨기지 않아. 너도 그래야 해. 🌟',
    '여름 밤의 별처럼\n조용히, 하지만 확실하게 빛나. ✨',
    '어두운 밤도 네가 있으면\n충분히 아름다워져. 🌙',
    '한 점의 빛이\n온 세상을 바꿀 수 있단다. 💫',
  ],
  waterballoon: [
    '시원하게 터뜨려!\n여름은 네 거야 💦',
    '물풍선처럼 터져도 괜찮아,\n그 시원함이 성장이야. 🎈',
    '두려워 말고 던져봐,\n맞아도 시원하잖아! 💧',
    '물풍선은 터져야 시원하듯\n실패해야 배울 수 있어. 🎈',
    '네가 던진 물풍선처럼\n네 용기도 세상을 시원하게 해. 💦',
    '비 맞은 후 무지개가 뜨듯\n어려움 뒤엔 좋은 일이 와. 🌈',
    '물 한 방울도 모이면\n풍선이 되듯, 작은 것도 소중해. 💧',
    '펑! 하고 터지는 순간이\n가장 재미있는 법이야. 🎈',
    '시원한 물줄기처럼\n네 꿈도 시원하게 쏘아 올려! 💦',
    '여름비 맞고 뛰어다니듯\n실수도 즐겁게 받아들이자! 🌈',
  ],
};

// Theme-specific frame gradient colors
const FRAME_COLORS: Record<SummerTheme, [string, string, string]> = {
  ocean: ['#A0D8EF', '#4FACC8', '#A0D8EF'],
  watermelon: ['#FFCFCF', '#FF7B7B', '#FFCFCF'],
  firefly: ['#1A1A3E', '#2D2D5E', '#1A1A3E'],
  waterballoon: ['#B8E0FF', '#64B5F6', '#B8E0FF'],
};

const TEXT_STRIP_COLORS: Record<SummerTheme, [string, string]> = {
  ocean: ['rgba(0,150,200,0.85)', 'rgba(0,120,170,0.98)'],
  watermelon: ['rgba(255,100,100,0.85)', 'rgba(220,60,60,0.98)'],
  firefly: ['rgba(50,50,100,0.9)', 'rgba(30,30,70,0.98)'],
  waterballoon: ['rgba(100,180,255,0.85)', 'rgba(60,140,220,0.98)'],
};

// Message fill color per theme — chosen to stay readable on the strip color.
const TEXT_FILL: Record<SummerTheme, string> = {
  ocean: '#FFFFFF',
  watermelon: '#FFFFFF',
  firefly: '#FFE14D',
  waterballoon: '#FFFFFF',
};

const THEME_TITLES: Record<SummerTheme, string> = {
  ocean: '🐠 바다 속 네컷',
  watermelon: '🍉 수박 파티 네컷',
  firefly: '✨ 별빛 네컷',
  waterballoon: '🏖️ 물풍선 대전 네컷',
};

interface SummerResultProps {
  images: string[];
  frameConfig: FrameConfig;
  theme: SummerTheme;
  onBack: () => void;
  onHome: () => void;
  finalImage: string | null;
  setFinalImage: (u: string) => void;
}

export default function SummerResult({ images, frameConfig, theme, onBack, onHome, finalImage, setFinalImage }: SummerResultProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [loading, setLoading] = useState(true);
  const isA = frameConfig.type === 'A';

  useEffect(() => {
    if (images.length === 0 || !canvasRef.current) return;
    const msgs = MESSAGES[theme];
    const msg = msgs[Math.floor(Math.random() * msgs.length)];
    buildSummerFrame(canvasRef.current, images, isA, msg, theme).then((url) => {
      setFinalImage(url);
      setLoading(false);
    });
  }, [images, isA, setFinalImage, theme]);

  const download = () => {
    if (!finalImage) return;
    const a = document.createElement('a');
    a.href = finalImage;
    a.download = `summer-${theme}-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className={`result-screen screen-layout fade-in summer-result-${theme}`}>
      <button className="home-btn" onClick={onHome} aria-label="처음 화면으로">
        <Home size={24} />
      </button>
      <h2 className="title-text result-title">짠! {THEME_TITLES[theme]} 완성!</h2>
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      <div className={`preview-wrap ${isA ? 'type-a' : 'type-b'}`}>
        {loading ? (
          <p className="loading-text">🌊 프레임 합성 중...</p>
        ) : (
          <img src={finalImage!} alt="여름 네컷" className="result-img" />
        )}
      </div>

      <div className="action-buttons">
        <button className="btn-secondary" onClick={onBack}>
          <RefreshCcw size={18} /> 다시 찍기
        </button>
        <button className="btn-primary" onClick={download} disabled={loading}>
          <Download size={18} /> 저장하기
        </button>
        <button className="btn-primary btn-print" onClick={() => printImage(finalImage)} disabled={loading}>
          <Printer size={18} /> 프린트하기
        </button>
      </div>
    </div>
  );
}

// ── Canvas assembly ──────────────────────────────────────────────────────────
async function buildSummerFrame(
  canvas: HTMLCanvasElement,
  srcs: string[],
  isA: boolean,
  msg: string,
  theme: SummerTheme,
) {
  const ctx = canvas.getContext('2d')!;
  const PAD = 14;
  const TEXT = 90;

  let CANVAS_W: number, CANVAS_H: number,
    CELL_W: number, CELL_H: number,
    COLS: number, ROWS: number;

  if (isA) {
    CANVAS_W = 600; CANVAS_H = 1800;
    COLS = 1; ROWS = 4;
    CELL_W = CANVAS_W - PAD * 2;
    CELL_H = Math.floor((CANVAS_H - TEXT - PAD * (ROWS + 1)) / ROWS);
  } else {
    CANVAS_W = 1200; CANVAS_H = 1800;
    COLS = 2; ROWS = 2;
    CELL_W = Math.floor((CANVAS_W - PAD * (COLS + 1)) / COLS);
    CELL_H = Math.floor((CANVAS_H - TEXT - PAD * (ROWS + 1)) / ROWS);
  }

  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  // Background
  const colors = FRAME_COLORS[theme];
  const grad = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  grad.addColorStop(0, colors[0]);
  grad.addColorStop(0.5, colors[1]);
  grad.addColorStop(1, colors[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Load images
  const imgs = await Promise.all(
    srcs.map((src) =>
      new Promise<HTMLImageElement>((res) => {
        const i = new Image();
        i.src = src;
        i.onload = () => res(i);
      })
    )
  );

  // Draw photo cells
  imgs.forEach((img, idx) => {
    if (!img) return;
    const col = idx % COLS;
    const row = Math.floor(idx / COLS);
    const x = PAD + col * (CELL_W + PAD);
    const y = PAD + row * (CELL_H + PAD);

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x, y, CELL_W, CELL_H);
    ctx.restore();

    const iAR = img.width / img.height;
    const cAR = CELL_W / CELL_H;
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (iAR > cAR) { sw = img.height * cAR; sx = (img.width - sw) / 2; }
    else { sh = img.width / cAR; sy = (img.height - sh) / 2; }

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, CELL_W, CELL_H);
    ctx.clip();
    ctx.drawImage(img, sx, sy, sw, sh, x, y, CELL_W, CELL_H);
    ctx.restore();
  });

  // Text strip
  const stripY = CANVAS_H - TEXT;
  const stripColors = TEXT_STRIP_COLORS[theme];
  const tGrad = ctx.createLinearGradient(0, stripY, 0, CANVAS_H);
  tGrad.addColorStop(0, stripColors[0]);
  tGrad.addColorStop(1, stripColors[1]);
  ctx.fillStyle = tGrad;
  ctx.fillRect(0, stripY, CANVAS_W, TEXT);

  // Message: vertical frame (A) = 2 lines, horizontal frame (B) = 1 line
  const rawLines = msg.split('\n').map((l) => l.trim());
  const lines = isA ? rawLines : [rawLines.join(' ')];
  drawFrameMessage(ctx, lines, CANVAS_W, stripY, TEXT, isA, PAD, TEXT_FILL[theme]);

  // Capture date (bottom-right, small)
  drawFrameDate(ctx, CANVAS_W, CANVAS_H, isA);

  return canvas.toDataURL('image/png', 0.95);
}
