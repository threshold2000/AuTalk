const modules = [
  { id: 'who-doing-what', name: '誰正在做什麼', emoji: '🐶', enabled: true },
  { id: 'what-where',     name: '什麼在哪裡',   emoji: '📦', enabled: true },
  { id: 'what-count',     name: '東西和數量',   emoji: '🍎', enabled: true },
  { id: 'who-feeling',    name: '誰的心情',     emoji: '😊', enabled: true },
  { id: 'what-color',     name: '什麼顏色',     emoji: '🎨', enabled: true },
  { id: 'money-count',    name: '算錢幣',       emoji: '💰', enabled: true },
  { id: 'trace-square',   name: '塗色練習',     emoji: '🖌️', enabled: true },
  { id: 'handwriting',    name: '寫字練習',     emoji: '✏️', enabled: true },
  { id: 'push-dots',      name: '推圓點',       emoji: '🔵', enabled: true },
];

export function renderHome(root) {
  const wrap = document.createElement('div');
  wrap.className = 'home';
  wrap.innerHTML = `
    <div class="home__header">
      <h1 class="home__title">語言練習</h1>
      <span class="home__version">v${__APP_VERSION__}</span>
    </div>
    <div class="home__grid"></div>
  `;
  const builtAt = new Date(__APP_BUILD_TIME__).toLocaleString('zh-TW', { hour12: false });
  wrap.querySelector('.home__version').title = `${__APP_COMMIT__} · ${builtAt}`;
  const grid = wrap.querySelector('.home__grid');

  modules.forEach((m) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `module-card ${m.enabled ? 'active' : 'disabled'}`;
    card.innerHTML = `
      <div class="module-card__emoji">${m.emoji}</div>
      <div>${m.name}</div>
      ${m.enabled ? '' : '<div style="font-size:0.7em;color:var(--muted);margin-top:0.5em;font-weight:400">即將推出</div>'}
    `;
    if (m.enabled) {
      card.addEventListener('click', () => {
        location.hash = '#/' + m.id;
      });
    }
    grid.appendChild(card);
  });

  root.appendChild(wrap);
}
