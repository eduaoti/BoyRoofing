import * as fs from 'fs';
import * as path from 'path';

export const PDF = {
  PAGE_W: 612,
  PAGE_H: 792,
  LEFT: 44,
  RIGHT: 568,
  TOP: 50,
  BOTTOM: 726,
  wine: '#5C1E24',
  red: '#8F1D1F',
  ink: '#2A1618',
  cream: '#F7F1E8',
  ivory: '#FFFDF8',
  line: '#E4D2C0',
  text: '#241816',
  muted: '#6B615A',
  company: 'Boys Roofing',
  phone: '409-868-8853',
  email: 'services@boysroofing.company',
  web: 'www.boysroofing.company',
} as const;

export const PDF_WIDTH = PDF.RIGHT - PDF.LEFT;

export function findPdfAsset(filename: string): string | null {
  const bases = [
    path.join(__dirname, '..', 'assets'),
    path.join(process.cwd(), 'src', 'assets'),
    path.join(process.cwd(), 'dist', 'assets'),
    path.join(process.cwd(), 'assets'),
  ];
  for (const base of bases) {
    const full = path.join(base, filename);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

export function writeText(
  doc: PDFKit.PDFDocument,
  value: string,
  x: number,
  y: number,
  opts: PDFKit.Mixins.TextOptions = {},
) {
  doc.text(String(value ?? ''), x, y, { lineBreak: false, ...opts });
}

export function wrapLines(doc: PDFKit.PDFDocument, value: string, width: number): string[] {
  const lines: string[] = [];
  for (const para of String(value || '').split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push('');
      continue;
    }
    let current = '';
    for (const word of words) {
      const trial = current ? `${current} ${word}` : word;
      if (doc.widthOfString(trial) <= width) current = trial;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : ['—'];
}

export function paintPageBackground(doc: PDFKit.PDFDocument) {
  doc.save();
  doc.rect(0, 0, PDF.PAGE_W, PDF.PAGE_H).fill(PDF.cream);
  doc.restore();
}

export function paintPageChrome(
  doc: PDFKit.PDFDocument,
  pageIndex: number,
  pageCount: number,
  continued?: string,
) {
  const savedY = doc.y;
  const bottomMargin = doc.page.margins.bottom;
  doc.page.margins.bottom = 0;
  doc.save();

  doc.rect(0, 0, PDF.PAGE_W, 7).fill(PDF.red);
  doc.rect(0, 0, 7, PDF.PAGE_H).fill(PDF.wine);
  doc.lineWidth(1.2).strokeColor(PDF.wine).rect(16, 16, PDF.PAGE_W - 32, PDF.PAGE_H - 32).stroke();
  doc.lineWidth(0.5).strokeColor(PDF.line).rect(20, 20, PDF.PAGE_W - 40, PDF.PAGE_H - 40).stroke();

  if (pageIndex > 1 && continued) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor(PDF.wine);
    writeText(doc, PDF.company.toUpperCase(), PDF.LEFT, 28);
    doc.font('Helvetica').fontSize(9).fillColor(PDF.muted);
    writeText(doc, continued, PDF.LEFT + 108, 28, { width: 360 });
  }

  doc.rect(16, PDF.PAGE_H - 38, PDF.PAGE_W - 32, 22).fill(PDF.ink);
  doc.font('Helvetica').fontSize(8).fillColor('#F3E6D6');
  writeText(
    doc,
    `${PDF.company}   ·   ${PDF.phone}   ·   ${PDF.web}`,
    28,
    PDF.PAGE_H - 31,
    { width: 400 },
  );
  writeText(doc, `Page ${pageIndex} of ${pageCount}`, PDF.PAGE_W - 118, PDF.PAGE_H - 31, {
    width: 86,
    align: 'right',
  });

  doc.restore();
  doc.page.margins.bottom = bottomMargin;
  doc.y = savedY;
}

export function drawCard(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number, accent?: 'left' | 'top') {
  doc.save();
  doc.fillColor(PDF.ivory).roundedRect(x, y, w, h, 7).fill();
  doc.lineWidth(0.9).strokeColor(PDF.line).roundedRect(x, y, w, h, 7).stroke();
  if (accent === 'left') {
    doc.roundedRect(x, y, w, h, 7).clip();
    doc.rect(x, y, 5, h).fill(PDF.red);
  } else if (accent === 'top') {
    doc.roundedRect(x, y, w, h, 7).clip();
    doc.rect(x, y, w, 4).fill(PDF.wine);
  }
  doc.restore();
}

export function drawLetterhead(
  doc: PDFKit.PDFDocument,
  kicker: string,
  titleRight: string,
  metaRight: string[],
) {
  const y = PDF.TOP;
  const h = 78;
  doc.save();
  doc.fillColor(PDF.ink).roundedRect(PDF.LEFT, y, PDF_WIDTH, h, 9).fill();
  doc.restore();

  const logo = findPdfAsset('boys-roofing-logo.png');
  let textX = PDF.LEFT + 18;
  if (logo) {
    doc.save();
    doc.fillColor('#ffffff').circle(PDF.LEFT + 40, y + 39, 24).fill();
    doc.restore();
    doc.image(logo, PDF.LEFT + 18, y + 17, { width: 44, height: 44, fit: [44, 44] });
    textX = PDF.LEFT + 72;
  }

  doc.font('Helvetica').fontSize(8).fillColor('#E7C3B4');
  writeText(doc, kicker, textX, y + 14, { width: 280 });
  doc.font('Helvetica-Bold').fontSize(20).fillColor('#FFFDF9');
  writeText(doc, PDF.company, textX, y + 28, { width: 280 });
  doc.font('Helvetica').fontSize(8).fillColor('#F3E6D6');
  writeText(doc, `${PDF.phone}    ·    ${PDF.email}`, textX, y + 54, { width: 300 });

  doc.font('Helvetica-Bold').fontSize(11).fillColor('#FFFDF9');
  writeText(doc, titleRight, PDF.RIGHT - 168, y + 16, { width: 152, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor('#F3E6D6');
  metaRight.forEach((line, i) => {
    writeText(doc, line, PDF.RIGHT - 168, y + 34 + i * 13, { width: 152, align: 'right' });
  });

  return y + h + 16;
}
