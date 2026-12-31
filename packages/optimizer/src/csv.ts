/**
 * Cut lists usually live in spreadsheets. This accepts what people actually paste:
 * comma, semicolon or tab separated, with or without a header row, quotes optional.
 * Columns: name, width, height, quantity, keep grain (yes/no).
 */
export interface CsvRow {
  label: string;
  width: number;
  height: number;
  quantity: number;
  keepGrain: boolean;
}

export interface CsvResult {
  rows: CsvRow[];
  errors: { line: number; reason: 'columns' | 'number' }[];
}

const TRUE = new Set(['1', 'true', 'yes', 'y', 'x', 'sim', 's', 'si', 'sí']);

function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (quoted && line[i + 1] === '"') { cur += '"'; i++; } else quoted = !quoted;
    } else if (c === sep && !quoted) {
      out.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function detectSeparator(text: string): string {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? '';
  return ['\t', ';', ','].reduce((best, s) => (first.split(s).length > first.split(best).length ? s : best), ',');
}

const toNumber = (s: string) => Number(s.replace(/\s/g, '').replace(',', '.'));

export function parseCsv(text: string): CsvResult {
  const sep = detectSeparator(text);
  const rows: CsvRow[] = [];
  const errors: CsvResult['errors'] = [];

  text.split(/\r?\n/).forEach((raw, i) => {
    if (!raw.trim()) return;
    const cols = splitLine(raw, sep);
    const [label, w, h, q = '1', g = ''] = cols;
    const width = toNumber(w ?? '');
    const height = toNumber(h ?? '');
    const quantity = toNumber(q || '1');
    // A first line whose size columns aren't numbers is a header: skip it silently.
    if (i === 0 && Number.isNaN(width) && Number.isNaN(height)) return;
    if (cols.length < 3) return void errors.push({ line: i + 1, reason: 'columns' });
    if (![width, height, quantity].every((n) => Number.isFinite(n) && n > 0)) {
      return void errors.push({ line: i + 1, reason: 'number' });
    }
    rows.push({
      label: label || `#${rows.length + 1}`,
      width: Math.round(width),
      height: Math.round(height),
      quantity: Math.round(quantity),
      keepGrain: TRUE.has(g.toLowerCase()),
    });
  });
  return { rows, errors };
}

export function toCsv(rows: CsvRow[]): string {
  const esc = (s: string) => (/[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return ['name,width,height,quantity,keep_grain', ...rows.map((r) =>
    [esc(r.label), r.width, r.height, r.quantity, r.keepGrain ? 'yes' : 'no'].join(','))].join('\n');
}
