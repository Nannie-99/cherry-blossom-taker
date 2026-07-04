import './SummerThemeSelect.css';

export type SummerTheme = 'ocean' | 'watermelon' | 'firefly' | 'waterballoon';

interface SummerThemeSelectProps {
  onSelect: (theme: SummerTheme) => void;
  onBack: () => void;
}

const themes = [
  { id: 'ocean' as SummerTheme, emoji: '🐠', name: '바다 속 네컷', desc: '물속에서 열대어와 함께 찰칵!' },
  { id: 'watermelon' as SummerTheme, emoji: '🍉', name: '수박 파티 네컷', desc: '수박 씨앗이 팡팡 터지는 파티!' },
  { id: 'firefly' as SummerTheme, emoji: '✨', name: '별빛 네컷', desc: '여름 밤, 손끝을 따라 별빛이 반짝여요!' },
  { id: 'waterballoon' as SummerTheme, emoji: '🏖️', name: '물풍선 대전 네컷', desc: '물풍선을 터뜨려! 시원한 여름!' },
];

const SummerThemeSelect = ({ onSelect, onBack }: SummerThemeSelectProps) => {
  return (
    <div className="screen-layout summer-theme-screen">
      <div className="summer-theme-content fade-in">
        <div>
          <h1 className="summer-theme-title">🌊 여름 네컷</h1>
          <p className="summer-theme-subtitle">어떤 여름 테마로 찍어볼까요?</p>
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

export default SummerThemeSelect;
