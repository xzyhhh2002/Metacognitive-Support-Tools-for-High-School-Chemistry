import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { installQaHooks } from './lib/qa';
import './index.css';

// 仅在 ?debug=1 时挂载验收钩子（证明师生共用同一判定规则）
installQaHooks();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);