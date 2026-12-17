/** 계정 화면 (#/account): 간편 로그인, 동기화 상태, 로그아웃, 계정 기록 삭제 */
import { useState } from 'react';
import { useCloud } from '../cloud/CloudContext';
import { cloudConfig, PROVIDER_KO, type LoginProvider } from '../cloud/config';

const timeText = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const LABEL: Record<LoginProvider, string> = {
  google: 'Google로 계속하기',
  kakao: '카카오로 시작하기',
  naver: '네이버로 시작하기',
};

export function Account() {
  const c = useCloud();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  if (!c.enabled) {
    return (
      <div className="page">
        <a href="#/" className="back-link">← 시작 화면</a>
        <h1>계정</h1>
        <p className="muted">계정 저장은 아직 준비 중이에요. 지금은 기록이 이 기기의 브라우저에만 저장돼요.</p>
      </div>
    );
  }

  return (
    <div className="page account">
      <a href="#/" className="back-link">← 시작 화면</a>
      <h1>계정</h1>

      {c.status === 'loading' ? (
        <div className="loading">확인하는 중…</div>
      ) : !c.user ? (
        <>
          <p className="muted">
            로그인하면 기록이 계정에 저장돼요. 휴대폰과 PC에서 이어서 풀 수 있고, 브라우저 기록을 지워도 남아요.
            지금 이 기기에 있는 기록도 그대로 계정으로 옮겨져요.
          </p>
          <div className="login-list">
            {cloudConfig.providers.map((p) => (
              <button key={p} className={`login-btn login-${p}`} disabled={busy} onClick={() => run(() => c.login(p))}>
                {LABEL[p]}
              </button>
            ))}
          </div>
          {c.error && <p className="msg bad">{c.error}</p>}
          <p className="muted small">
            로그인 서비스에서 받은 이름·이메일은 이 화면에 표시하는 데만 쓰고, 계정에는 퍼즐 기록(라운드 결과, 연습 기록, 진행 상황)만 저장해요.
          </p>
        </>
      ) : (
        <>
          <div className="account-card">
            <div>
              <b>{c.user.name}</b>
              <span className="muted small">
                {PROVIDER_KO[c.user.provider as LoginProvider] ?? c.user.provider} 계정{c.user.email ? ` · ${c.user.email}` : ''}
              </span>
            </div>
            <span className={`sync-state ${c.status}`}>
              {c.status === 'syncing' ? '동기화 중…' : c.status === 'error' ? '동기화 실패' : c.lastSync ? `동기화됨 ${timeText(c.lastSync)}` : '대기 중'}
            </span>
          </div>
          {c.error && <p className="msg bad">{c.error}</p>}
          <p className="muted small">기록은 바뀔 때마다 몇 초 안에, 그리고 화면을 떠날 때 계정에 올라가요. 다른 기기에서 푼 기록은 이 화면으로 돌아올 때 합쳐져요.</p>
          <div className="row-actions">
            <button className="btn" disabled={busy || c.status === 'syncing'} onClick={() => run(c.syncNow)}>지금 동기화</button>
            <button className="btn" disabled={busy} onClick={() => run(c.logout)}>로그아웃</button>
          </div>
          <p className="muted small">로그아웃해도 이 기기의 기록은 남아요.</p>

          <div className="danger-zone">
            {confirmDelete ? (
              <span className="inline-confirm">
                계정에 저장된 기록을 지우고 로그아웃해요. 되돌릴 수 없어요. (이 기기의 기록은 남아요)
                <button className="btn small danger" disabled={busy} onClick={() => run(c.deleteCloud)}>계정 기록 삭제</button>
                <button className="btn small" onClick={() => setConfirmDelete(false)}>취소</button>
              </span>
            ) : (
              <button className="btn ghost small" onClick={() => setConfirmDelete(true)}>계정에 저장된 기록 삭제…</button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** 상단 막대의 작은 계정 링크 (계정 기능이 꺼져 있으면 안 보임) */
export function AccountLink() {
  const c = useCloud();
  if (!c.enabled) return null;
  const label = c.user ? c.user.name : '로그인';
  return (
    <a href="#/account" className={`account-link${c.status === 'error' ? ' err' : ''}`} title={c.user ? '계정·동기화' : '로그인하고 기록을 계정에 저장'}>
      {label}
    </a>
  );
}
