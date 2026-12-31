/**
 * Guillotine packer: one deterministic run for one strategy.
 *
 * Panel saws cut from edge to edge, so every cut splits one rectangle into two. The packer
 * keeps a list of free rectangles per sheet. Placing a piece in the corner of a free
 * rectangle produces at most two cuts, and the free rectangle is replaced by the (at most)
 * two rectangles those cuts leave behind.
 *
 * A rectangle is only split after the cut that created it, so recording cuts in creation
 * order yields a valid cutting sequence for the saw operator.
 *
 * Offcuts in stock are opened first, so they are used before any new sheet.
 */
import type { Cut, PieceInput, Rect, SheetLayout, SheetSource, SheetSpec, StockSheet, Strategy } from './types';

export interface Item {
  pieceId: string;
  label: string;
  width: number;
  height: number;
  keepGrain: boolean;
}

interface WorkSheet extends SheetLayout {
  free: Rect[];
}

interface Candidate {
  sheet: number;
  rect: number;
  w: number;
  h: number;
  rotated: boolean;
  score: number;
}

export interface PackResult {
  sheets: SheetLayout[];
  unplaced: Item[];
}

const SORTERS: Record<Strategy['sort'], (a: Item, b: Item) => number> = {
  area: (a, b) => b.width * b.height - a.width * a.height,
  longSide: (a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height),
  perimeter: (a, b) => b.width + b.height - (a.width + a.height),
  width: (a, b) => b.width - a.width,
  height: (a, b) => b.height - a.height,
};

/** Lower is better. */
const FIT: Record<Strategy['fit'], (r: Rect, w: number, h: number) => number> = {
  shortSide: (r, w, h) => Math.min(r.w - w, r.h - h),
  longSide: (r, w, h) => Math.max(r.w - w, r.h - h),
  area: (r, w, h) => r.w * r.h - w * h,
};

export function expand(pieces: PieceInput[]): Item[] {
  return pieces.flatMap((p) =>
    p.width > 0 && p.height > 0
      ? Array.from({ length: Math.max(0, Math.floor(p.quantity)) }, () => ({
          pieceId: p.id,
          label: p.label,
          width: p.width,
          height: p.height,
          keepGrain: p.keepGrain,
        }))
      : [],
  );
}

export function usableArea(sheet: SheetSpec): Rect {
  return { x: sheet.trim, y: sheet.trim, w: sheet.width - 2 * sheet.trim, h: sheet.height - 2 * sheet.trim };
}

function newSheet(sheet: SheetSpec): WorkSheet {
  const { width: W, height: H, trim: t } = sheet;
  const cuts: Cut[] =
    t > 0
      ? [
          { kind: 'trim', orientation: 'H', x1: 0, y1: t, x2: W, y2: t, length: W },
          { kind: 'trim', orientation: 'H', x1: 0, y1: H - t, x2: W, y2: H - t, length: W },
          { kind: 'trim', orientation: 'V', x1: t, y1: t, x2: t, y2: H - t, length: H - 2 * t },
          { kind: 'trim', orientation: 'V', x1: W - t, y1: t, x2: W - t, y2: H - t, length: H - 2 * t },
        ]
      : [];
  return sheetOf({ type: 'new' }, W, H, t, cuts, usableArea(sheet));
}

function stockSheet(s: StockSheet): WorkSheet {
  return sheetOf({ type: 'stock', stockId: s.id }, s.width, s.height, 0, [], { x: 0, y: 0, w: s.width, h: s.height });
}

function sheetOf(source: SheetSource, width: number, height: number, trim: number, cuts: Cut[], area: Rect): WorkSheet {
  return { source, width, height, trim, placements: [], cuts, offcuts: [], usedArea: 0, free: [area] };
}

const fitsIn = (r: Rect, item: Item) =>
  (item.width <= r.w && item.height <= r.h) || (!item.keepGrain && item.height <= r.w && item.width <= r.h);

export function pack(items: Item[], sheet: SheetSpec, strategy: Strategy, stock: StockSheet[] = []): PackResult {
  const area = usableArea(sheet);
  const queue = [...items].sort((a, b) => SORTERS[strategy.sort](a, b) || SORTERS.area(a, b));
  // Smallest offcuts first: they are the hardest to use later, so fill them while we can.
  const sheets: WorkSheet[] = [...stock].sort((a, b) => a.width * a.height - b.width * b.height).map(stockSheet);
  const unplaced: Item[] = [];

  for (const item of queue) {
    let best = findBest(sheets, item, strategy);
    if (best === null) {
      if (!fitsIn(area, item)) {
        unplaced.push(item);
        continue;
      }
      sheets.push(newSheet(sheet));
      best = findBest(sheets, item, strategy);
      if (best === null) {
        unplaced.push(item); // unreachable: the item fits an empty sheet (checked above)
        continue;
      }
    }

    const s = sheets[best.sheet];
    const r = s.free[best.rect];
    s.placements.push({ pieceId: item.pieceId, label: item.label, x: r.x, y: r.y, width: best.w, height: best.h, rotated: best.rotated });
    s.usedArea += best.w * best.h;
    const { rects, cuts } = split(r, best.w, best.h, sheet.kerf, strategy.split);
    s.free.splice(best.rect, 1, ...rects);
    s.cuts.push(...cuts);
  }

  return {
    // Offcuts nobody used stay in stock: they are not part of the plan.
    sheets: sheets
      .filter((s) => s.placements.length > 0)
      .map(({ free, ...layout }) => ({ ...layout, offcuts: [...free].sort((a, b) => b.w * b.h - a.w * a.h) })),
    unplaced,
  };
}

function findBest(sheets: WorkSheet[], item: Item, strategy: Strategy): Candidate | null {
  const orientations: [number, number, boolean][] = [[item.width, item.height, false]];
  if (!item.keepGrain && item.width !== item.height) orientations.push([item.height, item.width, true]);

  let best: Candidate | null = null;
  // Earlier sheets first (stock, then new sheets in order): a new sheet opens only when nothing fits.
  for (let s = 0; s < sheets.length; s++) {
    const free = sheets[s].free;
    for (let i = 0; i < free.length; i++) {
      const r = free[i];
      for (const [w, h, rotated] of orientations) {
        if (w > r.w || h > r.h) continue;
        const score = FIT[strategy.fit](r, w, h);
        if (best === null || score < best.score) best = { sheet: s, rect: i, w, h, rotated, score };
      }
    }
    if (best !== null) break;
  }
  return best;
}

/**
 * Split free rectangle `r` after placing a w×h piece in its top-left corner.
 * The kerf strip next to each cut belongs to neither side.
 */
export function split(r: Rect, w: number, h: number, kerf: number, rule: Strategy['split']) {
  const usedW = Math.min(w + kerf, r.w);
  const usedH = Math.min(h + kerf, r.h);
  const leftW = r.w - usedW;
  const leftH = r.h - usedH;

  let horizontalFirst: boolean;
  if (rule === 'shorterAxis') horizontalFirst = leftW < leftH;
  else if (rule === 'longerAxis') horizontalFirst = leftW >= leftH;
  else horizontalFirst = leftW * r.h < r.w * leftH; // keep the biggest possible leftover whole

  const rects: Rect[] = [];
  const cuts: Cut[] = [];
  const hCut = (x1: number, x2: number): Cut => ({ kind: 'cut', orientation: 'H', x1, y1: r.y + h, x2, y2: r.y + h, length: x2 - x1 });
  const vCut = (y1: number, y2: number): Cut => ({ kind: 'cut', orientation: 'V', x1: r.x + w, y1, x2: r.x + w, y2, length: y2 - y1 });

  if (horizontalFirst) {
    if (h < r.h) cuts.push(hCut(r.x, r.x + r.w));
    if (w < r.w) cuts.push(vCut(r.y, r.y + h));
    rects.push({ x: r.x + usedW, y: r.y, w: leftW, h }, { x: r.x, y: r.y + usedH, w: r.w, h: leftH });
  } else {
    if (w < r.w) cuts.push(vCut(r.y, r.y + r.h));
    if (h < r.h) cuts.push(hCut(r.x, r.x + w));
    rects.push({ x: r.x + usedW, y: r.y, w: leftW, h: r.h }, { x: r.x, y: r.y + usedH, w, h: leftH });
  }
  return { rects: rects.filter((q) => q.w > 0 && q.h > 0), cuts };
}
