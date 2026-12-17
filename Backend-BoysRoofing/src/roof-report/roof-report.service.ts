import { Injectable } from '@nestjs/common';
import PDFDocument = require('pdfkit');
import { GenerateRoofReportDto } from './dto/generate-roof-report.dto';
import {
  PDF,
  PDF_WIDTH,
  drawCard,
  drawLetterhead,
  paintPageBackground,
  paintPageChrome,
  writeText,
} from '../pdf/pdf-brand';

function fmt(n: number, decimals = 1): string {
  if (!Number.isFinite(n)) return '0';
  return n.toFixed(decimals);
}

function distFt(a: number[], b: number[]): number {
  const lat = ((a[1] + b[1]) / 2) * (Math.PI / 180);
  const mLng = 111412.84 * Math.cos(lat);
  return Math.hypot((b[0] - a[0]) * mLng, (b[1] - a[1]) * 110540) * 3.280839895;
}

@Injectable()
export class RoofReportService {
  async generatePdf(dto: GenerateRoofReportDto): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const { LEFT, RIGHT, TOP, BOTTOM, wine, red, text, muted } = PDF;
      const WIDTH = PDF_WIDTH;
      const doc = new PDFDocument({
        size: 'LETTER',
        margins: { top: TOP, bottom: PDF.PAGE_H - BOTTOM, left: LEFT, right: 44 },
        bufferPages: true,
      });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);
      paintPageBackground(doc);
      doc.on('pageAdded', () => paintPageBackground(doc));

      const write = (value: string, x: number, y: number, opts: PDFKit.Mixins.TextOptions = {}) =>
        writeText(doc, value, x, y, opts);

      const { address, measure, roofingSummary, polygon } = dto;
      const hasDiagram = Array.isArray(polygon) && polygon.length >= 3;
      const dateStr = new Date().toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
      const pitchLabel = `${roofingSummary.pitchKey}/12`;
      const materials = roofingSummary.materials || ({} as GenerateRoofReportDto['roofingSummary']['materials']);
      const edges = roofingSummary.edges;

      let y = drawLetterhead(doc, 'ROOF MEASUREMENT REPORT', dateStr, [PDF.web]);

      const addrLines = String(address || '—')
        .split(/\n/)
        .map((s) => s.trim())
        .filter(Boolean);
      const addrH = 34 + Math.max(1, addrLines.length) * 14;
      drawCard(doc, LEFT, y, WIDTH, addrH, 'left');
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('PROPERTY', LEFT + 16, y + 10);
      doc.font('Helvetica-Bold').fontSize(11).fillColor(text);
      addrLines.forEach((line, i) => write(line, LEFT + 16, y + 26 + i * 14, { width: WIDTH - 32 }));
      y += addrH + 12;

      const kpiW = (WIDTH - 24) / 4;
      const kpis: [string, string][] = [
        ['FOOTPRINT', `${fmt(measure.areaFt2, 0)} ft²`],
        ['SQUARES', fmt(roofingSummary.squaresWithWaste, 2)],
        ['PITCH', pitchLabel],
        ['PERIMETER', `${fmt(measure.perimeterFt, 0)} ft`],
      ];
      kpis.forEach(([label, value], i) => {
        const x = LEFT + i * (kpiW + 8);
        drawCard(doc, x, y, kpiW, 58, 'top');
        doc.font('Helvetica-Bold').fontSize(7).fillColor(red);
        write(label, x + 10, y + 12, { width: kpiW - 20 });
        doc.font('Helvetica-Bold').fontSize(13).fillColor(text);
        write(value, x + 10, y + 28, { width: kpiW - 20 });
      });
      y += 72;

      const colW = (WIDTH - 12) / 2;
      const measRows: [string, string][] = [
        ['Roof area (footprint)', `${fmt(measure.areaFt2, 0)} ft²`],
        ['Actual roof (with pitch)', `${fmt(roofingSummary.actualRoofAreaFt2, 0)} ft²`],
        ['Squares (no waste)', fmt(roofingSummary.squares, 2)],
        [`Squares to order (${roofingSummary.wastePercent}% waste)`, fmt(roofingSummary.squaresWithWaste, 2)],
        ['Pitch', pitchLabel],
        ['Eaves / drip edge', `${fmt(measure.perimeterFt, 0)} ft`],
      ];
      if (edges) {
        const edgeRows: [string, number | undefined][] = [
          ['Ridge', edges.ridgeFt],
          ['Hip', edges.hipFt],
          ['Valley', edges.valleyFt],
          ['Eave', edges.eaveFt],
          ['Rake', edges.rakeFt],
        ];
        for (const [label, value] of edgeRows) {
          if ((value ?? 0) > 0) measRows.push([label, `${fmt(value ?? 0, 0)} ft`]);
        }
      }

      const matRows: [string, string][] = [
        ['Shingles (bundles)', String(materials.bundlesShingles ?? '—')],
        ['Underlayment (rolls)', String(materials.underlaymentRolls ?? '—')],
        ['Nails (lbs)', String(materials.nailsLbs ?? '—')],
        ['Ridge cap (ft)', String(materials.ridgeCapLinearFt ?? '—')],
        ['Drip edge (ft)', String(materials.dripEdgeLinearFt ?? '—')],
      ];
      if ((materials.valleyLinearFt ?? 0) > 0) {
        matRows.push(['Valley metal (ft)', String(materials.valleyLinearFt)]);
      }

      const rowH = 22;
      const tableH = (rows: [string, string][]) => 28 + rows.length * rowH;
      const leftH = tableH(measRows);
      const rightH = tableH(matRows);
      const blockH = Math.max(leftH, rightH);

      const paintTable = (x: number, title: string, rows: [string, string][], h: number) => {
        drawCard(doc, x, y, colW, h);
        doc.save();
        doc.fillColor(wine).rect(x + 1, y + 1, colW - 2, 24).fill();
        doc.restore();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFDF9');
        write(title, x + 12, y + 8, { width: colW - 24 });
        rows.forEach(([label, value], i) => {
          const ry = y + 28 + i * rowH;
          if (i % 2 === 0) {
            doc.save();
            doc.fillColor('#EFE4D6').rect(x + 1, ry, colW - 2, rowH).fill();
            doc.restore();
          }
          doc.font('Helvetica').fontSize(9).fillColor(muted);
          write(label, x + 12, ry + 6, { width: colW - 90 });
          doc.font('Helvetica-Bold').fontSize(9).fillColor(text);
          write(value, x + colW - 78, ry + 6, { width: 66, align: 'right' });
        });
      };

      paintTable(LEFT, 'MEASUREMENTS', measRows, blockH);
      paintTable(LEFT + colW + 12, 'MATERIALS TO ORDER', matRows, blockH);
      y += blockH + 14;

      const wastePcts = [0, 10, 15, 20];
      const wasteH = 78;
      if (y + wasteH > BOTTOM) {
        doc.addPage();
        y = TOP + 16;
      }
      drawCard(doc, LEFT, y, WIDTH, wasteH, 'top');
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('SQUARES BY WASTE', LEFT + 14, y + 12);
      const cellW = (WIDTH - 28) / wastePcts.length;
      wastePcts.forEach((p, i) => {
        const cx = LEFT + 14 + i * cellW;
        const selected = p === roofingSummary.wastePercent;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(selected ? red : muted);
        write(`${p}% waste`, cx, y + 30, { width: cellW - 8 });
        doc.font(selected ? 'Helvetica-Bold' : 'Helvetica').fontSize(12).fillColor(text);
        write(fmt((roofingSummary.actualRoofAreaFt2 / 100) * (1 + p / 100), 2), cx, y + 46, {
          width: cellW - 8,
        });
      });
      y += wasteH + 12;

      doc.font('Helvetica').fontSize(8).fillColor(muted);
      write(
        'Satellite estimate for material takeoff. Verify pitch, waste and quantities on site before ordering.',
        LEFT,
        y,
        { width: WIDTH },
      );

      if (hasDiagram && polygon) {
        doc.addPage();
        y = TOP + 16;
        doc.font('Helvetica-Bold').fontSize(12).fillColor(wine);
        write('Roof outline', LEFT, y);
        doc.font('Helvetica').fontSize(9).fillColor(muted);
        write(String(address || '—'), LEFT, y + 16, { width: WIDTH });
        y += 36;

        const box = Math.min(460, WIDTH, BOTTOM - y - 36);
        const boxX = LEFT + (WIDTH - box) / 2;
        const pts = polygon.filter((p) => p && p.length >= 2);
        const lngs = pts.map((p) => p[0]);
        const lats = pts.map((p) => p[1]);
        const minLng = Math.min(...lngs);
        const maxLng = Math.max(...lngs);
        const minLat = Math.min(...lats);
        const maxLat = Math.max(...lats);
        const rangeLng = maxLng - minLng || 0.0001;
        const rangeLat = maxLat - minLat || 0.0001;
        const pad = 0.14;
        const scale = Math.min((box * (1 - 2 * pad)) / rangeLng, (box * (1 - 2 * pad)) / rangeLat);
        const cx = (minLng + maxLng) / 2;
        const cy = (minLat + maxLat) / 2;
        const toX = (lng: number) => boxX + box / 2 + (lng - cx) * scale;
        const toY = (lat: number) => y + box / 2 - (lat - cy) * scale;

        drawCard(doc, boxX, y, box, box);
        doc.save();
        doc.moveTo(toX(pts[0][0]), toY(pts[0][1]));
        for (let i = 1; i < pts.length; i++) doc.lineTo(toX(pts[i][0]), toY(pts[i][1]));
        doc.closePath();
        doc.fillColor(red).fillOpacity(0.18).strokeColor(wine).lineWidth(1.6).fillAndStroke();
        doc.fillOpacity(1);
        doc.restore();

        const closed =
          pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
            ? pts.slice(0, -1)
            : pts;
        if (closed.length >= 3 && closed.length <= 16) {
          const rcx = toX(cx);
          const rcy = toY(cy);
          for (let i = 0; i < closed.length; i++) {
            const a = closed[i];
            const b = closed[(i + 1) % closed.length];
            const ft = distFt(a, b);
            if (ft < 4) continue;
            const x1 = toX(a[0]);
            const y1 = toY(a[1]);
            const x2 = toX(b[0]);
            const y2 = toY(b[1]);
            const mx = (x1 + x2) / 2;
            const my = (y1 + y2) / 2;
            let dx = -(y2 - y1);
            let dy = x2 - x1;
            const len = Math.hypot(dx, dy) || 1;
            dx /= len;
            dy /= len;
            if ((mx - rcx) * dx + (my - rcy) * dy < 0) {
              dx = -dx;
              dy = -dy;
            }
            const label = `${fmt(ft, 0)} ft`;
            const lw = 36;
            const lh = 12;
            const lx = mx + dx * 16 - lw / 2;
            const ly = my + dy * 14 - lh / 2;
            doc.save();
            doc.fillColor('#FFFDF8').roundedRect(lx, ly, lw, lh, 2).fill();
            doc.restore();
            doc.font('Helvetica-Bold').fontSize(7).fillColor(wine);
            write(label, lx, ly + 2, { width: lw, align: 'center' });
          }
        }

        doc.font('Helvetica').fontSize(8).fillColor(muted);
        write(
          'Outline from the measured polygon. For reference only; confirm dimensions on site.',
          LEFT,
          y + box + 10,
          { width: WIDTH, align: 'center' },
        );
      }

      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        paintPageChrome(doc, i + 1, range.count, 'Roof measurement report   ·   continued');
      }

      doc.end();
    });
  }
}
