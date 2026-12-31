/**
 * Multi-strategy optimizer.
 *
 * No single packing heuristic wins on every cut list, so the packer runs with every
 * combination of piece order × fit rule × split rule (5 × 3 × 3 = 45 runs) and the best
 * layout is kept. "Best" means, in order:
 *   1. fewest pieces left unplaced,
 *   2. fewest NEW sheets (offcuts in stock are free material),
 *   3. the largest reusable offcut (waste in one big piece is worth money, slivers aren't),
 *   4. the fewest cuts (less saw time).
 */
import { expand, pack, type PackResult } from './packer';
import type { CutPlan, OptimizeOptions, PieceInput, Rect, SheetSpec, Strategy } from './types';

export const STRATEGIES: Strategy[] = (['area', 'longSide', 'perimeter', 'width', 'height'] as const).flatMap((sort) =>
  (['shortSide', 'longSide', 'area'] as const).flatMap((fit) =>
    (['shorterAxis', 'longerAxis', 'maxArea'] as const).map((split) => ({ sort, fit, split })),
  ),
);

export function validateSheet(sheet: SheetSpec): void {
  if (![sheet.width, sheet.height, sheet.kerf, sheet.trim].every(Number.isFinite)) throw new RangeError('invalid number');
  if (sheet.kerf < 0 || sheet.trim < 0) throw new RangeError('kerf and trim must be >= 0');
  if (sheet.width - 2 * sheet.trim <= 0 || sheet.height - 2 * sheet.trim <= 0) throw new RangeError('trim is larger than the sheet');
}

const area = (r: Rect | undefined) => (r ? r.w * r.h : 0);

function score(r: PackResult): number[] {
  const newSheets = r.sheets.filter((s) => s.source.type === 'new').length;
  const largest = Math.max(0, ...r.sheets.map((s) => area(s.offcuts[0])));
  const cuts = r.sheets.reduce((n, s) => n + s.cuts.length, 0);
  return [r.unplaced.length, newSheets, -largest, cuts];
}

function better(a: number[], b: number[]): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function optimize(pieces: PieceInput[], sheet: SheetSpec, options: OptimizeOptions = {}): CutPlan {
  validateSheet(sheet);
  const strategies = options.strategies ?? STRATEGIES;
  const stock = (options.stock ?? []).filter((s) => s.width > 0 && s.height > 0);
  const started = now();
  const items = expand(pieces);

  let best: PackResult = { sheets: [], unplaced: [] };
  let bestScore: number[] | null = null;
  let bestStrategy = strategies[0];
  for (const strategy of strategies) {
    const result = pack(items, sheet, strategy, stock);
    const s = score(result);
    if (bestScore === null || better(s, bestScore)) {
      best = result;
      bestScore = s;
      bestStrategy = strategy;
    }
  }

  const sheetArea = best.sheets.reduce((sum, s) => sum + s.width * s.height, 0);
  const used = best.sheets.reduce((sum, s) => sum + s.usedArea, 0);
  const cuts = best.sheets.flatMap((s) => s.cuts.filter((c) => c.kind === 'cut'));

  return {
    sheets: best.sheets,
    unplaced: best.unplaced.map(({ pieceId, label, width, height }) => ({ pieceId, label, width, height })),
    totalPieces: items.length - best.unplaced.length,
    newSheets: best.sheets.filter((s) => s.source.type === 'new').length,
    stockUsed: best.sheets.flatMap((s) => (s.source.type === 'stock' ? [s.source.stockId] : [])),
    utilization: sheetArea ? used / sheetArea : 0,
    cutCount: cuts.length,
    cutLength: cuts.reduce((sum, c) => sum + c.length, 0),
    strategy: bestStrategy,
    strategiesTried: strategies.length,
    solveMs: Math.round((now() - started) * 10) / 10,
  };
}

/**
 * Leftovers worth putting back in stock: at least `min` on both sides (in either
 * orientation). Everything smaller is waste.
 */
export function reusableOffcuts(plan: CutPlan, min: { width: number; height: number }) {
  const lo = Math.min(min.width, min.height);
  const hi = Math.max(min.width, min.height);
  return plan.sheets.flatMap((s, sheetIndex) =>
    s.offcuts
      .filter((r) => Math.min(r.w, r.h) >= lo && Math.max(r.w, r.h) >= hi)
      .map((r) => ({ sheetIndex, width: r.w, height: r.h })),
  );
}
