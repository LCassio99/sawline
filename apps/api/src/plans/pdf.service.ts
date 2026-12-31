import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import type { PlanResult } from './plan-result';

const MM = 72 / 25.4; // PDF points per millimetre
const INK = '#0E1A2B';
const MUTED = '#5D6878';
const WOOD = '#EED7B1';
const EDGE = '#8F6338';

export interface LabelPiece {
  code: string;
  label: string;
  width: number;
  height: number;
  material: string;
  sheetIndex: number;
  edgeLong: number;
  edgeShort: number;
}

export interface PlanMeta {
  project: string;
  customer: string;
  workshop: string;
  date: Date;
}

function collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

@Injectable()
export class PdfService {
  /** One A4 landscape page per sheet: the drawing on the left, the numbered cut list on the right. */
  async cuttingPlan(result: PlanResult, meta: PlanMeta): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 28, info: { Title: `Cutting plan — ${meta.project}` } });
    const out = collect(doc);
    let first = true;

    for (const m of result.materials) {
      m.plan.sheets.forEach((sheet, i) => {
        if (!first) doc.addPage();
        first = false;
        const pageW = doc.page.width - 56;

        // header
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(15).text(meta.project, 28, 26);
        doc.font('Helvetica').fontSize(9.5).fillColor(MUTED)
          .text(`${meta.customer} · ${meta.workshop} · ${meta.date.toISOString().slice(0, 10)}`, 28, 45);
        const source = sheet.source.type === 'stock' ? 'offcut from stock' : 'new sheet';
        doc.font('Helvetica-Bold').fontSize(11).fillColor(INK)
          .text(`${m.name} ${m.thicknessMm} mm — sheet ${i + 1}/${m.plan.sheets.length} (${source}) · ${sheet.width} × ${sheet.height} mm`, 28, 66);

        // drawing
        const boxW = pageW * 0.68;
        const boxH = doc.page.height - 120;
        const scale = Math.min(boxW / sheet.width, boxH / sheet.height);
        const ox = 28, oy = 90;
        doc.rect(ox, oy, sheet.width * scale, sheet.height * scale).fill('#3A2C1F');
        doc.rect(ox + sheet.trim * scale, oy + sheet.trim * scale, (sheet.width - 2 * sheet.trim) * scale, (sheet.height - 2 * sheet.trim) * scale).fill('#6B5640');
        for (const p of sheet.placements) {
          const x = ox + p.x * scale, y = oy + p.y * scale, w = p.width * scale, h = p.height * scale;
          doc.rect(x, y, w, h).fillAndStroke(WOOD, EDGE);
          if (w > 34 && h > 16) {
            doc.fillColor(INK).font('Helvetica-Bold').fontSize(Math.min(8, h / 3)).text(p.label + (p.rotated ? ' (rot.)' : ''), x + 3, y + 3, { width: w - 6, lineBreak: false, ellipsis: true });
            if (h > 26) doc.font('Helvetica').fontSize(6.5).fillColor(MUTED).text(`${p.width} × ${p.height}`, x + 3, y + h - 10, { width: w - 6, align: 'right', lineBreak: false });
          }
        }
        // cut numbers on the drawing
        sheet.cuts.forEach((c, n) => {
          if (c.kind === 'trim') return;
          const mx = ox + ((c.x1 + c.x2) / 2) * scale, my = oy + ((c.y1 + c.y2) / 2) * scale;
          doc.circle(mx, my, 5.5).fill('#FF8A5B');
          doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(5.5).text(String(n + 1), mx - 5.5, my - 2.6, { width: 11, align: 'center', lineBreak: false });
        });

        // cut list
        const lx = ox + boxW + 22;
        doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text('Cut sequence', lx, 90);
        let ly = 106;
        doc.font('Helvetica').fontSize(7.5);
        for (const [n, c] of sheet.cuts.entries()) {
          if (ly > doc.page.height - 40) {
            doc.fillColor(MUTED).text(`… ${sheet.cuts.length - n} more`, lx, ly);
            break;
          }
          const kind = c.kind === 'trim' ? 'Trim' : (c.orientation === 'H') === sheet.width >= sheet.height ? 'Rip' : 'Cross';
          const pos = c.orientation === 'V' ? `x=${c.x1}` : `y=${c.y1}`;
          doc.fillColor(INK).text(`${String(n + 1).padStart(2, ' ')}  ${kind.padEnd(6)} ${pos.padEnd(8)} ${c.length} mm`, lx, ly, { lineBreak: false });
          ly += 11;
        }
      });
    }
    return out;
  }

  /** A4 sheet of 3 × 8 labels (70 × 37 mm), one per physical piece, each with a QR code. */
  async labels(pieces: LabelPiece[], meta: PlanMeta): Promise<Buffer> {
    const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `Labels — ${meta.project}` } });
    const out = collect(doc);
    const W = 70 * MM, H = 37 * MM, cols = 3, rows = 8;
    const left = (doc.page.width - cols * W) / 2, top = (doc.page.height - rows * H) / 2;

    for (const [i, p] of pieces.entries()) {
      const slot = i % (cols * rows);
      if (i > 0 && slot === 0) doc.addPage();
      const x = left + (slot % cols) * W, y = top + Math.floor(slot / cols) * H;

      doc.rect(x + 2, y + 2, W - 4, H - 4).lineWidth(0.4).strokeColor('#C9CED6').stroke();
      const qr = await QRCode.toBuffer(p.code, { margin: 0, width: 160, errorCorrectionLevel: 'M' });
      doc.image(qr, x + 7, y + 8, { width: 25 * MM - 4 });

      const tx = x + 25 * MM + 6, tw = W - 25 * MM - 14;
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(p.label, tx, y + 9, { width: tw, lineBreak: false, ellipsis: true });
      doc.font('Helvetica-Bold').fontSize(13).text(`${p.width} × ${p.height}`, tx, y + 22, { width: tw, lineBreak: false });
      doc.font('Helvetica').fontSize(7).fillColor(MUTED)
        .text(`${p.material} · sheet ${p.sheetIndex + 1}`, tx, y + 40, { width: tw, lineBreak: false, ellipsis: true })
        .text(`Edges L${p.edgeLong} S${p.edgeShort} · ${meta.customer}`, tx, y + 50, { width: tw, lineBreak: false, ellipsis: true });
      doc.font('Courier-Bold').fontSize(8).fillColor(INK).text(p.code, tx, y + 72, { width: tw, lineBreak: false });
    }
    return out;
  }
}
