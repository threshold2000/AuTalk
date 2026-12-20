import { createWriteCell } from './write-cell.js';

export function createWritingGrid({ cols = 9, rows = 6, onSolved = null } = {}) {
  const el = document.createElement('div');
  el.className = 'writing-grid';
  el.style.setProperty('--wg-cols', cols);

  const demoCells = [];
  const practiceCells = [];
  const gridRows = []; // { demo, cells } — the practice cells copy the row's demo
  for (let r = 0; r < rows; r++) {
    const row = { demo: null, cells: [] };
    for (let c = 0; c < cols; c++) {
      if (c === 0) {
        const cell = createWriteCell({ demo: ' ' });
        el.appendChild(cell.el);
        demoCells.push(cell);
        row.demo = cell;
      } else {
        const cell = createWriteCell({ onSolved });
        el.appendChild(cell.el);
        practiceCells.push(cell);
        row.cells.push(cell);
      }
    }
    gridRows.push(row);
  }
  return { el, demoCells, practiceCells, rows: gridRows };
}
