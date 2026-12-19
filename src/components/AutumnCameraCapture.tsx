/**
 * AutumnCameraCapture – 가을 테마 촬영 화면.
 * SummerCameraCapture와 같은 구조: 테마별 이펙트 훅 중 선택된 하나만 캔버스에 연결된다.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { FrameConfig } from '../App';
import type { AutumnTheme } from './AutumnThemeSelect';
import useMediaPipe from '../hooks/useMediaPipe';
import useMaplePhysics from '../hooks/useMaplePhysics';
import useMoonPhysics from '../hooks/useMoonPhysics';
import useSportsDayPhysics from '../hooks/useSportsDayPhysics';
import useMagicPhysics from '../hooks/useMagicPhysics';
import './CameraCapture.css';
import './AutumnScreens.css';

interface AutumnCameraCaptureProps {
  frameConfig: FrameConfig;
  theme: AutumnTheme;
  onComplete: (images: string[]) => void;
  onBack: () => void;
}

const themeLabels: Record<AutumnTheme, string> = {
  maple: '🍁 단풍 네컷',
  moon: '🌕 보름달 네컷',
  sports: '🏃 운동회 네컷',
  magic: '🪄 마법 네컷',
};

const themeHints: Record<AutumnTheme, string[]> = {
  maple: ['✌️ 단풍 화환', '🫶 볼 단풍', '🖐️ 단풍 받기'],
  moon: ['✌️ 토끼 머리띠', '🤲 꽃받침 반짝이'],
  sports: ['✌️ 메달', '🙌 폼폼', '⚽ 2컷 공 튕기기', '👊 3컷 박 치기'],
  magic: ['☝️ 마법봉', '🤲 마법책', '✌️ 나비 마법', '🫶 마법 오라'],
};

const NO_CANVAS = { current: null };

export default function AutumnCameraCapture({ frameConfig, theme, onComplete, onBack }: AutumnCameraCaptureProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stageCanvas = useRef<HTMLCanvasElement>(null);

  const [countdown, setCountdown] = useState<number | null>(null);
  const [flash, setFlash] = useState(false);
  const [shotsTaken, setShotsTaken] = useState(0);
  const [isCapturing, setIsCapturing] = useState(false);
  const [camReady, setCamReady] = useState(false);

  const isA = frameConfig.type === 'A';
  const STAGE_W = isA ? 896 : 480;
  const STAGE_H = isA ? 640 : 686;

  const { results, isModelReady } = useMediaPipe(videoRef);

  // 각 테마가 자기 이펙트 훅을 가지며, 선택된 테마의 훅만 캔버스에 연결된다.
  const bind = (t: AutumnTheme) => (theme === t ? stageCanvas : NO_CANVAS);
  const bindVideo = (t: AutumnTheme) => (theme === t ? videoRef : NO_CANVAS);
  const maple = useMaplePhysics(bind('maple'), bindVideo('maple'), results, frameConfig.type, shotsTaken);
  const moon = useMoonPhysics(bind('moon'), bindVideo('moon'), results, frameConfig.type, shotsTaken);
  const sports = useSportsDayPhysics(bind('sports'), bindVideo('sports'), results, frameConfig.type, shotsTaken);
  const magic = useMagicPhysics(bind('magic'), bindVideo('magic'), results, frameConfig.type, shotsTaken);

  const { initPhysics, destroyPhysics, hudText } =
    theme === 'maple' ? maple
    : theme === 'moon' ? moon
    : theme === 'sports' ? sports
    : magic;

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
        // 캔버스를 그대로 저장 → 해당 테이크의 프레임 장식도 이 컷에만 담긴다
        const dataUrl = stageCanvas.current?.toDataURL('image/png') ?? '';
        shots.push(dataUrl);
        setShotsTaken(shots.length);
        done();
      }, 1000);
    };

    const runShots = (remaining: number) => {
      if (remaining === 0) { setIsCapturing(false); onComplete(shots); return; }
      captureOne(() => setTimeout(() => runShots(remaining - 1), 1000));
    };
    runShots(frameConfig.totalShots);
  }, [isCapturing, onComplete, frameConfig.totalShots]);

  return (
    <div className={`cam-screen autumn-cam-${theme} ${isA ? 'cam-a' : 'cam-b'}`}>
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
