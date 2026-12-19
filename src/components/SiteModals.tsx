import { useState } from 'react';
import type { ReactNode, ChangeEvent } from 'react';
import { X, HelpCircle } from 'lucide-react';
import { CREATOR, INSTAGRAM_URL } from '../config/site';
import { fileToCompressedDataUrl, submitFeedback } from '../utils/feedback';
import type { FeedbackType } from '../utils/feedback';
import './SiteModals.css';

export type SiteModalType = 'about' | 'creator' | 'feedback' | 'privacy';

// ── 공통 모달 껍데기 (오버레이 + 카드 + 닫기 버튼 + 제목) ──────────────────
interface ModalShellProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxWidth?: number;
}

function ModalShell({ title, onClose, children, maxWidth = 460 }: ModalShellProps) {
  return (
    <div className="sm-overlay fade-in" onClick={onClose}>
      <div
        className="sm-panel glass-panel"
        style={{ maxWidth }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="sm-close" onClick={onClose} aria-label="닫기">
          <X size={20} />
        </button>
        <h3 className="sm-title">{title}</h3>
        {children}
      </div>
    </div>
  );
}

// ── 앱 소개 모달 (랜딩 ? 버튼) ──────────────────────────────────────────────
function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="계절 네컷이란?" onClose={onClose}>
      <div className="sm-body">
        <p className="sm-lead">
          계절마다 바뀌는 배경과 <strong>손동작(제스처)</strong>으로 나만의 인생네컷을 찍는
          웹 포토부스예요. 설치 없이 브라우저에서 바로 즐길 수 있어요! 📸
        </p>

        <div className="sm-steps">
          <div className="sm-step"><span className="sm-step-no">1</span> 계절 고르기 (봄 · 여름 · 가을 · 겨울)</div>
          <div className="sm-step"><span className="sm-step-no">2</span> 테마 · 프레임 선택</div>
          <div className="sm-step"><span className="sm-step-no">3</span> 카메라 허용 후 손동작으로 촬영</div>
          <div className="sm-step"><span className="sm-step-no">4</span> 사진 저장 · 프린트하기</div>
        </div>

        <p className="sm-note">📷 촬영을 위해 <strong>카메라 권한 허용</strong>이 필요해요.</p>
      </div>
      <button className="btn-primary sm-ok" onClick={onClose}>알겠어요!</button>
    </ModalShell>
  );
}

// ── 만든이 모달 ────────────────────────────────────────────────────────────
function CreatorModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="만든이" onClose={onClose}>
      <div className="sm-creator">
        <div className="sm-avatar">
          {CREATOR.avatarImage ? (
            <img src={CREATOR.avatarImage} alt={CREATOR.name} />
          ) : (
            <span className="sm-avatar-emoji">{CREATOR.avatarEmoji}</span>
          )}
        </div>
        <div className="sm-creator-info">
          <div className="sm-creator-name">{CREATOR.name}</div>
          <a className="sm-creator-handle" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
            {CREATOR.handle}
          </a>
          <p className="sm-creator-intro">{CREATOR.intro}</p>
        </div>
      </div>
      <a className="btn-primary sm-ok sm-insta-btn" href={INSTAGRAM_URL} target="_blank" rel="noreferrer">
        인스타그램 놀러가기 →
      </a>
    </ModalShell>
  );
}

// ── 개인정보 모달 ──────────────────────────────────────────────────────────
function PrivacyModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="개인정보 안내" onClose={onClose}>
      <div className="sm-body">
        <p className="sm-lead">
          🔒 촬영된 사진은 <strong>서버에 저장되지 않고</strong> 사용자의 기기에서만 처리돼요.
          저장·프린트도 모두 내 기기 안에서 이루어집니다.
        </p>
        <ul className="sm-list">
          <li>카메라 영상은 실시간 효과 처리 용도로만 사용돼요.</li>
          <li>피드백에 남긴 사진·닉네임은 <strong>본인이 직접 보낼 때만</strong> 수집돼요.</li>
          <li>연락처/닉네임은 선택 입력이며, 답변이 필요할 때만 사용해요.</li>
        </ul>
      </div>
      <button className="btn-primary sm-ok" onClick={onClose}>확인</button>
    </ModalShell>
  );
}

// ── 피드백 모달 (리뷰/오류/건의 → 구글시트, 리뷰 사진 → 구글드라이브) ──────
const TYPE_TABS: { id: FeedbackType; label: string; emoji: string }[] = [
  { id: 'review', label: '리뷰', emoji: '⭐' },
  { id: 'bug', label: '오류 신고', emoji: '🐞' },
  { id: 'suggestion', label: '건의', emoji: '💡' },
];

function FeedbackModal({ onClose, screenLabel }: { onClose: () => void; screenLabel: string }) {
  const [type, setType] = useState<FeedbackType>('review');
  const [rating, setRating] = useState(0);
  const [message, setMessage] = useState('');
  const [contact, setContact] = useState('');
  const [consent, setConsent] = useState(false);
  const [photoName, setPhotoName] = useState('');
  const [photoData, setPhotoData] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const isReview = type === 'review';
  const canSubmit =
    message.trim().length > 0 && (!isReview || consent) && status !== 'sending';

  const handlePhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    if (!file.type.startsWith('image/')) {
      setPhotoError('이미지 파일만 올릴 수 있어요.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoError('10MB 이하 이미지만 올릴 수 있어요.');
      return;
    }
    try {
      const compressed = await fileToCompressedDataUrl(file);
      setPhotoData(compressed);
      setPhotoName(file.name);
    } catch {
      setPhotoError('사진을 처리하지 못했어요. 다른 사진으로 시도해 주세요.');
    }
  };

  const removePhoto = () => {
    setPhotoData('');
    setPhotoName('');
    setPhotoError('');
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setStatus('sending');
    try {
      await submitFeedback({
        type,
        rating: isReview && rating > 0 ? rating : undefined,
        message: message.trim(),
        contact: contact.trim() || undefined,
        consent: isReview ? consent : undefined,
        screenLabel,
        photoBase64: isReview && photoData ? photoData : undefined,
        photoName: isReview && photoData ? photoName : undefined,
      });
      setStatus('done');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '전송에 실패했어요.');
      setStatus('error');
    }
  };

  if (status === 'done') {
    return (
      <ModalShell title="감사합니다!" onClose={onClose}>
        <div className="sm-thanks">
          <div className="sm-thanks-emoji">💌</div>
          <p>소중한 의견 감사합니다!<br />더 좋은 계절 네컷으로 보답할게요.</p>
        </div>
        <button className="btn-primary sm-ok" onClick={onClose}>닫기</button>
      </ModalShell>
    );
  }

  return (
    <ModalShell title="피드백 보내기" onClose={onClose} maxWidth={500}>
      <div className="sm-body">
        {/* 유형 선택 */}
        <div className="sm-tabs">
          {TYPE_TABS.map((t) => (
            <button
              key={t.id}
              className={`sm-tab ${type === t.id ? 'active' : ''}`}
              onClick={() => setType(t.id)}
              type="button"
            >
              <span>{t.emoji}</span> {t.label}
            </button>
          ))}
        </div>

        {/* 리뷰: 별점 */}
        {isReview && (
          <div className="sm-field">
            <label className="sm-label">별점 <span className="sm-optional">(선택)</span></label>
            <div className="sm-stars">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`sm-star ${n <= rating ? 'on' : ''}`}
                  onClick={() => setRating(n === rating ? 0 : n)}
                  aria-label={`${n}점`}
                >
                  {n <= rating ? '★' : '☆'}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 내용 */}
        <div className="sm-field">
          <label className="sm-label">
            내용 <span className="sm-required">*</span>
          </label>
          <textarea
            className="sm-textarea"
            rows={4}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              isReview
                ? '어떤 점이 즐거웠나요? 자유롭게 남겨주세요 :)'
                : type === 'bug'
                ? '어떤 상황에서 어떤 문제가 있었는지 알려주세요.'
                : '이런 계절/기능이 있으면 좋겠어요!'
            }
          />
        </div>

        {/* 리뷰: 사진 업로드 (선택) */}
        {isReview && (
          <div className="sm-field">
            <label className="sm-label">
              재치있는 사진 <span className="sm-optional">(선택)</span>
            </label>
            {photoData ? (
              <div className="sm-photo-preview">
                <img src={photoData} alt="첨부 사진 미리보기" />
                <button type="button" className="sm-photo-remove" onClick={removePhoto}>
                  <X size={16} /> 사진 빼기
                </button>
              </div>
            ) : (
              <label className="sm-upload">
                <input type="file" accept="image/*" onChange={handlePhoto} hidden />
                📷 사진 선택하기
              </label>
            )}
            {photoError && <p className="sm-error-text">{photoError}</p>}
          </div>
        )}

        {/* 연락처 */}
        <div className="sm-field">
          <label className="sm-label">
            연락 / 닉네임 <span className="sm-optional">(선택)</span>
          </label>
          <input
            className="sm-input"
            type="text"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            placeholder="답변이 필요하면 남겨주세요 (인스타/이메일 등)"
          />
        </div>

        {/* 리뷰: 홍보 활용 동의 (필수) */}
        {isReview && (
          <label className="sm-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              내가 남긴 리뷰와 사진이 <strong>‘계절 네컷’ 소개·홍보</strong>에 사용되는 것에
              동의해요. <span className="sm-required">(필수)</span>
            </span>
          </label>
        )}

        {status === 'error' && <p className="sm-error-text">{errorMsg}</p>}
        {isReview && !consent && (
          <p className="sm-hint">동의에 체크해야 리뷰를 보낼 수 있어요.</p>
        )}
      </div>

      <button className="btn-primary sm-ok" onClick={handleSubmit} disabled={!canSubmit}>
        {status === 'sending' ? '보내는 중...' : '보내기'}
      </button>
    </ModalShell>
  );
}

// ── 확인 다이얼로그 (홈 이동 시) ────────────────────────────────────────────
interface ConfirmDialogProps {
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <div className="sm-overlay fade-in" onClick={onCancel}>
      <div className="sm-panel glass-panel sm-confirm" onClick={(e) => e.stopPropagation()}>
        <div className="sm-confirm-icon"><HelpCircle size={40} /></div>
        <p className="sm-confirm-msg">{message}</p>
        <div className="sm-confirm-actions">
          <button className="btn-secondary" onClick={onCancel}>{cancelLabel}</button>
          <button className="btn-primary" onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

// ── 통합 모달 스위처 ────────────────────────────────────────────────────────
interface SiteModalsProps {
  active: SiteModalType | null;
  onClose: () => void;
  screenLabel: string;
}

export default function SiteModals({ active, onClose, screenLabel }: SiteModalsProps) {
  if (!active) return null;
  if (active === 'about') return <AboutModal onClose={onClose} />;
  if (active === 'creator') return <CreatorModal onClose={onClose} />;
  if (active === 'privacy') return <PrivacyModal onClose={onClose} />;
  if (active === 'feedback') return <FeedbackModal onClose={onClose} screenLabel={screenLabel} />;
  return null;
}
