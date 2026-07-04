import { useState } from 'react';
import './SeasonSelect.css';

type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type { Season };

interface SeasonSelectProps {
  onSelect: (season: Season) => void;
}

const seasons = [
  { id: 'spring' as Season, emoji: '🌸', name: '봄', desc: '벚꽃 네컷', available: true },
  { id: 'summer' as Season, emoji: '🌊', name: '여름', desc: '바다 속 · 수박 파티 · 별빛 · 물풍선 대전', available: true },
  { id: 'autumn' as Season, emoji: '🍂', name: '가을', desc: '가을 네컷', available: false },
  { id: 'winter' as Season, emoji: '❄️', name: '겨울', desc: '겨울 네컷', available: false },
];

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
    <div className="screen-layout season-screen">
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
              {selectedSeason === 'autumn' && '가을 네컷은 현재 열심히 준비 중이에요.\n단풍이 물들 때쯤 만나요! 🍁'}
              {selectedSeason === 'winter' && '겨울 네컷은 현재 열심히 준비 중이에요.\n눈이 올 때쯤 만나요! ⛄'}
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
