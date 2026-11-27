// Noto Sans KR 가변 글꼴(굵기 100~900, woff2만). 400/500/700/800을 이 하나로 써요.
import '@fontsource-variable/noto-sans-kr';
import './styles/tokens.css';
import './styles/base.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

const root = document.getElementById('root');
if (!root) throw new Error('#root가 없어요');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
