import { useState } from 'react';
import type { AccountState } from '../hooks/useAccount';
import { IS_STATIC_DEMO } from '../services/RestaurantService';

export function MyPage({ account }: { account: AccountState }) {
  const [error, setError] = useState('');
  const { username, chats, leave } = account;
  return (
    <div className="page">
      <h1>나의 페이지</h1>
      {username && (
        <div className="account">
          <p><strong>{username}</strong> 님으로 로그인했어요. 필터와 AI 채팅 기록 {chats.length}개를 저장하고 있어요.</p>
          <button className="button" onClick={() => leave().then(() => setError(''), (e: Error) => setError(e.message))}>로그아웃</button>
        </div>
      )}
      {error && <p className="notice error" role="alert">{error}</p>}
      <ul className="link-list">
        {!IS_STATIC_DEMO && !username && (
          <li>
            <a href="#/login">
              <strong>로그인</strong>
              <span>골라둔 필터와 AI 채팅 기록을 저장해요</span>
            </a>
          </li>
        )}
        <li>
          <a href="#/my/inquiry">
            <strong>문의하기</strong>
            <span>식당 추가나 메뉴 가격 수정을 요청해요</span>
          </a>
        </li>
      </ul>
      {!IS_STATIC_DEMO && <p className="hint"><a href="#/admin">관리자 화면</a></p>}
    </div>
  );
}
