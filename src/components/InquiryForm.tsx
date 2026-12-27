import { useState, type FormEvent } from 'react';
import { submitInquiry } from '../services/InquiryService';
import { IS_STATIC_DEMO } from '../services/RestaurantService';
import {
  INQUIRY_CATEGORIES,
  INQUIRY_LIMITS,
  validateInquiry,
  type InquiryErrors,
  type InquiryInput,
} from '../types/Inquiry';

type SubmitState = { status: 'idle' | 'sending' | 'sent' } | { status: 'failed'; message: string };

const EMPTY: InquiryInput = { category: INQUIRY_CATEGORIES[0], message: '', contact: '', website: '' };

export function InquiryForm() {
  const [input, setInput] = useState(EMPTY);
  const [errors, setErrors] = useState<InquiryErrors>({});
  const [submit, setSubmit] = useState<SubmitState>({ status: 'idle' });
  const sending = submit.status === 'sending';

  const change = (patch: Partial<InquiryInput>) => {
    setInput({ ...input, ...patch });
    setErrors({});
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const found = validateInquiry(input);
    setErrors(found);
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) {
      setSubmit({ status: 'idle' });
      event.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
      return;
    }
    setSubmit({ status: 'sending' });
    try {
      if (!IS_STATIC_DEMO) await submitInquiry(input);
      setSubmit({ status: 'sent' });
      setInput(EMPTY);
    } catch (error) {
      setSubmit({ status: 'failed', message: (error as Error).message });
    }
  };

  return (
    <div className="page">
      <p><a href="#/my">나의 페이지로 돌아가기</a></p>
      <h1>문의하기</h1>
      {IS_STATIC_DEMO && (
        <p className="notice"><strong>데모 폼</strong> 이 배포본에는 서버가 없어서 작성한 내용이 관리자에게 전송되지 않아요.</p>
      )}
      {submit.status === 'sent' ? (
        <div className="notice success" role="status">
          <p>
            {IS_STATIC_DEMO
              ? '입력 확인까지 마쳤어요. 데모 폼이라 실제로 전송되지는 않았어요.'
              : '문의를 보냈어요. 관리자가 확인할 수 있게 저장했어요.'}
          </p>
          <button className="button" onClick={() => setSubmit({ status: 'idle' })}>새 문의 쓰기</button>
        </div>
      ) : (
        <form className="form" onSubmit={onSubmit} noValidate>
          <p className="form-guide">학교 근처 식당 추가, 메뉴 가격 수정 요청 등 자세히 작성해주세요.</p>

          <label>
            문의 유형
            <select name="category" value={input.category} disabled={sending} onChange={(e) => change({ category: e.target.value as InquiryInput['category'] })}>
              {INQUIRY_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>

          <label>
            내용 (필수)
            <textarea
              name="message"
              rows={7}
              required
              disabled={sending}
              maxLength={INQUIRY_LIMITS.messageMax}
              value={input.message}
              aria-invalid={Boolean(errors.message)}
              aria-describedby="message-help"
              onChange={(e) => change({ message: e.target.value })}
            />
          </label>
          <p id="message-help" className={errors.message ? 'field-error' : 'hint'}>
            {errors.message ?? `${INQUIRY_LIMITS.messageMin}자 이상, 현재 ${input.message.length}/${INQUIRY_LIMITS.messageMax}자`}
          </p>

          <label>
            답변받을 이메일 (선택)
            <input
              name="contact"
              type="email"
              autoComplete="email"
              disabled={sending}
              maxLength={INQUIRY_LIMITS.contactMax}
              value={input.contact}
              aria-invalid={Boolean(errors.contact)}
              aria-describedby={errors.contact ? 'contact-help' : undefined}
              onChange={(e) => change({ contact: e.target.value })}
            />
          </label>
          {errors.contact && <p id="contact-help" className="field-error">{errors.contact}</p>}

          {/* 봇만 채우는 함정 필드 */}
          <div className="trap" aria-hidden="true">
            <label>웹사이트<input name="website" tabIndex={-1} autoComplete="off" value={input.website} onChange={(e) => change({ website: e.target.value })} /></label>
          </div>

          {submit.status === 'failed' && <p className="notice error" role="alert">{submit.message}</p>}
          <button className="button primary" disabled={sending}>{sending ? '보내는 중…' : '문의 보내기'}</button>
        </form>
      )}
    </div>
  );
}
