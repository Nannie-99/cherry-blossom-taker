/**
 * WinterCameraCapture – 겨울 테마 촬영 화면.
 * AutumnCameraCapture와 같은 구조 + 화면 아래 '눈 내리기' 버튼 4개.
 * 눈은 캔버스에 그려져 사진에 담기고, 버튼은 캔버스 밖에 있어 사진에 찍히지 않는다.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { FrameConfig } from '../App';
import type { WinterTheme } from './WinterThemeSelect';
import useMediaPipe from '../hooks/useMediaPipe';
import useSnowflakePhysics from '../hooks/useSnowflakePhysics';
import useSnowmanPhysics from '../hooks/useSnowmanPhysics';
import useFishBreadPhysics from '../hooks/useFishBreadPhysics';
import useChristmasPhysics from '../hooks/useChristmasPhysics';
import { SNOW_LEVELS } from '../hooks/winterShared';
import type { SnowLevel } from '../hooks/winterShared';
import './CameraCapture.css';
import './WinterScreens.css';

interface WinterCameraCaptureProps {
  frameConfig: FrameConfig;
  theme: WinterTheme;
  onComplete: (images: string[]) => void;
  onBack: () => void;
}

const themeLabels: Record<WinterTheme, string> = {
  snowflake: '❄️ 눈송이 네컷',
  snowman: '⛄ 눈사람 네컷',
  fishbread: '🐟 붕어빵 네컷',
  christmas: '🎄 성탄절 네컷',
};

const themeHints: Record<WinterTheme, string[]> = {
  snowflake: ['🖐️ 눈덩이 → 휙! 던지기', '✌️ 비니', '😮 입김', '☝️ 눈 결정'],
  snowman: ['🙌 눈사람 변신', '✌️ 당근 코'],
  fishbread: ['🖐️ 붕어빵', '🫶 볼터치', '😮 냠!', '✌️ 비니'],
  christmas: ['✌️ 루돌프', '🫶 산타모자 or 안경', '🙌 선물', '☝️ 콕'],
};

/** 테마별 눈 기본값 (테이크가 바뀌면 이 값으로 돌아감) */
const DEFAULT_SNOW: Record<WinterTheme, SnowLevel> = {
  snowflake: 'light',
  snowman: 'heavy',
  fishbread: 'light',
  christmas: 'light',
};

const NO_CANVAS = { current: null };

export default function WinterCameraCapture({ frameConfig, theme, onComplete, onBack }: WinterCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageCanvas = useRef<HTMLCanvasElement>(null);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [shotsTaken, setShotsTaken] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [camReady, setCamReady] = useState(false);
  const [snowLevel, setSnowLevel] = useState<SnowLevel>(DEFAULT_SNOW[theme]);

  const isA = frameConfig.type === 'A';
  const STAGE_W = isA ? 896 : 480;
  const STAGE_H = isA ? 640 : 686;

  const { results, isModelReady } = useMediaPipe(videoRef);

  // 각 테마가 자기 이펙트 훅을 가지며, 선택된 테마의 훅만 캔버스에 연결된다.
  const bind = (t: WinterTheme) => (theme === t ? stageCanvas : NO_CANVAS);
  const bindVideo = (t: WinterTheme) => (theme === t ? videoRef : NO_CANVAS);
  const snowflake = useSnowflakePhysics(bind('snowflake'), bindVideo('snowflake'), results, frameConfig.type, shotsTaken, snowLevel);
  const snowman = useSnowmanPhysics(bind('snowman'), bindVideo('snowman'), results, frameConfig.type, shotsTaken, snowLevel);
  const fishbread = useFishBreadPhysics(bind('fishbread'), bindVideo('fishbread'), results, frameConfig.type, shotsTaken, snowLevel);
  const christmas = useChristmasPhysics(bind('christmas'), bindVideo('christmas'), results, frameConfig.type, shotsTaken, snowLevel);

  const { initPhysics, destroyPhysics, hudText } =
    theme === 'snowflake' ? snowflake
    : theme === 'snowman' ? snowman
    : theme === 'fishbread' ? fishbread
    : christmas;

  const [showInitialGuide, setShowInitialGuide] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setShowInitialGuide(false), 5000);
    return () => clearTimeout(timer);
  }, []);

  // ── Camera setup ─────────────────────────────────────────────────────────
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;

    const startCam = async (retryCount = 0) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        alert('이 브라우저는 카메라를 지원하지 않습니다.');
        return;
      }
      try {
        if (videoRef.current?.srcObject) {
          const oldStream = videoRef.current.srcObject as MediaStream;
          oldStream.getTracks().forEach(t => t.stop());
          videoRef.current.srcObject = null;
        }

        const constraints = {
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
          audio: false,
        };

        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
        } catch (e) {
          if ((e as Error).name === 'OverconstrainedError') {
            stream = await navigator.mediaDevices.getUserMedia({ video: true });
          } else throw e;
        }

        if (cancelled) { stream.getTracks().forEach(t => t.stop()); return; }

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;

        await new Promise<void>((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('Camera timeout')), 8000);
          const checkReady = () => {
            if (video.readyState >= 2 && video.videoWidth > 0) { clearTimeout(timeout); resolve(); }
          };
          video.addEventListener('loadeddata', checkReady);
          video.addEventListener('canplay', checkReady);
          checkReady();
        });

        if (cancelled) return;
        try { await video.play(); } catch { /* ignore autoplay block */ }
        if (cancelled) return;

        if (stageCanvas.current) {
          stageCanvas.current.width = STAGE_W;
          stageCanvas.current.height = STAGE_H;
        }
        setCamReady(true);
      } catch (err) {
        if (cancelled) return;
        const e = err as DOMException;
        if (e.name === 'NotAllowedError') {
          alert('카메라 접근 권한이 거부되었습니다.');
        } else if (retryCount < 2) {
          setTimeout(() => startCam(retryCount + 1), 1000 * Math.pow(2, retryCount));
        }
      }
    };

    startCam();
    return () => { cancelled = true; if (stream) stream.getTracks().forEach(t => t.stop()); };
  }, [STAGE_W, STAGE_H]);

  useEffect(() => {
    if (camReady) initPhysics();
    return () => destroyPhysics();
  }, [camReady, initPhysics, destroyPhysics]);

  // ── Shoot ───────────────────────────────────────────────────────────────
  const shoot = useCallback(() => {
    if (isCapturing) return;
    setIsCapturing(true);
    const shots: string[] = [];

    const captureOne = (done: () => void) => {
      let c = 8;
      setCountdown(c);
      const iv = setInterval(() => {
        c -= 1;
        if (c > 0) { setCountdown(c); return; }
        clearInterval(iv);
        setCountdown(null);
        setFlash(true);
        setTimeout(() => setFlash(false), 160);
        // 캔버스를 그대로 저장 → 해당 테이크의 프레임 장식과 눈도 이 컷에만 담긴다
        const dataUrl = stageCanvas.current?.toDataURL('image/png') ?? '';
        shots.push(dataUrl);
        setShotsTaken(shots.length);
        // 다음 테이크는 테마 기본 눈으로 시작
        setSnowLevel(DEFAULT_SNOW[theme]);
        done();
      }, 1000);
    };

    const runShots = (remaining: number) => {
      if (remaining === 0) { setIsCapturing(false); onComplete(shots); return; }
      captureOne(() => setTimeout(() => runShots(remaining - 1), 1000));
    };
    runShots(frameConfig.totalShots);
  }, [isCapturing, onComplete, frameConfig.totalShots, theme]);

  return (
    <div className={`cam-screen winter-cam winter-cam-${theme} ${isA ? 'cam-a' : 'cam-b'}`}>
      <video
        ref={videoRef}
        style={{ position: 'absolute', left: '-9999px', opacity: 0, width: '1px', height: '1px' }}
        autoPlay playsInline muted
      />

      <div className="cam-header glass-panel">
        <span>{themeLabels[theme]} · {isA ? 'A형' : 'B형'}</span>
        <span className="shot-counter">{shotsTaken} / {frameConfig.totalShots}</span>
      </div>

      <div className="stage-wrapper" style={{ aspectRatio: `${STAGE_W} / ${STAGE_H}` }}>
        <canvas ref={stageCanvas} className="stage-canvas" width={STAGE_W} height={STAGE_H} />

        {!isCapturing && isModelReady && hudText && (
          <div className="petal-hud">{hudText}</div>
        )}

        {countdown !== null && <div className="countdown">{countdown}</div>}
        {flash && <div className="flash" />}

        {!isCapturing && (
          <div className="gesture-guide">
            {themeHints[theme].map((hint, i) => (
              <div key={i} className="gesture-item">{hint}</div>
            ))}
          </div>
        )}

        {showInitialGuide && (
          <div className="initial-guide-overlay fade-in">
            <div className="initial-guide-content glass-panel">
              <div className="guide-icon">📸</div>
              <p>얼굴과 손이 화면에 잘 보이도록<br /><strong>1~1.5m 정도 거리</strong>를 유지해주세요.</p>
            </div>
          </div>
        )}
      </div>

      {/* 눈 내리기 버튼: 테이크마다 따로, 카운트다운 중에도 바꿀 수 있음 */}
      <div className="snow-bar" role="radiogroup" aria-label="눈 내리기">
        {SNOW_LEVELS.map((lv) => (
          <button
            key={lv.id}
            type="button"
            role="radio"
            aria-checked={snowLevel === lv.id}
            className={`snow-btn ${snowLevel === lv.id ? 'active' : ''}`}
            onClick={() => setSnowLevel(lv.id)}
          >
            <span className="snow-btn-icon">{lv.icon}</span>
            {lv.label}
          </button>
        ))}
      </div>

      <div className="cam-controls">
        <button className="back-btn" onClick={onBack} disabled={isCapturing}>← 뒤로</button>
        <button
          className={`btn-primary shoot-btn ${!isModelReady || isCapturing ? 'disabled' : ''}`}
          onClick={shoot}
          disabled={!isModelReady || isCapturing}
        >
          📸 {isCapturing ? '촬영 중...' : '촬영'}
        </button>
      </div>
    </div>
  );
}
