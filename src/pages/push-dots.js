import { createPushBoard } from '../components/push-board.js';

export function renderPushDots(root) {
  const wrap = document.createElement('div');
  wrap.className = 'practice practice--pushdots';
  wrap.innerHTML = `
    <div class="topbar">
      <button class="topbar__btn" id="back" type="button" aria-label="回首頁">
        <svg class="topbar__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12H5" />
          <path d="M12 5l-7 7 7 7" />
        </svg>
        <svg class="topbar__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 12l9-9 9 9" />
          <path d="M5 10v10a1 1 0 0 0 1 1h3v-6h6v6h3a1 1 0 0 0 1-1V10" />
        </svg>
      </button>
    </div>
    <div class="practice__main">
      <div class="center-col">
        <div class="figure-slot"></div>
      </div>
      <div class="right-col right-col--stack">
        <button class="next-btn" id="shake" type="button">
          <span class="next-btn__label">抖動</span>
          <svg class="next-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="8" y="4" width="8" height="16" rx="1.5" />
            <path d="M4 8l-2 2 2 2-2 2" />
            <path d="M20 8l2 2-2 2 2 2" />
          </svg>
        </button>
        <button class="next-btn" id="restart" type="button">
          <span class="next-btn__label">重來</span>
          <svg class="next-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 12a9 9 0 1 0 3-6.7" />
            <path d="M3 4v5h5" />
          </svg>
        </button>
      </div>
    </div>
  `;

  const board = createPushBoard();
  wrap.querySelector('.figure-slot').appendChild(board.el);

  wrap.querySelector('#shake').addEventListener('click', () => board.shake());
  wrap.querySelector('#restart').addEventListener('click', () => board.reset());
  wrap.querySelector('#back').addEventListener('click', () => { location.hash = '#/'; });

  root.appendChild(wrap);
}
