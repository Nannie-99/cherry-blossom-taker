/**
 * 계절·테마별 응원 문구와 테마 이름 (꾸미기 화면의 '랜덤' 문구와 프레임 글자에 쓰임)
 * 문구는 꾸미기 화면 입력 한도(22자, 이모지·띄어쓰기 포함) 안으로 맞춘다.
 */
import type { Season } from '../components/SeasonSelect';
import type { SummerTheme } from '../components/SummerThemeSelect';
import type { AutumnTheme } from '../components/AutumnThemeSelect';
import type { WinterTheme } from '../components/WinterThemeSelect';
import { CREATOR } from './site';

const SPRING = [
  '오늘 너라는 꽃이 활짝 피었네! 🌸',
  '네 웃음이 교실을 봄으로 채워 🌷',
  '내 하트가 누군가의 봄이 돼 💗',
  '봄바람 타고 전하는 작은 응원! 🍃',
  '오늘의 땀방울이 큰 꽃이 될 거야 🌱',
  '네가 꿈꾸는 모든 순간을 응원해 ✨',
  '작은 하트 하나로 세상이 따뜻해져 💖',
  '벚꽃처럼 너도 예쁘게 피어날 거야 🌸',
];

const SUMMER: Record<SummerTheme, string[]> = {
  ocean: [
    '바다처럼 넓은 꿈을 마음껏 펼쳐봐! 🐚',
    '깊은 바다에도 빛은 반드시 닿는단다. 🌊',
    '파도를 믿고 힘껏 나아가자 🌊',
    '너의 용기는 바다보다 더 깊고 넓어. 🐋',
    '진주처럼 너도 곧 빛날 거야 🦪',
    '물 흐르듯 네 속도로 가면 돼 🐟',
    '바다처럼 모두를 품는 너 🌊',
    '파도 위에서도 균형을 잡는 너! 🏄',
    '물방울이 모여 바다가 되듯 💧',
    '오늘의 땀방울이 내일의 바다로 🌊',
  ],
  watermelon: [
    '달콤한 여름 한 입! 네가 제일 시원해 🍉',
    '씨앗이 수박이 되듯 꿈도 자라 🌱',
    '잘 익은 수박처럼 무르익는 열정 🍉',
    '한 입에 행복해지는 수박 같은 너 😋',
    '기다림 끝에 찾아오는 여름의 단맛 🍉',
    '수박처럼 시원한 네 웃음 😄',
    '씨앗 뱉고 다시 한 입! 괜찮아 🌱',
    '네 안에도 달콤함이 가득해 🍉',
    '두드려 봐야 아는 수박처럼 도전! 💪',
    '오늘 하루도 수박처럼 달콤하게 🍉',
  ],
  firefly: [
    '너의 반짝임은 밤하늘 별보다 빛나! ✨',
    '어둠 속에서도 빛나는 작은 용기 🌟',
    '네 빛이 누군가의 길을 밝혀 💫',
    '밤이 깊을수록 별은 더 밝게 🌙',
    '작은 빛 하나가 어둠을 이겨 ✨',
    '노력의 온도만큼 빛나는 너 ⭐',
    '네 빛을 숨기지 마, 별처럼! 🌟',
    '여름밤 별처럼 조용히 빛나 ✨',
    '네가 있으면 밤도 아름다워 🌙',
    '한 점의 빛이 온 세상을 바꿔 💫',
  ],
  waterballoon: [
    '시원하게 터뜨려! 여름은 네 거야 💦',
    '터져도 괜찮아, 그게 성장이야 🎈',
    '겁내지 말고 던져봐! 💧',
    '터져야 시원하듯 실패도 배움이야 🎈',
    '네 용기가 세상을 시원하게 해 💦',
    '비 온 뒤엔 무지개가 떠 🌈',
    '작은 물방울도 소중해 💧',
    '펑! 터지는 순간이 제일 재밌어 🎈',
    '네 꿈도 시원하게 쏘아 올려! 💦',
    '실수도 여름비처럼 즐겁게! 🌈',
  ],
};

const AUTUMN = [
  '단풍처럼 물든 우리의 가을 🍁',
  '오늘도 한 뼘 자란 우리 🌱',
  '알록달록 너만의 색으로 빛나! 🍂',
  '보름달처럼 환하게 웃는 네가 참 좋아 🌕',
  '가을 하늘처럼 높고 넓은 꿈을 꾸자 ☁️',
  '열매처럼 무르익는 너의 노력 🍎',
  '넘어져도 괜찮아, 다시 달리자! 🏃',
  '함께라서 더 즐거운 우리 반의 가을 🎉',
  '너는 누군가에게 마법 같은 존재 🪄',
  '바람에 실려 온 응원, 오늘도 힘내! 🍃',
];

const WINTER = [
  '눈처럼 반짝이는 우리 ❄️',
  '추운 날에도 마음은 따뜻하게 🧣',
  '하얀 눈 위에 그리는 우리의 꿈 ⛄',
  '너는 하나뿐인 눈송이 같은 보물 ✨',
  '붕어빵처럼 속이 꽉 찬 하루! 🐟',
  '함께 웃으면 겨울도 포근해 🤗',
  '한 해 동안 정말 수고 많았어! 🎄',
  '새해에도 우리 쑥쑥 자라자 🌱',
  '눈사람처럼 둥글둥글 사이좋게 지내자 ⛄',
  '반짝반짝 빛나는 너의 겨울을 응원해 ⭐',
];

const THEME_NAMES: Record<string, string> = {
  spring: '벚꽃 네컷',
  ocean: '바다 속 네컷',
  watermelon: '수박 파티 네컷',
  firefly: '별빛 네컷',
  waterballoon: '물풍선 대전 네컷',
  maple: '단풍 네컷',
  moon: '보름달 네컷',
  sports: '운동회 네컷',
  magic: '마법 네컷',
  snowflake: '눈송이 네컷',
  snowman: '눈사람 네컷',
  fishbread: '붕어빵 네컷',
  christmas: '성탄절 네컷',
};

export type AnyTheme = SummerTheme | AutumnTheme | WinterTheme;

/** 그 계절의 응원 문구 (여름은 테마마다 문구가 달라 선택한 테마의 것) */
export function getSeasonMessages(season: Season, theme: AnyTheme | null): string[] {
  if (season === 'summer') return SUMMER[(theme as SummerTheme) ?? 'ocean'] ?? SUMMER.ocean;
  if (season === 'autumn') return AUTUMN;
  if (season === 'winter') return WINTER;
  return SPRING;
}

/** 테마 이름 (예: '운동회 네컷') */
export function getThemeName(season: Season, theme: AnyTheme | null): string {
  if (season === 'spring') return THEME_NAMES.spring;
  return (theme && THEME_NAMES[theme]) || '계절 네컷';
}

/** 결과지 왼쪽 아래에 들어가는 제목 (예: '운동회 네컷 • 난쌤') */
export function getThemeTitle(season: Season, theme: AnyTheme | null): string {
  return `${getThemeName(season, theme)} • ${CREATOR.name}`;
}
