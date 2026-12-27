import { IS_STATIC_DEMO } from '../services/RestaurantService';

export function MyPage() {
  return (
    <div className="page">
      <h1>나의 페이지</h1>
      <ul className="link-list">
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
