import { useState, useRef, useEffect } from 'react';
import { Home, HelpCircle } from 'lucide-react';
import SeasonSelect from './components/SeasonSelect';
import type { Season } from './components/SeasonSelect';
import Intro from './components/Intro';
import FrameSelection from './components/FrameSelection';
import CameraCapture from './components/CameraCapture';
import Result from './components/Result';
import SummerThemeSelect from './components/SummerThemeSelect';
import type { SummerTheme } from './components/SummerThemeSelect';
import SummerIntro from './components/SummerIntro';
import SummerFrameSelection from './components/SummerFrameSelection';
import SummerCameraCapture from './components/SummerCameraCapture';
import SummerResult from './components/SummerResult';
import SiteModals, { ConfirmDialog } from './components/SiteModals';
import type { SiteModalType } from './components/SiteModals';
import { APP_VERSION } from './config/site';
import { Analytics } from "@vercel/analytics/react";
import './App.css';

export type ScreenState =
  | 'seasonSelect'
  | 'intro' | 'selection' | 'camera' | 'result'
  | 'summerTheme' | 'summerIntro' | 'summerSelection' | 'summerCamera' | 'summerResult';

export type FrameConfig = { type: 'A' | 'B'; cols: number; rows: number; totalShots: number };

function App() {
  const [screen, setScreen] = useState<ScreenState>('seasonSelect');
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);
  const [selectedFrame, setSelectedFrame] = useState<FrameConfig | null>(null);
  const [capturedImages, setCapturedImages] = useState<string[]>([]);
  const [finalImage, setFinalImage] = useState<string | null>(null);
  const [summerTheme, setSummerTheme] = useState<SummerTheme | null>(null);

  // 전역 헤더/푸터 모달 & 홈 이동 확인창 상태
  const [activeModal, setActiveModal] = useState<SiteModalType | null>(null);
  const [pendingHome, setPendingHome] = useState(false);

  // 결과 화면 도달 시, '피드백 보내기' 버튼을 가리키는 리뷰 유도 말풍선
  const [reviewNudge, setReviewNudge] = useState<
    { center: number; bottom: number; width: number; arrowLeft: number } | null
  >(null);
  const feedbackBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (screen !== 'result' && screen !== 'summerResult') return;

    // 말풍선 본체는 화면 안으로 위치를 제한하고, 화살표만 버튼을 가리키게 계산
    const compute = () => {
      const btn = feedbackBtnRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const buttonCenterX = rect.left + rect.width / 2;
      const vw = window.innerWidth;
      const margin = 12;
      const width = Math.min(280, vw - margin * 2);
      const half = width / 2;
      const center = Math.min(Math.max(buttonCenterX, margin + half), vw - margin - half);
      const arrowLeft = Math.min(Math.max(buttonCenterX - (center - half), 18), width - 18);
      const bottom = window.innerHeight - rect.top + 12;
      setReviewNudge({ center, bottom, width, arrowLeft });
    };

    compute();
    window.addEventListener('resize', compute);
    const timer = setTimeout(() => setReviewNudge(null), 5000);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', compute);
    };
  }, [screen]);

  // 촬영 결과가 사라질 수 있는 화면 (홈 이동 시 확인창을 띄운다)
  const inProgressScreens: ScreenState[] = ['camera', 'summerCamera', 'result', 'summerResult'];

  const goHome = () => {
    setPendingHome(false);
    setScreen('seasonSelect');
  };

  const requestHome = () => {
    if (inProgressScreens.includes(screen)) {
      setPendingHome(true);
    } else {
      goHome();
    }
  };

  // 피드백에 기록할 "어느 화면에서 보냈는지" 라벨
  const themeLabels: Record<SummerTheme, string> = {
    ocean: '바다 속',
    watermelon: '수박 파티',
    firefly: '별빛',
    waterballoon: '물풍선 대전',
  };
  const screenLabel =
    selectedSeason === 'summer'
      ? summerTheme
        ? `여름 · ${themeLabels[summerTheme]}`
        : '여름'
      : selectedSeason === 'spring'
      ? '봄 · 벚꽃'
      : '메인 화면';

  // 전역 홈 버튼: 랜딩과, 자체 홈 버튼이 이미 있는 결과 화면에서는 숨긴다
  const showGlobalHome =
    screen !== 'seasonSelect' && screen !== 'result' && screen !== 'summerResult';

  const handleSeasonSelect = (season: Season) => {
    setSelectedSeason(season);
    if (season === 'spring') {
      setScreen('intro');
    } else if (season === 'summer') {
      setScreen('summerTheme');
    }
  };

  const handleSummerThemeSelect = (theme: SummerTheme) => {
    setSummerTheme(theme);
    setScreen('summerIntro');
  };

  const handleFrameSelect = (frame: FrameConfig) => {
    setSelectedFrame(frame);
    if (selectedSeason === 'summer') {
      setScreen('summerCamera');
    } else {
      setScreen('camera');
    }
  };

  const handleCaptureComplete = (images: string[]) => {
    setCapturedImages(images);
    if (selectedSeason === 'summer') {
      setScreen('summerResult');
    } else {
      setScreen('result');
    }
  };

  return (
    <div className="app-container">
      {/* ── Season Select ── */}
      {screen === 'seasonSelect' && (
        <SeasonSelect onSelect={handleSeasonSelect} />
      )}

      {/* ── Spring Flow ── */}
      {screen === 'intro' && (
        <Intro onNext={() => setScreen('selection')} onBack={() => setScreen('seasonSelect')} />
      )}
      {screen === 'selection' && (
        <FrameSelection onSelect={handleFrameSelect} onBack={() => setScreen('intro')} />
      )}
      {screen === 'camera' && selectedFrame && (
        <CameraCapture
          frameConfig={selectedFrame}
          onComplete={handleCaptureComplete}
          onBack={() => setScreen('selection')}
        />
      )}
      {screen === 'result' && selectedFrame && (
        <Result
          images={capturedImages}
          frameConfig={selectedFrame}
          onBack={() => setScreen('camera')}
          onHome={requestHome}
          finalImage={finalImage}
          setFinalImage={setFinalImage}
        />
      )}

      {/* ── Summer Flow ── */}
      {screen === 'summerTheme' && (
        <SummerThemeSelect onSelect={handleSummerThemeSelect} onBack={() => setScreen('seasonSelect')} />
      )}
      {screen === 'summerIntro' && summerTheme && (
        <SummerIntro
          theme={summerTheme}
          onNext={() => setScreen('summerSelection')}
          onBack={() => setScreen('summerTheme')}
        />
      )}
      {screen === 'summerSelection' && summerTheme && (
        <SummerFrameSelection theme={summerTheme} onSelect={handleFrameSelect} onBack={() => setScreen('summerIntro')} />
      )}
      {screen === 'summerCamera' && selectedFrame && summerTheme && (
        <SummerCameraCapture
          frameConfig={selectedFrame}
          theme={summerTheme}
          onComplete={handleCaptureComplete}
          onBack={() => setScreen('summerSelection')}
        />
      )}
      {screen === 'summerResult' && selectedFrame && summerTheme && (
        <SummerResult
          images={capturedImages}
          frameConfig={selectedFrame}
          theme={summerTheme}
          onBack={() => setScreen('summerCamera')}
          onHome={requestHome}
          finalImage={finalImage}
          setFinalImage={setFinalImage}
        />
      )}

      {/* ── 전역 헤더 버튼 ── */}
      {showGlobalHome && (
        <button className="home-btn" onClick={requestHome} aria-label="처음 화면으로">
          <Home size={24} />
        </button>
      )}
      {screen === 'seasonSelect' && (
        <button
          className="global-help-btn"
          onClick={() => setActiveModal('about')}
          aria-label="계절 네컷 설명 보기"
        >
          <HelpCircle size={26} />
        </button>
      )}

      {/* ── 전역 푸터 ── */}
      <footer className="global-footer">
        <nav className="footer-links">
          <button className="footer-link" onClick={() => setActiveModal('creator')}>만든이</button>
          <span className="footer-dot">·</span>
          <button ref={feedbackBtnRef} className="footer-link" onClick={() => setActiveModal('feedback')}>피드백 보내기</button>
          <span className="footer-dot">·</span>
          <button className="footer-link" onClick={() => setActiveModal('privacy')}>개인정보</button>
        </nav>
        <div className="footer-copy">© 2026 난쌤 · {APP_VERSION}</div>
      </footer>

      {/* ── 결과 화면: 리뷰 유도 말풍선 (5초 후 페이드아웃) ── */}
      {reviewNudge && (screen === 'result' || screen === 'summerResult') && (
        <div
          className="review-nudge"
          style={{ left: reviewNudge.center, bottom: reviewNudge.bottom, width: reviewNudge.width }}
        >
          <div className="review-nudge-bubble">
            📸 방금 찍은 네컷을 자랑하거나, 만든이에게 응원 한마디 남겨주세요!
          </div>
          <div className="review-nudge-arrow" style={{ left: reviewNudge.arrowLeft }} />
        </div>
      )}

      {/* ── 모달 & 확인창 ── */}
      <SiteModals active={activeModal} onClose={() => setActiveModal(null)} screenLabel={screenLabel} />
      {pendingHome && (
        <ConfirmDialog
          message={'지금 나가면 촬영한 사진이 사라져요.\n처음 화면으로 갈까요?'}
          confirmLabel="홈으로"
          cancelLabel="계속하기"
          onConfirm={goHome}
          onCancel={() => setPendingHome(false)}
        />
      )}

      <Analytics />
    </div>
  );
}

export default App;
