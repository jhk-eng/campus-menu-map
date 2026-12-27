import type { InquiryInput } from '../types/Inquiry';

/** 문의를 서버에 저장한다. 실패하면 사용자에게 보여줄 문장을 담은 Error를 던진다. */
export async function submitInquiry(input: InquiryInput): Promise<void> {
  let response: Response;
  try {
    response = await fetch('/api/inquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  } catch {
    throw new Error('서버에 연결하지 못했어요. 네트워크를 확인하고 다시 보내주세요.');
  }
  if (response.ok) return;
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  throw new Error(body?.error ?? '문의를 저장하지 못했어요. 잠시 후 다시 보내주세요.');
}
