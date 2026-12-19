/**
 * DecorateStudio – 네 컷 촬영이 끝난 뒤 사진을 꾸미는 화면 (네 계절 모든 테마 공통).
 *
 *  - 왼쪽(세로 휴대폰에선 위): 꾸미는 중인 네 컷 미리보기 (인쇄 해상도 캔버스, 고르는 즉시 반영)
 *  - 오른쪽(세로 휴대폰에선 아래 탭): 사진 효과 · 프레임(단색/패턴) · 문구
 *    (프레임 규격 A/B는 촬영 전에 고른 것을 그대로 쓴다)
 *  - '결정' → 최종본 크게 보기 + 저장 · 프린트 · 다시 꾸미기
 * 미리보기 캔버스를 그대로 이미지로 바꾸므로 저장·프린트 결과가 미리보기와 같다.
 * 사진은 서버로 보내지 않고 브라우저 안에서만 만든다.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, Home, Printer, RefreshCcw, Shuffle, Sparkles, WandSparkles } from 'lucide-react';
import type { FrameConfig } from '../App';
import type { Season } from './SeasonSelect';
import { getSeasonMessages, getThemeName, getThemeTitle } from '../config/seasonMessages';
import type { AnyTheme } from '../config/seasonMessages';
import {
  PHOTO_EFFECTS, SOLID_FRAMES, PATTERN_FRAMES, SEASON_DEFAULT_SOLID,
  loadImage, prepareCells, composeFrame, luminanceOfPatternStrip,
} from '../utils/decorate';
import type { FrameType, PhotoEffect } from '../utils/decorate';
import { printImage } from '../utils/printImage';
import './DecorateStudio.css';

interface DecorateStudioProps {
  images: string[];
  frameConfig: FrameConfig;
  season: Season;
  theme: AnyTheme | null;
  onRetake: () => void;
  onHome: () => void;
  setFinalImage: (u: string) => void;
}

type FrameChoice = { kind: 'solid'; id: string } | { kind: 'pattern'; id: string };
type Tab = 'effect' | 'frame' | 'message';

const PAGE = 5;
const MAX_CHARS = 22;
const charCount = (s: string) => Array.from(s).length;

function pickMessage(list: string[], prev: number) {
  if (list.length <= 1) return 0;
  let i = Math.floor(Math.random() * list.length);
  if (i === prev) i = (i + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
  return i;
}

export default function DecorateStudio({ images, frameConfig, season, theme, onRetake, onHome, setFinalImage }: DecorateStudioProps) {
  const messages = useMemo(() => getSeasonMessages(season, theme), [season, theme]);
  const title = getThemeTitle(season, theme);
  const themeName = getThemeName(season, theme);

  const [photos, setPhotos] = useState<HTMLImageElement[] | null>(null);
  const [effect, setEffect] = useState<PhotoEffect>('original');
  // 규격(A/B)은 촬영 전에만 고르고, 꾸미기에서는 바꾸지 않는다
  const frameType: FrameType = frameConfig.type;
  const [frame, setFrame] = useState<FrameChoice>({ kind: 'solid', id: SEASON_DEFAULT_SOLID[season] });
  const [solidPage, setSolidPage] = useState(() =>
    Math.floor(SOLID_FRAMES.findIndex((f) => f.id === SEASON_DEFAULT_SOLID[season]) / PAGE),
  );
  const [patternPage, setPatternPage] = useState(0);
  const [patterns, setPatterns] = useState<Record<string, { img: HTMLImageElement; luminance: number }>>({});
  const [loadingPattern, setLoadingPattern] = useState<string | null>(null);
  const [msgIdx, setMsgIdx] = useState(() => pickMessage(messages, -1));
  const [message, setMessage] = useState(() => messages[msgIdx] ?? '');
  const [tab, setTab] = useState<Tab>('effect');
  const [finalUrl, setFinalUrl] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 촬영한 네 장 불러오기
  useEffect(() => {
    let alive = true;
    Promise.all(images.map(loadImage)).then((imgs) => { if (alive) setPhotos(imgs); }).catch(() => {});
    return () => { alive = false; };
  }, [images]);

  // 효과·규격이 바뀔 때만 사진 칸을 다시 만든다 (문구 입력 중에는 재사용)
  const cells = useMemo(() => (photos ? prepareCells(photos, frameType, effect) : null), [photos, frameType, effect]);

  const background = useMemo(() => {
    if (frame.kind === 'solid') {
      return { kind: 'solid' as const, color: SOLID_FRAMES.find((f) => f.id === frame.id)?.color ?? '#FFFFFF' };
    }
    const p = patterns[frame.id];
    return p ? { kind: 'pattern' as const, img: p.img, luminance: p.luminance } : null;
  }, [frame, patterns]);

  // 미리보기 다시 그리기
  useEffect(() => {
    if (!canvasRef.current || !cells || !background) return;
    composeFrame(canvasRef.current, { type: frameType, cells, background, message, title });
  }, [cells, background, frameType, message, title]);

  const choosePattern = (id: string) => {
    setFrame({ kind: 'pattern', id });
    if (patterns[id]) return;
    const pf = PATTERN_FRAMES.find((p) => p.id === id);
    if (!pf) return;
    setLoadingPattern(id);
    loadImage(pf.full)
      .then((img) => {
        setPatterns((prev) => ({ ...prev, [id]: { img, luminance: luminanceOfPatternStrip(img) } }));
      })
      .catch(() => setFrame({ kind: 'solid', id: SEASON_DEFAULT_SOLID[season] }))
      .finally(() => setLoadingPattern((cur) => (cur === id ? null : cur)));
  };

  const onMessageChange = (v: string) => {
    // 직접 쓸 때는 22자까지. (랜덤 문구가 더 길면 지우는 것은 자유롭게)
    if (charCount(v) > MAX_CHARS && charCount(v) > charCount(message)) return;
    setMessage(v);
  };

  const randomMessage = () => {
    const i = pickMessage(messages, msgIdx);
    setMsgIdx(i);
    setMessage(messages[i]);
  };

  const ready = !!cells && !!background && !loadingPattern;

  const decide = () => {
    if (!ready || !canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    setFinalUrl(url);
    setFinalImage(url);
  };

  const download = () => {
    if (!finalUrl) return;
    const a = document.createElement('a');
    a.href = finalUrl;
    a.download = `${season}-${theme ?? 'cherry'}-${Date.now()}.png`;
    a.click();
  };

  const solidSlice = SOLID_FRAMES.slice(solidPage * PAGE, solidPage * PAGE + PAGE);
  const patternSlice = PATTERN_FRAMES.slice(patternPage * PAGE, patternPage * PAGE + PAGE);
  const solidPages = Math.ceil(SOLID_FRAMES.length / PAGE);
  const patternPages = Math.ceil(PATTERN_FRAMES.length / PAGE);
  const count = charCount(message);

  return (
    <div className={`deco-screen deco-${season} fade-in`}>
      {/* ── 미리보기 ── */}
      <div className="deco-preview">
        <canvas
          ref={canvasRef}
          className={`deco-canvas ${frameType === 'A' ? 'is-a' : 'is-b'}`}
          width={frameType === 'A' ? 600 : 1200}
          height={1800}
          aria-label="꾸미고 있는 네 컷 미리보기"
        />
        {!cells && <div className="deco-loading">사진 불러오는 중...</div>}
      </div>

      {/* ── 꾸미기 영역 ── */}
      <div className="deco-panel">
        <div className="deco-head">
          <button className="deco-icon-btn" onClick={onHome} aria-label="처음 화면으로"><Home size={22} /></button>
          <h2 className="deco-title"><Sparkles size={20} /> 사진 꾸미기</h2>
          <button className="deco-retake-btn" onClick={onRetake}><RefreshCcw size={18} /> 다시 찍기</button>
        </div>

        <div className="deco-tabs" role="tablist">
          {([['effect', '사진 효과'], ['frame', '프레임'], ['message', '문구']] as const).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`deco-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >{label}</button>
          ))}
        </div>

        <div className="deco-sections">
          {/* 1) 사진 효과 */}
          <section className={`deco-section ${tab === 'effect' ? 'is-active' : ''}`}>
            <h3 className="deco-label">사진 효과</h3>
            <div className="deco-effects">
              {PHOTO_EFFECTS.map((e) => (
                <button
                  key={e.id}
                  className={`deco-chip ${effect === e.id ? 'active' : ''}`}
                  aria-pressed={effect === e.id}
                  onClick={() => setEffect(e.id)}
                >{e.label}</button>
              ))}
            </div>
          </section>

          {/* 2) 프레임 */}
          <section className={`deco-section ${tab === 'frame' ? 'is-active' : ''}`}>
            <h3 className="deco-label">프레임</h3>

            <div className="deco-row-label">기본 프레임</div>
            <div className="deco-row">
              <button className="deco-arrow" aria-label="이전 색" disabled={solidPage === 0} onClick={() => setSolidPage((p) => p - 1)}><ChevronLeft size={22} /></button>
              <div className="deco-swatches">
                {solidSlice.map((f) => (
                  <button
                    key={f.id}
                    className={`deco-swatch ${frame.kind === 'solid' && frame.id === f.id ? 'active' : ''}`}
                    style={{ background: f.color }}
                    title={f.name}
                    aria-label={f.name}
                    aria-pressed={frame.kind === 'solid' && frame.id === f.id}
                    onClick={() => setFrame({ kind: 'solid', id: f.id })}
                  />
                ))}
              </div>
              <button className="deco-arrow" aria-label="다음 색" disabled={solidPage >= solidPages - 1} onClick={() => setSolidPage((p) => p + 1)}><ChevronRight size={22} /></button>
            </div>

            <div className="deco-row-label">패턴 프레임</div>
            <div className="deco-row">
              <button className="deco-arrow" aria-label="이전 패턴" disabled={patternPage === 0} onClick={() => setPatternPage((p) => p - 1)}><ChevronLeft size={22} /></button>
              <div className="deco-swatches">
                {patternSlice.map((p) => (
                  <button
                    key={p.id}
                    className={`deco-swatch pattern ${frame.kind === 'pattern' && frame.id === p.id ? 'active' : ''} ${loadingPattern === p.id ? 'loading' : ''}`}
                    title={p.name}
                    aria-label={p.name}
                    aria-pressed={frame.kind === 'pattern' && frame.id === p.id}
                    onClick={() => choosePattern(p.id)}
                  >
                    <img src={p.thumb} alt="" loading="lazy" draggable={false} />
                  </button>
                ))}
              </div>
              <button className="deco-arrow" aria-label="다음 패턴" disabled={patternPage >= patternPages - 1} onClick={() => setPatternPage((p) => p + 1)}><ChevronRight size={22} /></button>
            </div>
          </section>

          {/* 3) 문구 */}
          <section className={`deco-section ${tab === 'message' ? 'is-active' : ''}`}>
            <h3 className="deco-label">문구</h3>
            <div className="deco-message-row">
              <div className="deco-input-wrap">
                <input
                  className="deco-input"
                  type="text"
                  value={message}
                  onChange={(e) => onMessageChange(e.target.value)}
                  placeholder="프레임에 넣을 문구 (22자 이내)"
                  aria-label="문구"
                />
                <span className={`deco-count ${count > MAX_CHARS ? 'over' : ''}`}>{count}/{MAX_CHARS}</span>
              </div>
              <button className="deco-random-btn" onClick={randomMessage}><Shuffle size={18} /> 랜덤</button>
            </div>
          </section>
        </div>

        <button className="deco-decide-btn" onClick={decide} disabled={!ready}>
          <WandSparkles size={24} /> {loadingPattern ? '패턴 불러오는 중...' : '결정'}
        </button>
      </div>

      {/* ── 최종본 ── */}
      {finalUrl && (
        <div className="deco-final-overlay fade-in" role="dialog" aria-label="최종 네 컷">
          <div className="deco-final">
            <h2 className="deco-final-title">짠! {themeName} 완성!</h2>
            <img className={`deco-final-img ${frameType === 'A' ? 'is-a' : 'is-b'}`} src={finalUrl} alt="최종 네 컷" />
            <div className="deco-final-actions">
              <button className="btn-primary deco-final-btn" onClick={download}><Download size={20} /> 저장</button>
              <button className="btn-primary deco-final-btn print" onClick={() => printImage(finalUrl)}><Printer size={20} /> 프린트</button>
              <button className="btn-secondary deco-final-btn" onClick={() => setFinalUrl(null)}><RefreshCcw size={20} /> 다시 꾸미기</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
