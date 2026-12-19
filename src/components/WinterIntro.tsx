import { useState } from 'react';
import { Camera, ArrowLeft } from 'lucide-react';
import type { WinterTheme } from './WinterThemeSelect';
import './SummerIntro.css';
import './WinterScreens.css';

interface WinterIntroProps {
  theme: WinterTheme;
  onNext: () => void;
  onBack: () => void;
}

const themeConfig: Record<WinterTheme, { title: string; subtitle: string; particles: string[]; gestures: string[] }> = {
  snowflake: {
    title: '눈송이 네컷',
    subtitle: '하얀 눈이 펑펑, 눈 내리는 겨울 속으로! ❄️',
    particles: ['❄️', '⛄', '❄️', '🧤', '✨'],
    gestures: [
      '🖐️ 손바닥 펼치기 → 손 위에 눈이 소복이 쌓이다가 눈덩이로 뭉쳐져요!',
      '💨 눈덩이를 든 손을 휙! 휘두르기 → 눈덩이가 날아가 화면에 팍 터져요',
      '✌️ V 제스처 → 머리에 포근한 비니가 쏙!',
      '😮 입을 크게 벌려 "하~" → 입김이 슈욱 천천히 피어올라요',
      '☝️ 검지 하나 펴서 움직이기 → 손끝을 따라 눈 결정이 반짝반짝',
    ],
  },
  snowman: {
    title: '눈사람 네컷',
    subtitle: '눈이 펑펑 쌓인 날, 나도 눈사람이 되어 볼까? ⛄',
    particles: ['⛄', '❄️', '🥕', '🐧', '❄️'],
    gestures: [
      '🙌 양손 펼침 → 얼굴이 눈사람으로 변신! 하얀 눈빛이 은은하게',
      '✌️ V 제스처 → 코에 당근 코만 쏙!',
    ],
  },
  fishbread: {
    title: '붕어빵 네컷',
    subtitle: '추운 날엔 역시 따끈따끈 붕어빵! 🐟',
    particles: ['🐟', '🔥', '❄️', '🐟', '🧣'],
    gestures: [
      '🖐️ 손바닥 펼치기 → 손 위에 붕어빵이 놓이고 김이 모락모락',
      '🫶 양손 하트 → 양 볼에 붕어빵 볼터치!',
      '😮 입을 크게 벌리기 → 입 옆에 "냠!"이 톡',
      '✌️ V 제스처 → 머리에 포근한 비니가 쏙!',
    ],
  },
  christmas: {
    title: '성탄절 네컷',
    subtitle: '메리 크리스마스! 반짝반짝 성탄절 파티 🎄',
    particles: ['🎄', '🎁', '⭐', '🦌', '🎅'],
    gestures: [
      '✌️ V 제스처 → 루돌프 뿔과 빨간 코가 짠!',
      '🫶 손하트 → 산타모자 또는 산타 안경 중 하나가 랜덤으로!',
      '🙌 양손 펼침 → 선물이 와르르 쏟아져 쌓여요!',
      '☝️ 손가락으로 콕 → 찌른 자리에 반짝이가 펑!',
    ],
  },
};

// 인트로 하단 안내 칩: 눈 내리기 버튼 안내(모든 테마) + 테마별 안내
const SNOW_NOTICE = '❄️ 촬영 화면 아래 버튼으로 눈의 양을 컷마다 바꿀 수 있어요';
const THEME_NOTICES: Partial<Record<WinterTheme, string>> = {
  fishbread: '🐟 4번째 컷에는 붕어빵이 하늘에서 떨어져요. 머리나 손으로 톡!',
  christmas: '💡 2번째 컷은 반짝이는 전구 장식이 화면을 둘러요',
};

const WinterIntro = ({ theme, onNext, onBack }: WinterIntroProps) => {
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

        <div className={`summer-intro-notice ${theme}`}>{SNOW_NOTICE}</div>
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

export default WinterIntro;
