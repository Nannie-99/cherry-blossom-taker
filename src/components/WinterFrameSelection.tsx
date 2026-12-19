import { Monitor, Smartphone } from 'lucide-react';
import type { FrameConfig } from '../App';
import type { WinterTheme } from './WinterThemeSelect';
import './SummerFrameSelection.css';
import './WinterScreens.css';

interface WinterFrameSelectionProps {
  theme: WinterTheme;
  onSelect: (frame: FrameConfig) => void;
  onBack: () => void;
}

const themeLabels: Record<WinterTheme, string> = {
  snowflake: '❄️ 눈송이 네컷',
  snowman: '⛄ 눈사람 네컷',
  fishbread: '🐟 붕어빵 네컷',
  christmas: '🎄 성탄절 네컷',
};

const WinterFrameSelection = ({ theme, onSelect, onBack }: WinterFrameSelectionProps) => {
  return (
    <div className={`screen-layout summer-selection-screen ${theme} fade-in`}>
      <h2 className={`summer-selection-title ${theme}`}>
        {themeLabels[theme]}<br />프레임을 선택하세요!
      </h2>

      <div className="summer-frame-options">
        <div
          className={`summer-frame-card ${theme}`}
          onClick={() => onSelect({ type: 'A', cols: 1, rows: 4, totalShots: 4 })}
        >
          <div className={`summer-frame-icon ${theme}`}><Monitor size={48} /></div>
          <h3>세로네컷 A형</h3>
          <p>데스크톱 · 2×6인치 출력<br />세로로 4컷이 쌓이는 클래식 스타일</p>
          <div className={`summer-frame-preview frame-a ${theme}`}>
            <div className="cut"></div><div className="cut"></div>
            <div className="cut"></div><div className="cut"></div>
          </div>
        </div>

        <div
          className={`summer-frame-card ${theme}`}
          onClick={() => onSelect({ type: 'B', cols: 2, rows: 2, totalShots: 4 })}
        >
          <div className={`summer-frame-icon ${theme}`}><Smartphone size={48} /></div>
          <h3>가로네컷 B형</h3>
          <p>모바일 · 4×6인치 출력<br />2×2 그리드로 배치되는 귀여운 스타일</p>
          <div className={`summer-frame-preview frame-b ${theme}`}>
            <div className="cut"></div><div className="cut"></div>
            <div className="cut"></div><div className="cut"></div>
          </div>
        </div>
      </div>

      <button className={`summer-back-link ${theme}`} onClick={onBack}>← 뒤로가기</button>
    </div>
  );
};

export default WinterFrameSelection;
