import { createWriteCell } from './write-cell.js';

export function createWritingGrid({ cols = 11, rows = 5 } = {}) {
  const el = document.createElement('div');
  el.className = 'writing-grid';
  el.style.setProperty('--wg-cols', cols);

  const demoCells = [];
  const practiceCells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c === 0) {
        const cell = createWriteCell({ demo: ' ' });
        el.appendChild(cell.el);
        demoCells.push(cell);
      } else {
        const cell = createWriteCell();
        el.appendChild(cell.el);
        practiceCells.push(cell);
      }
    }
  }
  return { el, demoCells, practiceCells };
}
