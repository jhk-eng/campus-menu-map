import { useState, type FormEvent } from 'react';
import { fetchInquiries, saveMenus } from '../services/AdminService';
import type { Inquiry } from '../types/Inquiry';
import type { Catalog, Menu, Restaurant } from '../types/Restaurant';

/** 토큰은 메모리에만 두며 새로고침하면 다시 입력해야 한다. */
export function AdminPage({ catalog, onSaved }: { catalog: Catalog | null; onSaved: () => void }) {
  const [token, setToken] = useState('');
  const [inquiries, setInquiries] = useState<Inquiry[] | null>(null);
  const [error, setError] = useState('');
  const [restaurantId, setRestaurantId] = useState('');

  const load = async (event?: FormEvent) => {
    event?.preventDefault();
    setError('');
    try {
      setInquiries(await fetchInquiries(token));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!inquiries) {
    return (
      <div className="page">
        <h1>관리자</h1>
        <form className="form" onSubmit={load}>
          <label>
            관리자 토큰
            <input type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} />
          </label>
          {error && <p className="notice error" role="alert">{error}</p>}
          <button className="button primary">들어가기</button>
        </form>
      </div>
    );
  }

  const restaurants = catalog?.restaurants ?? [];
  const restaurant = restaurants.find((r) => r.id === restaurantId) ?? restaurants[0];
  return (
    <div className="page">
      <h1>관리자</h1>
      <section>
        <h2>메뉴와 가격 수정</h2>
        {restaurant && (
          <>
            <label className="form">
              식당
              <select value={restaurant.id} onChange={(e) => setRestaurantId(e.target.value)}>
                {restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
            </label>
            <MenuEditor key={restaurant.id} token={token} restaurant={restaurant} onSaved={onSaved} />
          </>
        )}
      </section>
      <section>
        <h2>받은 문의 {inquiries.length}건</h2>
        <button className="button small" onClick={() => load()}>새로고침</button>
        {error && <p className="notice error" role="alert">{error}</p>}
        {inquiries.length === 0 && <p>아직 받은 문의가 없어요.</p>}
        <ul className="inquiries">
          {inquiries.map((inquiry) => (
            <li key={inquiry.id}>
              <p><strong>{inquiry.category}</strong> <time dateTime={inquiry.createdAt}>{new Date(inquiry.createdAt).toLocaleString('ko-KR')}</time></p>
              <p className="inquiry-message">{inquiry.message}</p>
              {inquiry.contact && <p className="hint">답변: {inquiry.contact}</p>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function MenuEditor({ token, restaurant, onSaved }: { token: string; restaurant: Restaurant; onSaved: () => void }) {
  const [menus, setMenus] = useState<Menu[]>(restaurant.menus);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const update = (next: Menu[]) => {
    setMenus(next);
    setMessage(null);
  };
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      setMenus((await saveMenus(token, restaurant.id, menus)).menus);
      setMessage({ ok: true, text: '저장했어요.' });
      onSaved();
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    }
    setSaving(false);
  };

  return (
    <form className="menu-editor" onSubmit={save}>
      {menus.map((menu, index) => {
        const patch = (change: Partial<Menu>) => update(menus.map((m, i) => (i === index ? { ...m, ...change } : m)));
        return (
          <div className="menu-row" key={menu.id}>
            <input aria-label="메뉴명" required maxLength={60} value={menu.name} onChange={(e) => patch({ name: e.target.value })} />
            <input aria-label="가격(원)" type="number" required min={0} max={1_000_000} step={1} value={Number.isNaN(menu.price) ? '' : menu.price} onChange={(e) => patch({ price: e.target.valueAsNumber, priceNote: undefined, sourceUrl: undefined })} />
            <button type="button" className="button small" onClick={() => update(menus.filter((_, i) => i !== index))}>삭제</button>
          </div>
        );
      })}
      <div className="menu-row-actions">
        <button type="button" className="button" onClick={() => update([...menus, { id: `m-${crypto.randomUUID()}`, name: '', price: NaN }])}>메뉴 추가</button>
        <button className="button primary" disabled={saving}>{saving ? '저장 중…' : '저장'}</button>
      </div>
      {message && <p className={message.ok ? 'notice success' : 'notice error'} role="status">{message.text}</p>}
    </form>
  );
}
