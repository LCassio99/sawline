import type { CutPlan, Quote } from '@sawline/optimizer';

/** What a finished plan stores in `Plan.result` (JSON). One entry per material. */
export interface MaterialResult {
  materialId: string;
  name: string;
  thicknessMm: number;
  sheet: { width: number; height: number; kerf: number; trim: number };
  pricePerSheet: number;
  plan: CutPlan;
  quote: Quote;
  /** Money saved by cutting from stock offcuts instead of new sheets. */
  savings: number;
  offcutsProduced: number;
}

export interface PlanResult {
  currency: string;
  materials: MaterialResult[];
  totals: {
    pieces: number;
    newSheets: number;
    stockSheets: number;
    cutLength: number; // mm
    utilization: number; // 0..1, area-weighted across materials
    cost: number;
    savings: number;
  };
}
