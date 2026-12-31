import type { CutPlan, Quote } from '@sawline/optimizer';

export type ProjectStatus = 'DRAFT' | 'QUOTED' | 'IN_PRODUCTION' | 'DONE';
export type PlanStatus = 'QUEUED' | 'RUNNING' | 'DONE' | 'FAILED';

export interface Workshop {
  id: string;
  name: string;
  currency: string;
  edgeBandingPerMeter: number;
  cuttingPerMeter: number;
  minOffcutWidth: number;
  minOffcutHeight: number;
}

export interface Material {
  id: string;
  name: string;
  thicknessMm: number;
  sheetWidth: number;
  sheetHeight: number;
  kerf: number;
  trim: number;
  hasGrain: boolean;
  pricePerSheet: number;
  _count?: { offcuts: number };
}

export interface Offcut {
  id: string;
  materialId: string;
  width: number;
  height: number;
  createdAt: string;
  material: { id: string; name: string; thicknessMm: number };
  producedBy: { projectId: string } | null;
}

export interface Part {
  id?: string;
  materialId: string;
  label: string;
  width: number;
  height: number;
  quantity: number;
  keepGrain: boolean;
  edgeLong: number;
  edgeShort: number;
}

/** A part row being edited in the browser (may not be saved yet). */
export type EditablePart = Part & { key: string };

export interface PlanSummary {
  id: string;
  status: PlanStatus;
  progress?: number;
  createdAt: string;
}

export interface ProjectListItem {
  id: string;
  name: string;
  customer: string;
  status: ProjectStatus;
  updatedAt: string;
  _count: { parts: number };
  plans: PlanSummary[];
}

export interface Project {
  id: string;
  name: string;
  customer: string;
  status: ProjectStatus;
  parts: (Part & { id: string })[];
  plans: PlanSummary[];
}

export interface MaterialResult {
  materialId: string;
  name: string;
  thicknessMm: number;
  sheet: { width: number; height: number; kerf: number; trim: number };
  pricePerSheet: number;
  plan: CutPlan;
  quote: Quote;
  savings: number;
  offcutsProduced: number;
}

export interface PlanResult {
  currency: string;
  materials: MaterialResult[];
  totals: { pieces: number; newSheets: number; stockSheets: number; cutLength: number; utilization: number; cost: number; savings: number };
}

export interface Plan {
  id: string;
  status: PlanStatus;
  progress: number;
  error: string | null;
  result: PlanResult | null;
  finishedAt: string | null;
  project: { id: string; name: string; customer: string; status: ProjectStatus };
  production: { total: number; cut: number };
}

export interface Dashboard {
  projects: Partial<Record<ProjectStatus, number>>;
  offcutsInStock: { count: number; areaM2: number };
  piecesCutThisWeek: number;
  last30Days: { plans: number; newSheets: number; savings: number; utilization: number };
  inProduction: { planId: string; id: string; name: string; customer: string; total: number; cut: number }[];
}

export interface ScanResult {
  code: string;
  label: string;
  width: number;
  height: number;
  sheetIndex: number;
  planId: string;
  project: string;
  customer: string;
  alreadyCut: boolean;
  progress: { done: number; total: number };
}
