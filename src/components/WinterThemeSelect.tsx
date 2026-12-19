import './SummerThemeSelect.css';
import './WinterScreens.css';

export type WinterTheme = 'snowflake' | 'snowman' | 'fishbread' | 'christmas';

interface WinterThemeSelectProps {
  onSelect: (theme: WinterTheme) => void;
  onBack: () => void;
}

const themes = [
  { id: 'snowflake' as WinterTheme, emoji: '❄️', name: '눈송이 네컷', desc: '눈덩이를 휙! 던지고, 입김 호~' },
  { id: 'snowman' as WinterTheme, emoji: '⛄', name: '눈사람 네컷', desc: '양손을 펴면 눈사람으로 변신!' },
  { id: 'fishbread' as WinterTheme, emoji: '🐟', name: '붕어빵 네컷', desc: '따끈따끈 붕어빵 한 입, 냠!' },
  { id: 'christmas' as WinterTheme, emoji: '🎄', name: '성탄절 네컷', desc: '루돌프·산타모자·안경에 선물 와르르!' },
];

const WinterThemeSelect = ({ onSelect, onBack }: WinterThemeSelectProps) => {
  return (
    <div className="screen-layout summer-theme-screen winter-theme-screen">
      <div className="summer-theme-content fade-in">
        <div>
          <h1 className="summer-theme-title">❄️ 겨울 네컷</h1>
          <p className="summer-theme-subtitle">어떤 겨울 테마로 찍어볼까요?</p>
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

export default WinterThemeSelect;
