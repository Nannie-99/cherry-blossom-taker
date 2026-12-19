import './SummerThemeSelect.css';
import './AutumnScreens.css';

export type AutumnTheme = 'maple' | 'moon' | 'sports' | 'magic';

interface AutumnThemeSelectProps {
  onSelect: (theme: AutumnTheme) => void;
  onBack: () => void;
}

const themes = [
  { id: 'maple' as AutumnTheme, emoji: '🍁', name: '단풍 네컷', desc: '알록달록 단풍잎이 우수수!' },
  { id: 'moon' as AutumnTheme, emoji: '🌕', name: '보름달 네컷', desc: '한가위 보름달과 토끼, 송편까지!' },
  { id: 'sports' as AutumnTheme, emoji: '🏃', name: '운동회 네컷', desc: '머리띠 질끈! 박 터뜨리기 한판!' },
  { id: 'magic' as AutumnTheme, emoji: '🪄', name: '마법 네컷', desc: '마법사 모자 쓰고 마법봉을 휘둘러요!' },
];

const AutumnThemeSelect = ({ onSelect, onBack }: AutumnThemeSelectProps) => {
  return (
    <div className="screen-layout summer-theme-screen autumn-theme-screen">
      <div className="summer-theme-content fade-in">
        <div>
          <h1 className="summer-theme-title">🍂 가을 네컷</h1>
          <p className="summer-theme-subtitle">어떤 가을 테마로 찍어볼까요?</p>
        </div>

        <div className="summer-theme-grid">
          {themes.map((theme) => (
            <div
              key={theme.id}
              className={`summer-theme-card ${theme.id}`}
              onClick={() => onSelect(theme.id)}
            >
              <span className="summer-theme-emoji">{theme.emoji}</span>
              <span className="summer-theme-name">{theme.name}</span>
              <span className="summer-theme-desc">{theme.desc}</span>
            </div>
          ))}
        </div>

        <button className="summer-back-btn" onClick={onBack}>← 계절 선택으로</button>
      </div>
    </div>
  );
};

export default AutumnThemeSelect;
