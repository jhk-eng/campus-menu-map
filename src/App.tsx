import { useCallback, useEffect, useState } from 'react';
import { HomePage } from './pages/HomePage';
import { MyPage } from './pages/MyPage';
import { AdminPage } from './pages/AdminPage';
import { LoginPage } from './pages/LoginPage';
import { InquiryForm } from './components/InquiryForm';
import { useAccount } from './hooks/useAccount';
import { fetchCatalog, IS_STATIC_DEMO } from './services/RestaurantService';
import type { Catalog } from './types/Restaurant';

function useHashRoute(): string {
  const [route, setRoute] = useState(() => window.location.hash.slice(1) || '/');
  useEffect(() => {
    const update = () => {
      setRoute(window.location.hash.slice(1) || '/');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  return route;
}

export function App() {
  const route = useHashRoute();
  const account = useAccount();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');

  const load = useCallback((signal?: AbortSignal) => {
    setError('');
    fetchCatalog(signal).then(setCatalog, (e: Error) => {
      if (!signal?.aborted) setError(e.message);
    });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  let page;
  if (route === '/my') page = <MyPage account={account} />;
  else if (route === '/my/inquiry') page = <InquiryForm />;
  else if (route === '/login' && !IS_STATIC_DEMO && !account.username) page = <LoginPage onEnter={account.enter} />;
  else if (route === '/admin' && !IS_STATIC_DEMO) page = <AdminPage catalog={catalog} onSaved={() => load()} />;
  else if (catalog && account.ready) page = <HomePage catalog={catalog} account={account} />;
  else if (error)
    page = (
      <div className="page notice" role="alert">
        <p>{error}</p>
        <button className="button" onClick={() => load()}>다시 불러오기</button>
      </div>
    );
  else page = <p className="page" role="status">메뉴를 불러오는 중…</p>;

  const onMyPage = route.startsWith('/my');
  return (
    <>
      <header className="site-header">
        <a className="brand" href="#/">학메추</a>
        <nav aria-label="주요 메뉴">
          <a href="#/" aria-current={!onMyPage && route !== '/admin' && route !== '/login' ? 'page' : undefined}>메뉴 찾기</a>
          <a href="#/my" aria-current={onMyPage ? 'page' : undefined}>나의 페이지</a>
          {!IS_STATIC_DEMO && account.ready && !account.username && (
            <a href="#/login" aria-current={route === '/login' ? 'page' : undefined}>로그인</a>
          )}
        </nav>
      </header>
      {catalog?.meta.isDemo && (
        <p className="demo-banner">
          <strong>데모 데이터</strong> 화면의 식당, 메뉴, 가격, 별점, 영업시간은 모두 지어낸 예시이며 실제 정보가 아닙니다.
        </p>
      )}
      <main>{page}</main>
    </>
  );
}
