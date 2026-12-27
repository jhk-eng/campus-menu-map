export const INQUIRY_CATEGORIES = ['식당 추가', '메뉴·가격 수정', '기타'] as const;
export type InquiryCategory = (typeof INQUIRY_CATEGORIES)[number];

export const INQUIRY_LIMITS = { messageMin: 10, messageMax: 1000, contactMax: 100 } as const;

export interface InquiryInput {
  category: InquiryCategory;
  message: string;
  /** 답변받을 이메일(선택) */
  contact: string;
  /** 사람에게는 보이지 않는 함정 필드. 값이 있으면 봇으로 본다. */
  website: string;
}

export interface Inquiry {
  id: string;
  createdAt: string;
  category: InquiryCategory;
  message: string;
  contact: string;
}

export type InquiryErrors = Partial<Record<'category' | 'message' | 'contact', string>>;

/** 브라우저와 서버가 같은 규칙을 쓰도록 공유한다. */
export function validateInquiry(input: Pick<InquiryInput, 'category' | 'message' | 'contact'>): InquiryErrors {
  const errors: InquiryErrors = {};
  const length = input.message.trim().length;
  if (!INQUIRY_CATEGORIES.includes(input.category)) errors.category = '문의 유형을 선택해주세요.';
  if (length < INQUIRY_LIMITS.messageMin) errors.message = `내용을 ${INQUIRY_LIMITS.messageMin}자 이상 적어주세요.`;
  else if (length > INQUIRY_LIMITS.messageMax) errors.message = `내용은 ${INQUIRY_LIMITS.messageMax}자까지 적을 수 있어요.`;
  const contact = input.contact.trim();
  if (contact.length > INQUIRY_LIMITS.contactMax) errors.contact = `이메일은 ${INQUIRY_LIMITS.contactMax}자까지 적을 수 있어요.`;
  else if (contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) errors.contact = '이메일 형식을 확인해주세요.';
  return errors;
}
