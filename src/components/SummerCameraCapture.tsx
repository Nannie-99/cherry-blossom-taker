/**
 * SummerCameraCapture – Camera screen for summer themes.
 * Same structure as CameraCapture but uses useSummerPhysics / useOceanPhysics.
 */
import { useEffect, useRef, useState, useCallback } from 'react';
import type { FrameConfig } from '../App';
import type { SummerTheme } from './SummerThemeSelect';
import useMediaPipe from '../hooks/useMediaPipe';
import useSummerPhysics from '../hooks/useSummerPhysics';
import useOceanPhysics from '../hooks/useOceanPhysics';
import useWatermelonPhysics from '../hooks/useWatermelonPhysics';
import useWaterBalloonPhysics from '../hooks/useWaterBalloonPhysics';
import './CameraCapture.css';
import './SummerScreens.css';

interface SummerCameraCaptureProps {
  frameConfig: FrameConfig;
  theme: SummerTheme;
  onComplete: (images: string[]) => void;
  onBack: () => void;
}

const themeLabels: Record<SummerTheme, string> = {
  ocean: '🐠 바다 속 네컷',
  watermelon: '🍉 수박 파티 네컷',
  firefly: '✨ 별빛 네컷',
  waterballoon: '🏖️ 물풍선 대전 네컷',
};

const themeHints: Record<SummerTheme, string[]> = {
  ocean: ['✌️ 산호 왕관', '🫶 볼 진주', '👐 열대어'],
  watermelon: ['✌️ 선글라스', '🫶 볼 수박', '🫴 씨앗받기(4컷)'],
  firefly: ['☝️ 손끝 별빛 가루', '✌️ 별빛 왕관', '🫶 볼에 별', '👐 별빛 후광'],
  waterballoon: ['👉 콕! 터뜨리기', '✊ 주먹 물총', '✌️ 무지개', '🫶 풍선 초기화'],
};

const themeParticleNames: Record<SummerTheme, string> = {
  ocean: '수위',
  watermelon: '씨앗',
  firefly: '별빛 가루',
  waterballoon: '물풍선',
};

export default function SummerCameraCapture({ frameConfig, theme, onComplete, onBack }: SummerCameraCaptureProps) {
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

  // Each theme owns its physics hook; only the active one binds to the canvas.
  const oceanPhysics = useOceanPhysics(
    theme === 'ocean' ? stageCanvas : { current: null },
    theme === 'ocean' ? videoRef : { current: null },
    results,
    frameConfig.type,
    shotsTaken
  );
  const watermelonPhysics = useWatermelonPhysics(
    theme === 'watermelon' ? stageCanvas : { current: null },
    theme === 'watermelon' ? videoRef : { current: null },
    results,
    frameConfig.type,
    shotsTaken
  );
  const waterBalloonPhysics = useWaterBalloonPhysics(
    theme === 'waterballoon' ? stageCanvas : { current: null },
    theme === 'waterballoon' ? videoRef : { current: null },
    results,
    frameConfig.type,
    shotsTaken
  );
  const summerPhysics = useSummerPhysics(
    theme !== 'ocean' && theme !== 'watermelon' && theme !== 'waterballoon' ? stageCanvas : { current: null },
    theme !== 'ocean' && theme !== 'watermelon' && theme !== 'waterballoon' ? videoRef : { current: null },
    results,
    frameConfig.type,
    theme
  );

  const { initPhysics, destroyPhysics, particleCount } =
    theme === 'ocean' ? oceanPhysics
    : theme === 'watermelon' ? watermelonPhysics
    : theme === 'waterballoon' ? waterBalloonPhysics
    : summerPhysics;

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
        try { await video.play(); } catch (_) { /* ignore autoplay block */ }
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
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
    <div className={`cam-screen summer-cam-${theme} ${isA ? 'cam-a' : 'cam-b'}`}>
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

        {!isCapturing && isModelReady && (
          <div className="petal-hud">
            {theme === 'ocean'
              ? `🌊 수위: ${['1/4', '1/2', '2/3', '만수'][Math.min(shotsTaken, 3)]}`
              : `${themeParticleNames[theme]}: `}
            {theme !== 'ocean' && <strong>{particleCount}</strong>}
          </div>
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
