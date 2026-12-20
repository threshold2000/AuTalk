import { renderHome } from './pages/home.js';
import { renderWhoDoingWhat } from './pages/who-doing-what.js';
import { renderWhatWhere } from './pages/what-where.js';
import { renderWhatCount } from './pages/what-count.js';
import { renderWhoFeeling } from './pages/who-feeling.js';
import { renderWhatColor } from './pages/what-color.js';
import { renderMoneyCount } from './pages/money-count.js';
import { renderTraceSquare } from './pages/trace-square.js';
import { renderHandwriting } from './pages/handwriting.js';

const routes = {
  '': renderHome,
  '/': renderHome,
  '/who-doing-what': renderWhoDoingWhat,
  '/what-where': renderWhatWhere,
  '/what-count': renderWhatCount,
  '/who-feeling': renderWhoFeeling,
  '/what-color': renderWhatColor,
  '/money-count': renderMoneyCount,
  '/trace-square': renderTraceSquare,
  '/handwriting': renderHandwriting,
};

function route() {
  const root = document.getElementById('app');
  root.innerHTML = '';
  const hash = location.hash.replace(/^#/, '') || '/';
  const handler = routes[hash] || renderHome;
  handler(root);
}

window.addEventListener('hashchange', route);
window.addEventListener('DOMContentLoaded', route);

// Register the service worker only in production — in `vite dev` we don't want
// it intercepting HMR. It gives the standalone iPad PWA a reliable update
// path: HTML goes through network-first so each open gets the latest build.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => { /* registration failed — site still works without it */ });
  });
}
