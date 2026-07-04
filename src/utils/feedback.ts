import { APPS_SCRIPT_URL } from '../config/site';

export type FeedbackType = 'review' | 'bug' | 'suggestion';

export interface FeedbackPayload {
  type: FeedbackType;
  rating?: number; // 리뷰 별점 (1~5, 선택)
  message: string; // 내용 (필수)
  contact?: string; // 연락/닉네임 (선택)
  consent?: boolean; // 리뷰 홍보 활용 동의
  screenLabel?: string; // 제출한 화면
  photoBase64?: string; // 리뷰 사진 (data URL)
  photoName?: string; // 원본 파일명
}

/**
 * 업로드 사진 용량을 줄이기 위해 최대 크기로 리사이즈하고 JPEG로 변환한다.
 * (구글 드라이브로 보내는 데이터 크기를 줄여 전송 실패를 방지)
 */
export async function fileToCompressedDataUrl(
  file: File,
  maxSize = 1280,
  quality = 0.8,
): Promise<string> {
  const originalDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('파일을 읽지 못했어요.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('이미지를 불러오지 못했어요.'));
    image.src = originalDataUrl;
  });

  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return originalDataUrl;
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * 피드백을 Google Apps Script(구글시트/드라이브)로 전송한다.
 * Apps Script의 CORS 프리플라이트를 피하기 위해 text/plain + no-cors로 보낸다.
 * (no-cors라 응답 본문은 읽을 수 없어, 네트워크 오류만 감지한다)
 */
export async function submitFeedback(payload: FeedbackPayload): Promise<void> {
  if (!APPS_SCRIPT_URL) {
    throw new Error(
      '피드백 전송 주소가 아직 설정되지 않았어요.\n(관리자: src/config/site.ts의 APPS_SCRIPT_URL을 채워주세요)',
    );
  }

  const body = JSON.stringify({
    ...payload,
    submittedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
  });

  await fetch(APPS_SCRIPT_URL, {
    method: 'POST',
    mode: 'no-cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body,
  });
}
