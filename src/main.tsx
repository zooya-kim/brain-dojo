import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// 폰트는 npm 패키지에서 직접 호스팅 (CDN 미사용)
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import './app/styles/global.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
