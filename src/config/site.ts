// ─────────────────────────────────────────────────────────────
// 사이트 공통 설정 — 여기 값만 바꾸면 앱 전체(푸터·모달)에 반영됩니다.
// (비개발자용: 아래 " ← 여기 수정" 표시된 값만 바꿔도 됩니다)
// ─────────────────────────────────────────────────────────────

import creatorAvatar from '../assets/안녕.png';

// [필수] 피드백을 구글시트로 보내기 위한 Google Apps Script 웹앱 주소.
// 채팅 안내대로 배포한 뒤, 나오는 URL을 아래 따옴표 안에 붙여넣으세요.
// (비어 있으면 피드백 제출 시 "아직 설정 안 됨" 안내가 뜹니다)
export const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyAIhbA4fdn9Ws5lNL_OquPPms1khHmZ2utk5TmvWkFPNdOdJGN4E8lAkJi_OP9DWQM/exec';

// 인스타그램
export const INSTAGRAM_HANDLE = 'hello.nan_ssaem'; // ← 여기 수정
export const INSTAGRAM_URL = `https://instagram.com/${INSTAGRAM_HANDLE}`;

// 만든이 정보 (만든이 모달에 표시)
export const CREATOR = {
  name: '난쌤', // ← 여기 수정
  handle: `@${INSTAGRAM_HANDLE}`,
  // 캐릭터 이미지가 있으면 파일을 public 폴더에 넣고 '/파일명.png' 형태로 적으세요.
  // 비워두면 아래 이모지가 대신 표시됩니다.
  avatarImage: creatorAvatar, // 난쌤 캐릭터 (src/assets/안녕.png)  ← 여기 수정(선택)
  avatarEmoji: '🌸', // ← 여기 수정(선택)
  // 한두 줄 소개
  intro:
    '아이들과 함께 쓰려고 만든 "계절 네컷"이에요.\n계절마다 새로운 테마로 다시 찾아올게요! 🌱', // ← 여기 수정
};

// 앱 버전 (푸터에 표시)
export const APP_VERSION = 'v1.3.1';

// 겨울 시즌 랜딩(첫 화면) 꾸밈: 이 시각 전까지만 빨간 별 배경·눈 내림·겨울 버튼 반짝임이 보입니다.
// 기간을 바꾸려면 날짜만 고치세요. (+09:00 = 한국 시간)
export const WINTER_LANDING_UNTIL = new Date('2027-01-01T00:00:00+09:00'); // ← 여기 수정
