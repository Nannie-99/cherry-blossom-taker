/**
 * ─────────────────────────────────────────────────────────────
 *  계절 네컷 · 피드백 수집용 Google Apps Script
 * ─────────────────────────────────────────────────────────────
 *  이 파일의 코드를 그대로 Apps Script 편집기에 붙여넣고,
 *  아래 SHEET_ID / DRIVE_FOLDER_ID 두 값만 바꾼 뒤 "웹 앱"으로 배포하세요.
 *
 *  [설정 순서]
 *  1) 구글시트를 새로 만들고, 주소(URL)에서 아래 부분을 복사
 *     https://docs.google.com/spreadsheets/d/★여기가_SHEET_ID★/edit
 *  2) 구글드라이브에서 사진 저장용 폴더를 만들고, 주소에서 복사
 *     https://drive.google.com/drive/folders/★여기가_DRIVE_FOLDER_ID★
 *  3) 시트 상단 메뉴 [확장 프로그램] → [Apps Script] 클릭
 *  4) 기존 코드를 지우고 이 파일 내용을 전부 붙여넣기
 *  5) 아래 두 상수 값을 바꾸기
 *  6) [배포] → [새 배포] → 유형 "웹 앱"
 *     - 실행 계정: 나
 *     - 액세스 권한: "모든 사용자"
 *  7) 배포 후 나오는 "웹 앱 URL"을 복사해
 *     src/config/site.ts 의 APPS_SCRIPT_URL 에 붙여넣기
 * ─────────────────────────────────────────────────────────────
 */

// ★ 1. 피드백을 저장할 스프레드시트 ID
const SHEET_ID = '1mC5t3BnKKc3gKY2cjibj1-GiGWAQTuTp2hEApZLH1Zk';
const SHEET_NAME = '피드백';

// ★ 2. 리뷰 사진을 저장할 구글 드라이브 폴더 ID
const DRIVE_FOLDER_ID = '1Gq62wY77mRtEE_5BnA9nBJFVt4TJFhnA';

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);

    // 리뷰 사진이 있으면 드라이브에 저장하고 링크를 받는다
    let photoUrl = '';
    if (data.photoBase64) {
      photoUrl = savePhoto_(data.photoBase64, data.photoName, data.type);
    }

    const sheet = getSheet_();
    sheet.appendRow([
      new Date(),               // 제출시각 (서버 기준)
      typeLabel_(data.type),    // 유형 (리뷰/오류/건의)
      data.rating || '',        // 별점
      data.message || '',       // 내용
      data.contact || '',       // 연락 / 닉네임
      data.consent ? '동의' : '', // 홍보 활용 동의
      photoUrl,                 // 사진 링크
      data.screenLabel || '',   // 사용 화면
      data.userAgent || '',     // 기기 / 브라우저
    ]);

    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

/** 브라우저에서 배포 여부를 확인할 때 쓰는 간단한 응답 */
function doGet() {
  return json_({ ok: true, message: '계절 네컷 피드백 수집기 작동 중' });
}

function getSheet_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow([
      '제출시각', '유형', '별점', '내용', '연락/닉네임',
      '홍보동의', '사진링크', '사용화면', '기기/브라우저',
    ]);
  }
  return sheet;
}

function savePhoto_(dataUrl, name, type) {
  const match = dataUrl.match(/^data:(.+);base64,(.*)$/);
  if (!match) return '';
  const contentType = match[1];
  const bytes = Utilities.base64Decode(match[2]);
  const ext = (contentType.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
  const fileName = (type || 'review') + '_' + Date.now() + '.' + ext;
  const blob = Utilities.newBlob(bytes, contentType, name || fileName);
  const folder = DriveApp.getFolderById(DRIVE_FOLDER_ID);
  const file = folder.createFile(blob);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return file.getUrl();
}

function typeLabel_(t) {
  if (t === 'review') return '리뷰';
  if (t === 'bug') return '오류';
  if (t === 'suggestion') return '건의';
  return t || '';
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
