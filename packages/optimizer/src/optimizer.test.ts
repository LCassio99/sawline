import { describe, expect, it } from 'vitest';
import { optimize, reusableOffcuts, STRATEGIES } from './optimizer';
import { quote, stockSavings } from './quote';
import type { CutPlan, PieceInput, Rect, SheetSpec, StockSheet } from './types';

const MDF: SheetSpec = { width: 2750, height: 1850, kerf: 3, trim: 10 };
let nextId = 1;
const piece = (label: string, width: number, height: number, quantity = 1, keepGrain = false): PieceInput => ({
  id: `p${nextId++}`, label, width, height, quantity, keepGrain,
});

/**
 * Property check for a whole plan:
 *  - every piece is inside the usable area of its sheet, and no two pieces overlap (kerf apart);
 *  - replaying the cuts in order, each cut splits exactly one current region edge to edge
 *    (a real guillotine sequence), and every piece ends up alone in a final region.
 */
function assertValid(plan: CutPlan, kerf: number) {
  for (const s of plan.sheets) {
    const area: Rect = { x: s.trim, y: s.trim, w: s.width - 2 * s.trim, h: s.height - 2 * s.trim };
    for (const p of s.placements) {
      expect(p.x >= area.x && p.y >= area.y && p.x + p.width <= area.x + area.w && p.y + p.height <= area.y + area.h).toBe(true);
    }
    for (let i = 0; i < s.placements.length; i++) {
      for (let j = i + 1; j < s.placements.length; j++) {
        const a = s.placements[i], b = s.placements[j];
        const apart =
          a.x + a.width + kerf <= b.x || b.x + b.width + kerf <= a.x ||
          a.y + a.height + kerf <= b.y || b.y + b.height + kerf <= a.y;
        expect(apart).toBe(true);
      }
    }
    let regions: Rect[] = [area];
    for (const c of s.cuts.filter((c) => c.kind === 'cut')) {
      const idx = regions.findIndex((r) =>
        c.orientation === 'V'
          ? c.y1 === r.y && c.y2 === r.y + r.h && c.x1 > r.x && c.x1 < r.x + r.w
          : c.x1 === r.x && c.x2 === r.x + r.w && c.y1 > r.y && c.y1 < r.y + r.h);
      expect(idx).toBeGreaterThanOrEqual(0);
      const r = regions[idx];
      const parts: Rect[] = c.orientation === 'V'
        ? [{ x: r.x, y: r.y, w: c.x1 - r.x, h: r.h }, { x: c.x1 + kerf, y: r.y, w: r.x + r.w - c.x1 - kerf, h: r.h }]
        : [{ x: r.x, y: r.y, w: r.w, h: c.y1 - r.y }, { x: r.x, y: c.y1 + kerf, w: r.w, h: r.y + r.h - c.y1 - kerf }];
      regions = [...regions.slice(0, idx), ...parts.filter((q) => q.w > 0 && q.h > 0), ...regions.slice(idx + 1)];
    }
    for (const p of s.placements) {
      expect(regions.some((r) => r.x === p.x && r.y === p.y && r.w === p.width && r.h === p.height)).toBe(true);
    }
  }
}

describe('optimize', () => {
  it('fits a kitchen cabinet on one sheet with a valid cutting sequence', () => {
    const plan = optimize([
      piece('Side', 720, 560, 2), piece('Base', 764, 560), piece('Shelf', 764, 540, 2),
      piece('Door', 718, 397, 2, true), piece('Back', 800, 720),
    ], MDF);
    expect(plan.newSheets).toBe(1);
    expect(plan.totalPieces).toBe(8);
    assertValid(plan, MDF.kerf);
  });

  it('is never worse than any single strategy', () => {
    const pieces = [piece('A', 1300, 900, 3), piece('B', 600, 450, 7), piece('C', 1800, 300, 2), piece('D', 400, 400, 9)];
    const best = optimize(pieces, MDF);
    expect(best.strategiesTried).toBe(STRATEGIES.length);
    for (const s of STRATEGIES) expect(best.newSheets).toBeLessThanOrEqual(optimize(pieces, MDF, { strategies: [s] }).newSheets);
  });

  it('respects grain and reports oversized pieces', () => {
    const plan = optimize([piece('Grain', 400, 1900, 2, true), piece('Huge', 3000, 2000), piece('Free', 400, 1900, 1)], { ...MDF, trim: 0 });
    expect(plan.unplaced.map((u) => u.label).sort()).toEqual(['Grain', 'Grain', 'Huge']);
    expect(plan.sheets.flatMap((s) => s.placements).every((p) => p.label !== 'Grain')).toBe(true);
  });

  it('adds four trim cuts to each new sheet', () => {
    expect(optimize([piece('P', 500, 500)], MDF).sheets[0].cuts.filter((c) => c.kind === 'trim')).toHaveLength(4);
  });

  it('rejects impossible sheets', () => {
    expect(() => optimize([], { ...MDF, trim: 2000 })).toThrow(RangeError);
    expect(() => optimize([], { ...MDF, kerf: -1 })).toThrow(RangeError);
  });

  it('keeps every plan valid over 300 random jobs, with and without stock (fuzz)', () => {
    let seed = 7;
    const rand = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) % n);
    for (let run = 0; run < 300; run++) {
      const sheet: SheetSpec = { width: 1200 + rand(1800), height: 800 + rand(1400), kerf: rand(6), trim: rand(20) };
      const list = Array.from({ length: 1 + rand(12) }, (_, i) => piece(`R${i}`, 20 + rand(900), 20 + rand(900), 1 + rand(4), rand(3) === 0));
      const stock: StockSheet[] = run % 2 ? Array.from({ length: rand(4) }, (_, i) => ({ id: `s${i}`, width: 100 + rand(1200), height: 100 + rand(800) })) : [];
      assertValid(optimize(list, sheet, { stock }), sheet.kerf);
    }
  });
});

describe('stock offcuts', () => {
  const stock: StockSheet[] = [{ id: 'big', width: 1200, height: 800 }, { id: 'small', width: 300, height: 300 }];

  it('fills offcuts in stock before opening a new sheet', () => {
    const plan = optimize([piece('Shelf', 560, 380, 4)], MDF, { stock });
    expect(plan.newSheets).toBe(0);
    expect(plan.stockUsed).toEqual(['big']);
    expect(plan.sheets[0].source).toEqual({ type: 'stock', stockId: 'big' });
  });

  it('leaves unused offcuts in stock (they are not part of the plan)', () => {
    const plan = optimize([piece('Shelf', 560, 380, 4)], MDF, { stock });
    expect(plan.stockUsed).not.toEqual(expect.arrayContaining(['small']));
    expect(plan.sheets).toHaveLength(1);
  });

  it('opens new sheets for what does not fit the offcuts', () => {
    const plan = optimize([piece('Side', 720, 560, 2), piece('Tall', 2000, 600, 1)], MDF, { stock });
    expect(plan.newSheets).toBe(1);
    expect(plan.stockUsed).toEqual(['big']);
  });

  it('finds reusable offcuts above a minimum size, in either orientation', () => {
    const plan = optimize([piece('P', 2730, 1000)], { ...MDF });
    const keep = reusableOffcuts(plan, { width: 300, height: 600 });
    expect(keep).toHaveLength(1);
    expect(keep[0]).toMatchObject({ sheetIndex: 0, width: 2730 });
    expect(reusableOffcuts(plan, { width: 2000, height: 2000 })).toEqual([]);
  });

  it('prices only new sheets and reports savings from stock', () => {
    const pieces = [piece('Shelf', 560, 380, 4)];
    const plan = optimize(pieces, MDF, { stock });
    const q = quote(plan, pieces, { sheet: 300, edgeBandingPerMeter: 4, cuttingPerMeter: 2 });
    expect(q.lines[0]).toEqual({ key: 'sheets', quantity: 0, amount: 0 });
    expect(stockSavings(plan, MDF, 300)).toBeCloseTo((4 * 560 * 380 * 300) / (2750 * 1850), 2);
  });
});
