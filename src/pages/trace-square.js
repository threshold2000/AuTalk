import { createTracePad } from '../components/trace-pad.js';

export function renderTraceSquare(root) {
  const wrap = document.createElement('div');
  wrap.className = 'practice practice--tracepad';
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
        <div class="figure-slot"></div>
      </div>
      <div class="right-col right-col--stack">
        <button class="next-btn" id="clear" type="button">
          <span class="next-btn__label">清空</span>
          <svg class="next-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M3 6h18" />
            <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
            <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
          </svg>
        </button>
      </div>
    </div>
  `;

  const state = { opacity: 'solid', brush: 'medium', shape: 'square' };

  const figSlot = wrap.querySelector('.figure-slot');
  const pad = createTracePad({ brush: state.brush, opacity: state.opacity, shape: state.shape });
  figSlot.appendChild(pad);

  // Mutually-exclusive toggle groups, each boxed: opacity and brush size on
  // the left, brush shape on the right above 清空.
  const makeGroup = (options, key, apply) => {
    const box = document.createElement('div');
    box.className = 'toggle-group';
    const btns = {};
    for (const o of options) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'toggle toggle--block' + (state[key] === o.id ? ' on' : '');
      b.innerHTML = `<span class="toggle__dot"></span><span>${o.label}</span>`;
      b.addEventListener('click', () => {
        if (state[key] === o.id) return;
        state[key] = o.id;
        for (const id in btns) btns[id].classList.toggle('on', id === o.id);
        apply(o.id);
      });
      box.appendChild(b);
      btns[o.id] = b;
    }
    return box;
  };
  wrap.querySelector('.left-col').append(
    makeGroup(
      [{ id: 'solid', label: '全黑' }, { id: 'translucent', label: '半透明' }],
      'opacity',
      (v) => pad.setOpacity(v),
    ),
    makeGroup(
      [{ id: 'large', label: '大筆刷' }, { id: 'medium', label: '中筆刷' }, { id: 'small', label: '小筆刷' }],
      'brush',
      (v) => pad.setBrush(v),
    ),
  );
  wrap.querySelector('.right-col').prepend(
    makeGroup(
      [{ id: 'square', label: '方形' }, { id: 'round', label: '圓形' }],
      'shape',
      (v) => pad.setShape(v),
    ),
  );

  wrap.querySelector('#back').addEventListener('click', () => {
    location.hash = '#/';
  });

  wrap.querySelector('#clear').addEventListener('click', () => {
    pad.reset();
  });

  root.appendChild(wrap);
}
