// Reward overlay shared by 塗色練習 and 寫字練習: a "太棒了！" badge with a
// wobbling star and repeating confetti bursts, plus a chime and the phrase
// spoken. It stays until clearReward() (清空 / 下一組).

export function showReward(container) {
  clearReward(container);
  const layer = document.createElement('div');
  layer.className = 'reward';
  const size = container.getBoundingClientRect();
  const reach = Math.min(size.width, size.height);
  const colors = ['#ff6b6b', '#ffd93d', '#6bcb77', '#4d96ff', '#ff8fd8', '#ff9f43'];
  for (let i = 0; i < 40; i++) {
    const bit = document.createElement('span');
    bit.className = 'reward__confetti';
    const angle = Math.random() * Math.PI * 2;
    const dist = reach * (0.25 + Math.random() * 0.3);
    bit.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    bit.style.setProperty('--dy', `${Math.sin(angle) * dist + reach * 0.15}px`);
    bit.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    bit.style.background = colors[i % colors.length];
    bit.style.animationDelay = `${(Math.random() * 0.3).toFixed(2)}s`;
    layer.appendChild(bit);
  }
  const badge = document.createElement('div');
  badge.className = 'reward__badge';
  badge.innerHTML = '<span class="reward__star">⭐</span><span>太棒了！</span>';
  layer.appendChild(badge);
  container.appendChild(layer);
  cheer();
  return layer;
}

export function clearReward(container) {
  container.querySelector(':scope > .reward')?.remove();
}

// A quick rising chime, then "太棒了" spoken.
function cheer() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      const ac = new Ctx();
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = 'triangle';
        o.frequency.value = freq;
        const t = ac.currentTime + i * 0.12;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t);
        o.stop(t + 0.4);
      });
      setTimeout(() => ac.close?.(), 1200);
    }
  } catch (_) { /* no audio */ }
  try {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance('太棒了');
      u.lang = 'zh-TW';
      u.pitch = 1.3;
      window.speechSynthesis.speak(u);
    }
  } catch (_) { /* no speech */ }
}
