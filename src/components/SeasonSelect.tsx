import { useState } from 'react';
import type { CSSProperties } from 'react';
import { WINTER_LANDING_UNTIL } from '../config/site';
import './SeasonSelect.css';

type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type { Season };

interface SeasonSelectProps {
  onSelect: (season: Season) => void;
}

const seasons = [
  { id: 'spring' as Season, emoji: '🌸', name: '봄', desc: '벚꽃 네컷', available: true },
  { id: 'summer' as Season, emoji: '🌊', name: '여름', desc: '바다 속 · 수박 파티 · 별빛 · 물풍선 대전', available: true },
  { id: 'autumn' as Season, emoji: '🍂', name: '가을', desc: '단풍 · 보름달 · 운동회 · 마법', available: true },
  { id: 'winter' as Season, emoji: '❄️', name: '겨울', desc: '눈송이 · 눈사람 · 붕어빵 · 성탄절', available: true },
];

// 겨울 랜딩 기간인지는 페이지를 열 때 한 번만 확인
const WINTER_EVENT = Date.now() < WINTER_LANDING_UNTIL.getTime();

// 배경에 살포시 내리는 눈 (위치·속도는 처음 한 번만 정해 둔다)
const SNOWFLAKES = Array.from({ length: 30 }, (_, i) => ({
  id: i,
  left: `${(i * 37 + Math.random() * 20) % 100}%`,
  size: `${0.6 + Math.random() * 0.9}rem`,
  delay: `${-Math.random() * 12}s`,
  duration: `${8 + Math.random() * 7}s`,
  sway: `${(Math.random() - 0.5) * 80}px`,
  opacity: 0.55 + Math.random() * 0.4,
}));

const SeasonSelect = ({ onSelect }: SeasonSelectProps) => {
  const [showComingSoon, setShowComingSoon] = useState(false);
  const [selectedSeason, setSelectedSeason] = useState<Season | null>(null);

  const handleClick = (season: typeof seasons[0]) => {
    if (season.available) {
      onSelect(season.id);
    } else {
      setSelectedSeason(season.id);
      setShowComingSoon(true);
    }
  };

  return (
    <div className={`screen-layout season-screen ${WINTER_EVENT ? 'winter-event' : ''}`}>
      {WINTER_EVENT && (
        <div className="landing-snow" aria-hidden="true">
          {SNOWFLAKES.map((f) => (
            <span
              key={f.id}
              className="landing-flake"
              style={{
                left: f.left,
                fontSize: f.size,
                opacity: f.opacity,
                animationDelay: f.delay,
                animationDuration: f.duration,
                '--sway': f.sway,
              } as CSSProperties}
            >❄</span>
          ))}
        </div>
      )}
      <div className="season-content fade-in">
        <div>
          <h1 className="season-title">계절 네컷</h1>
          <p className="season-subtitle">어떤 계절의 네컷을 찍어볼까요?</p>
        </div>

        <div className="season-grid">
          {seasons.map((season) => (
            <div
              key={season.id}
              className={`season-card ${season.id} ${!season.available ? 'disabled' : ''}`}
              onClick={() => handleClick(season)}
            >
              {!season.available && <span className="season-badge">공사중 🚧</span>}
              <span className="season-emoji">{season.emoji}</span>
              <span className="season-name">{season.name}</span>
              <span className="season-desc">{season.desc}</span>
            </div>
          ))}
        </div>
      </div>

      {showComingSoon && (
        <div className="coming-soon-overlay fade-in" onClick={() => setShowComingSoon(false)}>
          <div className="coming-soon-modal glass-panel" onClick={e => e.stopPropagation()}>
            <div className="coming-soon-emoji">🚧</div>
            <h3 className="coming-soon-title">공사중입니다!</h3>
            <p className="coming-soon-text">
              {selectedSeason && '이 계절 네컷은 현재 열심히 준비 중이에요.\n곧 만나요!'}
            </p>
            <button className="coming-soon-btn" onClick={() => setShowComingSoon(false)}>
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SeasonSelect;
