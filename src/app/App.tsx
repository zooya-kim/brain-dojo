import type { Round } from '../core/types';
import { useRoute } from './router';
import { CloudProvider } from './cloud/CloudContext';
import { SaveProvider, useSave } from './SaveContext';
import { Account, AccountLink } from './screens/Account';
import { Home } from './screens/Home';
import { PlaySingle } from './screens/PlaySingle';
import { PracticeHome, PracticePlay } from './screens/Practice';
import { Result } from './screens/Result';
import { RoundScreen } from './screens/RoundScreen';
import { Stats } from './screens/Stats';
import { TechniqueDetail, TechniqueList, TechniquePractice } from './screens/Techniques';

function Shell() {
  const route = useRoute();
  const { data, update, storageOk } = useSave();
  const [page, arg] = route;
  let body: React.ReactNode;
  if (page === 'round' && ['1', '2', '3', '4'].includes(arg)) body = <RoundScreen round={Number(arg) as Round} />;
  else if (page === 'result') body = <Result index={Number(arg)} />;
  else if (page === 'techniques' && arg) body = <TechniqueDetail id={arg} />;
  else if (page === 'techniques') body = <TechniqueList />;
  else if (page === 'technique-practice' && arg) body = <TechniquePractice id={arg} />;
  else if (page === 'practice' && arg) {
    const r = Number(route[2]);
    body = <PracticePlay type={arg} round={([1, 2, 3, 4].includes(r) ? r : 1) as Round} />;
  }
  else if (page === 'practice') body = <PracticeHome />;
  else if (page === 'stats') body = <Stats />;
  else if (page === 'account') body = <Account />;
  else if (page === 'play') {
    const r = Number(route[2]);
    body = <PlaySingle type={arg} round={([1, 2, 3, 4].includes(r) ? r : 1) as Round} n={Math.max(1, Number(route[3]) || 1)} />;
  }
  else body = <Home />;
  const dark = data.settings.theme === 'dark';
  return (
    <div className="app">
      <div className="topbar">
        <a href="#/" className="brand">두뇌 연습실</a>
        {!storageOk && <span className="warn-badge" title="브라우저 저장소를 쓸 수 없어 이 기기에 저장되지 않아요. 창을 닫으면 진행이 사라져요.">이 기기에 저장되지 않아요</span>}
        <AccountLink />
        <button
          className="icon-btn"
          onClick={() => update((d) => ({ ...d, settings: { ...d.settings, theme: dark ? 'light' : 'dark' } }))}
          aria-label={dark ? '라이트 모드로' : '다크 모드로'}
          title={dark ? '라이트 모드로' : '다크 모드로'}
        >
          {dark ? '☀︎' : '☾'}
        </button>
      </div>
      <main>{body}</main>
    </div>
  );
}

export function App() {
  return (
    <SaveProvider>
      <CloudProvider>
        <Shell />
      </CloudProvider>
    </SaveProvider>
  );
}
