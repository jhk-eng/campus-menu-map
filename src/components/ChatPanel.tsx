import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { askRecommendation } from '../services/AccountService';
import { IS_STATIC_DEMO } from '../services/RestaurantService';
import { MAX_PICKS, QUESTION_MAX, type ChatTurn } from '../types/Account';
import type { AccountState } from '../hooks/useAccount';

interface Props {
  account: Pick<AccountState, 'username' | 'chats' | 'addChat' | 'removeChats'>;
  /** 식당별 직선거리(m). 위치를 모르면 비어 있다 */
  distances: Record<string, number>;
}

const EXAMPLES = ['8천 원 이하로 매콤한 국물', '가볍게 먹을 밥 메뉴, 7천 원 안쪽', '든든한 돈카츠나 고기 메뉴'];

const answerText = (turn: ChatTurn) =>
  [turn.message, ...turn.picks.map((p, i) => `${i + 1}. ${p.menuName} ${p.price}원 (${p.restaurantName})`)].join('\n').slice(0, 600);

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

export function ChatPanel({ account, distances }: Props) {
  const { username, chats, addChat, removeChats } = account;
  const [text, setText] = useState('');
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const log = logRef.current;
    if (log) log.scrollTop = log.scrollHeight;
  }, [chats.length, asking, error]);

  const ask = async () => {
    const question = text.trim();
    if (!question || asking !== null) return;
    setAsking(question);
    setText('');
    setError('');
    try {
      const history = chats.slice(-3).map((turn) => ({ question: turn.question, answer: answerText(turn) }));
      addChat(await askRecommendation(question, distances, history));
    } catch (e) {
      setError((e as Error).message);
      setText((current) => current || question); // 다시 보낼 수 있게 되돌린다
    } finally {
      setAsking(null);
    }
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    void ask();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // 한글을 조합하는 중의 Enter는 글자를 확정하는 것이라 보내지 않는다.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    void ask();
  };
  const onClear = async () => {
    if (!window.confirm('AI 채팅 기록을 모두 지울까요? 되돌릴 수 없어요.')) return;
    try {
      await removeChats();
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="chat" aria-label="AI 메뉴 추천">
      <div className="chat-head">
        <h2>AI 메뉴 추천</h2>
        {chats.length > 0 && <button className="link hint" onClick={onClear} disabled={asking !== null}>기록 지우기</button>}
      </div>

      <div className="chat-log" ref={logRef} role="log" aria-label="채팅 내용" tabIndex={0}>
        {IS_STATIC_DEMO && <p className="notice">이 배포본에는 서버가 없어서 AI 추천을 쓸 수 없어요.</p>}
        {chats.length === 0 && asking === null && !IS_STATIC_DEMO && (
          <div className="chat-empty">
            <p>가격, 맛, 거리처럼 원하는 조건을 적으면 메뉴 {MAX_PICKS}가지를 순위대로 골라드려요.</p>
            <ul className="chips">
              {EXAMPLES.map((example) => (
                <li key={example}><button className="chip" onClick={() => setText(example)}>{example}</button></li>
              ))}
            </ul>
          </div>
        )}
        {chats.map((turn, i) => (
          <div key={turn.id} className="chat-turn">
            {dateLabel(turn.createdAt) !== (i > 0 ? dateLabel(chats[i - 1].createdAt) : '') && (
              <p className="chat-date">{dateLabel(turn.createdAt)}</p>
            )}
            <p className="chat-question">{turn.question}</p>
            <Answer turn={turn} distances={distances} />
          </div>
        ))}
        {asking !== null && (
          <div className="chat-turn">
            <p className="chat-question">{asking}</p>
            <p className="chat-answer">메뉴를 고르는 중…</p>
          </div>
        )}
        {error && <p className="notice error" role="alert">{error}</p>}
      </div>

      <form className="chat-form" onSubmit={onSubmit}>
        <label className="sr-only" htmlFor="chat-question">원하는 조건</label>
        <textarea
          id="chat-question"
          rows={2}
          maxLength={QUESTION_MAX}
          placeholder="예: 8천 원 이하, 매콤한 국물"
          value={text}
          disabled={IS_STATIC_DEMO}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        <button className="button primary" disabled={IS_STATIC_DEMO || asking !== null || text.trim() === ''}>보내기</button>
      </form>
      <p className="hint">
        AI가 메뉴 이름을 보고 골라 틀릴 수 있어요. 알레르기는 매장에 확인하고, 개인정보는 적지 마세요.
        {!IS_STATIC_DEMO && !username && <> <a href="#/login">로그인</a>하면 채팅 기록이 남아요.</>}
      </p>
    </section>
  );
}

function Answer({ turn, distances }: { turn: ChatTurn; distances: Record<string, number> }) {
  return (
    <div className="chat-answer">
      <p>{turn.message}</p>
      {turn.picks.length > 0 && (
        <ol className="picks">
          {turn.picks.map((pick, i) => {
            const distance = distances[pick.restaurantId];
            return (
              <li key={`${pick.restaurantId}/${pick.menuName}`}>
                <span className="pick-rank">{i + 1}</span>
                <div>
                  <p className="pick-name"><strong>{pick.menuName}</strong> <span>{pick.price.toLocaleString()}원</span></p>
                  <p>{pick.reason}</p>
                  <p className="hint">{pick.restaurantName}{distance !== undefined && ` · 직선거리 ${distance.toLocaleString()}m`}</p>
                </div>
                {pick.image && <img src={`${import.meta.env.BASE_URL}menu-images/${pick.image}`} alt="" width="240" height="240" loading="lazy" />}
              </li>
            );
          })}
        </ol>
      )}
      {turn.picks.length > 0 && turn.picks.length < MAX_PICKS && <p className="hint">조건에 맞는 메뉴를 {turn.picks.length}개만 찾았어요.</p>}
    </div>
  );
}
