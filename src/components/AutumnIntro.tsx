import { useState } from 'react';
import { Camera, ArrowLeft } from 'lucide-react';
import type { AutumnTheme } from './AutumnThemeSelect';
import './SummerIntro.css';
import './AutumnScreens.css';

interface AutumnIntroProps {
  theme: AutumnTheme;
  onNext: () => void;
  onBack: () => void;
}

const themeConfig: Record<AutumnTheme, { title: string; subtitle: string; particles: string[]; gestures: string[] }> = {
  maple: {
    title: '단풍 네컷',
    subtitle: '알록달록 단풍잎이 우수수 떨어지는 가을 숲으로! 🍁',
    particles: ['🍁', '🍂', '🍁', '🍂', '🎃'],
    gestures: [
      '✌️ V 제스처 → 머리 위에 단풍 화환이 씌워져요!',
      '🫶 양손 하트 → 양 볼에 작은 단풍잎이 하나씩 콕!',
      '🖐️ 손바닥 펼치기 → 떨어지는 단풍잎을 손 위에 받아요',
    ],
  },
  moon: {
    title: '보름달 네컷',
    subtitle: '한가위 밤, 보름달 아래 토끼와 송편을 만나요 🌕',
    particles: ['🌕', '🐰', '🍡', '✨', '🌙'],
    gestures: [
      '✌️ V 제스처 → 머리 위에 토끼 머리띠가 쏙! (컷마다 바뀌어요)',
      '🤲 양손 꽃받침(턱 아래에서 두 손 모으기) → 얼굴과 몸을 둘러싸고 가을 반짝이가 반짝!',
    ],
  },
  sports: {
    title: '운동회 네컷',
    subtitle: '머리띠 질끈 묶고, 우리 반 운동회 출발! 🏃',
    particles: ['🏃', '🎉', '⚽', '🏅', '🎊'],
    gestures: [
      '✌️ V 제스처 → 가슴에 금메달이 짠!',
      '🙌 양손을 쫙 펴서 손바닥 보여 주기 → 양손에 응원 폼폼!',
    ],
  },
  magic: {
    title: '마법 네컷',
    subtitle: '마법사 모자를 쓰고 신비한 마법을 부려 볼까요? 🪄',
    particles: ['🪄', '✨', '🔮', '🦋', '📖'],
    gestures: [
      '☝️ 검지 하나만 펴서 움직이기 → 마법봉 끝에서 마법 가루가 졸졸!',
      '🤲 양손 쫙 펼치기 → 두 손 사이에 마법책이 펼쳐지고 연기가 몽글!',
      '✌️ V 제스처 → V 손 위로 나비 마법이 팔랑팔랑!',
      '🫶 양손 하트 → 내 뒤 배경 가득 마법 오라 + 볼이 발그레!',
    ],
  },
};

// 인트로 하단에 칩 형태로 보여줄 테마별 안내 문구
const THEME_NOTICES: Partial<Record<AutumnTheme, string[]>> = {
  moon: ['🌙 컷마다 달 → 토끼 → 토끼 → 송편 장면으로 바뀌어요'],
  sports: [
    '⚽ 2번째 컷에서는 공을 손으로 툭툭 칠 수 있어요',
    '🎯 3번째 컷에서 박을 터뜨리면 4번째 컷에 꽃가루가 날려요',
  ],
};

const AutumnIntro = ({ theme, onNext, onBack }: AutumnIntroProps) => {
  const config = themeConfig[theme];
  const [particles] = useState(() =>
    Array.from({ length: 12 }).map((_, i) => ({
      id: i,
      emoji: config.particles[i % config.particles.length],
      left: `${Math.random() * 100}%`,
      delay: `${Math.random() * 5}s`,
      duration: `${5 + Math.random() * 5}s`,
    })),
  );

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

        {THEME_NOTICES[theme]?.map((notice) => (
          <div key={notice} className={`summer-intro-notice ${theme}`}>{notice}</div>
        ))}

        <button className={`btn-primary summer-start-btn ${theme}`} onClick={onNext}>
          <Camera size={22} />
          사진 찍으러 가기
        </button>
      </div>
    </div>
  );
};

export default AutumnIntro;
