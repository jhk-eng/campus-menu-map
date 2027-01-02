import type { MenuQuery } from '../services/MenuQueryService';

export const ACCOUNT_LIMITS = { usernameMin: 2, usernameMax: 20, passwordMin: 8, passwordMax: 100 } as const;
export const QUESTION_MAX = 300;
export const MAX_PICKS = 4;

/** 계정에 저장하는 필터. 검색어는 다음에 열었을 때 메뉴가 사라진 것처럼 보일 수 있어 저장하지 않는다. */
export type SavedFilters = Omit<MenuQuery, 'keyword'>;

/** 추천 메뉴 하나. 이름과 가격은 AI가 아니라 식당 데이터에서 온다. */
export interface Pick {
  restaurantId: string;
  restaurantName: string;
  menuName: string;
  price: number;
  image?: string;
  reason: string;
}

/** 질문 하나와 그 답. picks는 순위 순서 */
export interface ChatTurn {
  id: string;
  createdAt: string;
  question: string;
  message: string;
  picks: Pick[];
}

export interface Account {
  username: string;
  /** 저장한 적이 없으면 null */
  filters: SavedFilters | null;
  /** 오래된 것부터 */
  chats: ChatTurn[];
}

export type AccountErrors = Partial<Record<'username' | 'password', string>>;

/** 화면과 서버가 같은 규칙을 쓰도록 공유한다. */
export function validateAccount({ username, password }: { username: string; password: string }): AccountErrors {
  const { usernameMin, usernameMax, passwordMin, passwordMax } = ACCOUNT_LIMITS;
  const errors: AccountErrors = {};
  const name = username.normalize('NFC');
  if (name.length < usernameMin || name.length > usernameMax || !/^[가-힣A-Za-z0-9_]+$/.test(name)) {
    errors.username = `아이디는 한글, 영문, 숫자, 밑줄로 ${usernameMin}~${usernameMax}자를 적어주세요.`;
  }
  if (password.length < passwordMin || password.length > passwordMax) {
    errors.password = `비밀번호는 ${passwordMin}~${passwordMax}자로 적어주세요.`;
  }
  return errors;
}
