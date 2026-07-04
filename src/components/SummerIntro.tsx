import { useState, useEffect } from 'react';
import { Camera, ArrowLeft } from 'lucide-react';
import type { SummerTheme } from './SummerThemeSelect';
import './SummerIntro.css';

interface SummerIntroProps {
  theme: SummerTheme;
  onNext: () => void;
  onBack: () => void;
}

const themeConfig = {
  ocean: {
    title: '바다 속 네컷',
    subtitle: '바닷속 세계로 풍덩!\n물이 차오르면서 바다생물을 만나요 🐠',
    particles: ['🐠', '🐟', '🫧', '🐚', '🪸'],
    gestures: [
      '✌️ V 제스처 → 머리 위에 산호초 왕관이 씌워져요!',
      '🫶 손하트 → 눈 아래 양 볼에 진주가 하나씩 콕콕 박혀요!',
      '👐 양손 펼침 → 머리 위로 열대어들이 둥실 떠올라요!',
    ],
  },
  watermelon: {
    title: '수박 파티 네컷',
    subtitle: '달콤한 수박 파티!\n선글라스 쓰고 수박씨도 받아봐요 🍉',
    particles: ['🍉', '🌱', '💦', '🍈', '🍉'],
    gestures: [
      '✌️ V 제스처 → 얼굴에 선글라스를 랜덤으로 씌워줘요!',
      '🫶 양손 하트 → 눈 아래 양쪽 볼에 수박이 콕콕!',
      '🫴 손바닥 펼치기 → 마지막 컷에서 쏟아지는 수박씨를 손·머리로 받아요',
    ],
  },
  firefly: {
    title: '별빛 네컷',
    subtitle: '손 끝을 따라 그려지는 별빛 가루\n여름 밤의 마법사가 되어 볼까요?✨',
    particles: ['✨', '💫', '⭐', '🌟', '✨'],
    gestures: [
      '☝️ 손가락 움직임 → 손끝을 따라 보라색 별빛 가루가 총총!',
      '✌️ V 제스처 → 머리 위에 반짝이는 별빛 왕관!',
      '🫶 손하트 → 눈 아래 볼에 별이 콕콕!',
      '👐 양손 펼침 → 머리 위로 별빛 후광이 내려와요!',
    ],
  },
  waterballoon: {
    title: '물풍선 대전 네컷',
    subtitle: '뜨거운 여름을 날려버릴 물풍선 대전의 시작!☀️\n통통 튀는 물풍선을 터뜨리러 가볼까요?',
    particles: ['🎈', '💦', '💧', '🎈', '🌊'],
    gestures: [
      '👉 손가락으로 콕! → 물풍선이 터지며 물이 팍!',
      '✊ 주먹 쥐기 → 주먹 위로 물총이 짠! (놓인 쪽으로 조준)',
      '✌️ V 제스처 → 머리 위에 무지개가 둥실!',
      '🫶 손하트 → 화면의 물풍선이 한 번에 펑! (초기화)',
    ],
  },
};

// 인트로 하단에 칩 형태로 보여줄 테마별 안내 문구
const THEME_NOTICES: Partial<Record<SummerTheme, string>> = {
  firefly: '🌙 어두운 곳에서 찍으면 더 예뻐요',
};

const SummerIntro = ({ theme, onNext, onBack }: SummerIntroProps) => {
  const [particles, setParticles] = useState<any[]>([]);
  const config = themeConfig[theme];

  useEffect(() => {
    const ps = Array.from({ length: 12 }).map((_, i) => ({
      id: i,
      emoji: config.particles[i % config.particles.length],
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 5}s`,
      duration: `${5 + Math.random() * 5}s`,
    }));
    setParticles(ps);
  }, [config.particles]);

  return (
    <div className={`screen-layout summer-intro-screen ${theme}`}>
      <div className="summer-particles-bg">
        {particles.map((p) => (
          <div key={p.id} className="summer-particle" style={{
            left: p.left,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}>{p.emoji}</div>
        ))}
      </div>

      <div className="summer-intro-content glass-panel fade-in">
        <button className="summer-intro-back-btn" onClick={onBack}>
          <ArrowLeft size={18} />
          테마 선택
        </button>

        <div className="title-group">
          <h1 className={`summer-intro-title ${theme}`}>{config.title}</h1>
          <h2 className="summer-intro-subtitle" style={{ whiteSpace: 'pre-line' }}>{config.subtitle}</h2>
        </div>

        <div className="summer-intro-gestures">
          {config.gestures.map((g, i) => (
            <div key={i} className="summer-gesture-item">{g}</div>
          ))}
        </div>

        {THEME_NOTICES[theme] && (
          <div className={`summer-intro-notice ${theme}`}>{THEME_NOTICES[theme]}</div>
        )}

        <button className={`btn-primary summer-start-btn ${theme}`} onClick={onNext}>
          <Camera size={22} />
          사진 찍으러 가기
        </button>
      </div>
    </div>
  );
};

export default SummerIntro;
