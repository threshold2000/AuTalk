import { createWritingGrid } from '../components/writing-grid.js';
import { showReward, clearReward } from '../components/reward.js';
import { DIGITS, LETTERS, LOWER_LETTERS, CHINESE } from '../data/handwriting-chars.js';

const MODES = [
  { id: 'digits',  label: '數字' },
  { id: 'upper',   label: '大寫' },
  { id: 'lower',   label: '小寫' },
  { id: 'chinese', label: '中文' },
];

function pool(mode) {
  if (mode === 'digits') return DIGITS;
  if (mode === 'upper')  return LETTERS;
  if (mode === 'lower')  return LOWER_LETTERS;
  return CHINESE;
}

function pickDemos(mode, n) {
  const src = [...pool(mode)];
  for (let i = src.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [src[i], src[j]] = [src[j], src[i]];
  }
  return src.slice(0, n);
}

export function renderHandwriting(root) {
  const state = { mode: 'digits' };

  const wrap = document.createElement('div');
  wrap.className = 'practice practice--writing';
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
      <div class="left-col"></div>
      <div class="center-col">
        <div class="writing-slot"></div>
      </div>
      <div class="right-col">
        <button class="next-btn" id="next" type="button">
          <span class="next-btn__label">下一組</span>
          <svg class="next-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 12h14" />
            <path d="M13 6l6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  `;

  // Every practice cell written well (green) → 過關: reward until 下一組.
  const slot = wrap.querySelector('.writing-slot');
  let solvedCount = 0;
  const grid = createWritingGrid({
    cols: 9,
    rows: 6,
    onSolved: () => {
      solvedCount++;
      if (solvedCount === grid.practiceCells.length) showReward(slot);
    },
  });
  slot.appendChild(grid.el);

  const refresh = () => {
    clearReward(slot);
    solvedCount = 0;
    const charPool = pool(state.mode);
    const demos = pickDemos(state.mode, grid.rows.length);
    grid.rows.forEach((row, i) => {
      const ch = demos[i] ?? '';
      row.demo.setDemo(ch);
      for (const cell of row.cells) {
        cell.reset();
        cell.setTarget(ch, charPool);
      }
    });
  };
  refresh();

  const modeGroup = document.createElement('div');
  modeGroup.className = 'toggle-group';
  wrap.querySelector('.left-col').appendChild(modeGroup);
  const modeBtns = {};
  for (const m of MODES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toggle toggle--block' + (state.mode === m.id ? ' on' : '');
    b.innerHTML = `<span class="toggle__dot"></span><span>${m.label}</span>`;
    b.addEventListener('click', () => {
      if (state.mode === m.id) return;
      state.mode = m.id;
      for (const id in modeBtns) modeBtns[id].classList.toggle('on', id === state.mode);
      refresh();
    });
    modeGroup.appendChild(b);
    modeBtns[m.id] = b;
  }

  wrap.querySelector('#next').addEventListener('click', refresh);
  wrap.querySelector('#back').addEventListener('click', () => { location.hash = '#/'; });

  root.appendChild(wrap);
}
