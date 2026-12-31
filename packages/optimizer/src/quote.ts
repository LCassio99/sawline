import type { CutPlan, PieceInput } from './types';

export interface Prices {
  sheet: number; // per new sheet (offcuts from stock are already paid for)
  edgeBandingPerMeter: number;
  cuttingPerMeter: number; // panel-saw shops usually charge per metre of cut
}

/** How many long / short edges of each piece get edge banding, by piece id. */
export type EdgeBanding = Record<string, { long: number; short: number }>;

export interface QuoteLine {
  key: 'sheets' | 'edgeBanding' | 'cutting';
  quantity: number; // sheets, or metres
  amount: number;
}

export interface Quote {
  lines: QuoteLine[];
  total: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function edgeBandingMeters(pieces: PieceInput[], banding: EdgeBanding): number {
  let mm = 0;
  for (const p of pieces) {
    const b = banding[p.id];
    if (!b) continue;
    mm += p.quantity * (b.long * Math.max(p.width, p.height) + b.short * Math.min(p.width, p.height));
  }
  return round2(mm / 1000);
}

export function quote(plan: CutPlan, pieces: PieceInput[], prices: Prices, banding: EdgeBanding = {}): Quote {
  const bandingM = edgeBandingMeters(pieces, banding);
  const cutM = round2(plan.cutLength / 1000);
  const lines: QuoteLine[] = [
    { key: 'sheets', quantity: plan.newSheets, amount: round2(plan.newSheets * prices.sheet) },
    { key: 'edgeBanding', quantity: bandingM, amount: round2(bandingM * prices.edgeBandingPerMeter) },
    { key: 'cutting', quantity: cutM, amount: round2(cutM * prices.cuttingPerMeter) },
  ];
  return { lines, total: round2(lines.reduce((s, l) => s + l.amount, 0)) };
}

/** Money saved by cutting from stock offcuts instead of new sheets, at the sheet's price per m². */
export function stockSavings(plan: CutPlan, sheet: { width: number; height: number }, pricePerSheet: number): number {
  const perMm2 = pricePerSheet / (sheet.width * sheet.height);
  const stockArea = plan.sheets.filter((s) => s.source.type === 'stock').reduce((sum, s) => sum + s.usedArea, 0);
  return round2(stockArea * perMm2);
}
