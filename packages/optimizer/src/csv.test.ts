import { describe, expect, it } from 'vitest';
import { parseCsv, toCsv } from './csv';

describe('parseCsv', () => {
  it('reads a spreadsheet paste (tabs, header, decimal comma, grain flags)', () => {
    const text = 'Peça\tLargura\tAltura\tQtd\tVeio\nLateral\t720\t560\t2\tsim\nPorta\t718,4\t397\t2\t\n';
    const { rows, errors } = parseCsv(text);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      { label: 'Lateral', width: 720, height: 560, quantity: 2, keepGrain: true },
      { label: 'Porta', width: 718, height: 397, quantity: 2, keepGrain: false },
    ]);
  });

  it('handles semicolons, quotes and a default quantity of 1', () => {
    const { rows } = parseCsv('"Shelf; top";764;540\nBack;790;715;1;no');
    expect(rows.map((r) => [r.label, r.quantity])).toEqual([['Shelf; top', 1], ['Back', 1]]);
  });

  it('reports bad lines by number and keeps the good ones', () => {
    const { rows, errors } = parseCsv('A,100,200\nB,abc,200\nC,100');
    expect(rows.map((r) => r.label)).toEqual(['A']);
    expect(errors).toEqual([{ line: 2, reason: 'number' }, { line: 3, reason: 'columns' }]);
  });

  it('round-trips through toCsv', () => {
    const rows = [{ label: 'Side, left', width: 720, height: 560, quantity: 2, keepGrain: true }];
    expect(parseCsv(toCsv(rows)).rows).toEqual(rows);
  });
});
