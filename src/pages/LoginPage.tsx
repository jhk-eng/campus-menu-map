import { useState, type FormEvent } from 'react';
import { authenticate } from '../services/AccountService';
import { ACCOUNT_LIMITS, validateAccount, type Account, type AccountErrors } from '../types/Account';

export function LoginPage({ onEnter }: { onEnter: (account: Account) => void }) {
  const [kind, setKind] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<AccountErrors>({});
  const [failure, setFailure] = useState('');
  const [sending, setSending] = useState(false);
  const isSignup = kind === 'signup';
  const title = isSignup ? '회원가입' : '로그인';

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending) return;
    const found = validateAccount({ username: username.trim(), password });
    setErrors(found);
    setFailure('');
    const firstInvalid = Object.keys(found)[0];
    if (firstInvalid) return event.currentTarget.querySelector<HTMLElement>(`[name="${firstInvalid}"]`)?.focus();
    setSending(true);
    try {
      onEnter(await authenticate(kind, username.trim(), password));
      window.location.hash = '#/';
    } catch (error) {
      setFailure((error as Error).message);
      setSending(false);
    }
  };

  return (
    <div className="page">
      <h1>{title}</h1>
      <p>로그인하지 않아도 메뉴 찾기와 AI 추천을 쓸 수 있어요. 로그인하면 골라둔 필터와 AI 채팅 기록이 다음에도 그대로 남아요.</p>
      <form className="form" onSubmit={onSubmit} noValidate>
        <label>
          아이디
          <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={ACCOUNT_LIMITS.usernameMax} value={username} aria-invalid={Boolean(errors.username)} aria-describedby={errors.username ? 'username-help' : undefined} onChange={(e) => setUsername(e.target.value)} />
        </label>
        {errors.username && <p id="username-help" className="field-error">{errors.username}</p>}
        <label>
          비밀번호
          <input name="password" type="password" autoComplete={isSignup ? 'new-password' : 'current-password'} maxLength={ACCOUNT_LIMITS.passwordMax} value={password} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password || isSignup ? 'password-help' : undefined} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {(errors.password || isSignup) && (
          <p id="password-help" className={errors.password ? 'field-error' : 'hint'}>
            {errors.password ?? `${ACCOUNT_LIMITS.passwordMin}자 이상. 비밀번호 찾기 기능이 없으니 잊지 않게 적어두세요.`}
          </p>
        )}
        {failure && <p className="notice error" role="alert">{failure}</p>}
        <button className="button primary" disabled={sending}>{sending ? '확인하는 중…' : title}</button>
      </form>
      <p>
        {isSignup ? '이미 계정이 있나요?' : '계정이 없나요?'}{' '}
        <button className="link" onClick={() => { setKind(isSignup ? 'login' : 'signup'); setErrors({}); setFailure(''); }}>
          {isSignup ? '로그인하기' : '회원가입하기'}
        </button>
      </p>
    </div>
  );
}
