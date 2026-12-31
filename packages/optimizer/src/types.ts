export interface PieceInput {
  /** Stable id of the part this piece came from (links drawing ↔ table ↔ labels). */
  id: string;
  label: string;
  width: number; // mm
  height: number; // mm
  quantity: number;
  /** When true the piece keeps its orientation (wood grain / pattern direction). */
  keepGrain: boolean;
}

/** A full, new sheet of a material. */
export interface SheetSpec {
  width: number; // mm
  height: number; // mm
  kerf: number; // saw blade thickness, mm
  trim: number; // margin removed from each edge of a new sheet, mm
}

/** An offcut already in stock. Offcuts were cut before, so they need no trim. */
export interface StockSheet {
  id: string;
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placement {
  pieceId: string;
  label: string;
  x: number;
  y: number;
  width: number; // as placed (after rotation)
  height: number;
  rotated: boolean;
}

/** A straight saw cut from edge to edge of the region it splits. */
export interface Cut {
  kind: 'trim' | 'cut';
  orientation: 'H' | 'V';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  length: number; // mm
}

export type SheetSource = { type: 'new' } | { type: 'stock'; stockId: string };

export interface SheetLayout {
  source: SheetSource;
  width: number;
  height: number;
  trim: number;
  placements: Placement[];
  /** In the order the saw makes them: every cut splits a region created by an earlier cut. */
  cuts: Cut[];
  /** Leftover rectangles, largest first. */
  offcuts: Rect[];
  usedArea: number; // mm²
}

export interface Strategy {
  sort: 'area' | 'longSide' | 'perimeter' | 'width' | 'height';
  fit: 'shortSide' | 'longSide' | 'area';
  split: 'shorterAxis' | 'longerAxis' | 'maxArea';
}

export interface CutPlan {
  sheets: SheetLayout[];
  unplaced: { pieceId: string; label: string; width: number; height: number }[];
  totalPieces: number;
  newSheets: number;
  stockUsed: string[]; // ids of stock offcuts consumed
  /** 0..1, piece area / area of all sheets and offcuts used. */
  utilization: number;
  cutCount: number;
  cutLength: number; // mm, excluding trim cuts
  strategy: Strategy;
  strategiesTried: number;
  solveMs: number;
}

export interface OptimizeOptions {
  /** Offcuts in stock for this material; they are filled before any new sheet is opened. */
  stock?: StockSheet[];
  strategies?: Strategy[];
}
