import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MailService } from '../mail/mail.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import PDFDocument = require('pdfkit');
import { QuoteStatus } from '@prisma/client';
import * as fs from 'fs';

@Injectable()
export class InvoicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

  async create(dto: CreateInvoiceDto) {
    // 1) Verificar que exista la quote
    const quote = await this.prisma.quote.findUnique({
      where: { id: dto.quoteId },
    });

    if (!quote) {
      throw new Error('Quote not found');
    }

    // 2) Crear invoice en BD
    const invoice = await this.prisma.invoice.create({
      data: {
        quoteId: dto.quoteId,
        billTo: dto.billTo,
        phone: dto.phone,
        address: dto.address,
        city: dto.city,
        state: dto.state,
        zip: dto.zip,
        propertyLocation: dto.propertyLocation,
        invoiceNumber: dto.invoiceNumber,
        invoiceDate: new Date(dto.invoiceDate),
        description: dto.description,
        price: dto.price,
        subtotal: dto.subtotal,
        other: dto.other ?? 0,
        total: dto.total,
      },
    });

    // 3) Marcar quote en proceso (IN_REVIEW)
    await this.prisma.quote.update({
      where: { id: dto.quoteId },
      data: { status: QuoteStatus.IN_REVIEW },
    });

    // 4) Generar PDF
    const pdfBuffer = await this.generateInvoicePdf(quote, invoice);

    // 5) Enviar correo al cliente con el PDF adjunto
    await this.mailService.sendInvoiceEmail({
      to: quote.email,
      quote,
      invoice,
      pdfBuffer,
    });

    // 6) Marcar quote como enviada (SENT)
    await this.prisma.quote.update({
      where: { id: dto.quoteId },
      data: { status: QuoteStatus.SENT },
    });

    // 7) Devolver invoice y PDF para descarga en el front
    return { invoice, pdfBuffer };
  }

  /**
   * Borra el invoice de una quote (por quoteId). La quote queda de nuevo en PENDING.
   */
  async deleteByQuoteId(quoteId: number) {
    const invoice = await this.prisma.invoice.findUnique({
      where: { quoteId },
    });
    if (!invoice) {
      throw new NotFoundException('Invoice not found for this quote');
    }
    await this.prisma.invoice.delete({ where: { quoteId } });
    await this.prisma.quote.update({
      where: { id: quoteId },
      data: { status: QuoteStatus.PENDING },
    });
    return { ok: true };
  }

  /**
   * PDF del invoice. El marco, la franja y el pie se dibujan en cada hoja,
   * también cuando la descripción ocupa más de una página.
   */
  private generateInvoicePdf(quote: any, invoice: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const PAGE_W = 612;
      const PAGE_H = 792;
      const LEFT = 42;
      const RIGHT = PAGE_W - 42;
      const WIDTH = RIGHT - LEFT;
      const TOP = 54;
      const BOTTOM = 734;

      const wine = '#5C1E24';
      const red = '#8F1D1F';
      const ink = '#2A1618';
      const cream = '#F8F0E6';
      const ivory = '#FFFDF9';
      const line = '#E4D2C0';
      const text = '#241816';
      const muted = '#5C534C';

      const doc = new PDFDocument({
        size: 'LETTER',
        margins: { top: TOP, bottom: PAGE_H - BOTTOM, left: LEFT, right: 42 },
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      const money = (n: unknown) =>
        Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
      const invoiceDate = invoice.invoiceDate instanceof Date ? invoice.invoiceDate : new Date(invoice.invoiceDate);
      const dateSrc =
        invoiceDate instanceof Date &&
        !Number.isNaN(invoiceDate.getTime()) &&
        invoiceDate.getUTCHours() === 0 &&
        invoiceDate.getUTCMinutes() === 0
          ? new Date(invoiceDate.getUTCFullYear(), invoiceDate.getUTCMonth(), invoiceDate.getUTCDate())
          : invoiceDate;
      const dateStr = !(dateSrc instanceof Date) || Number.isNaN(dateSrc.getTime())
        ? ''
        : dateSrc.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

      const write = (value: string, x: number, y: number, opts: PDFKit.Mixins.TextOptions = {}) => {
        doc.text(String(value ?? ''), x, y, { lineBreak: false, ...opts });
      };

      const wrapLines = (value: string, width: number): string[] => {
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
      };

      const paintPageChrome = (pageIndex: number, pageCount: number) => {
        const savedY = doc.y;
        const bottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.save();

        doc.rect(0, 0, PAGE_W, 8).fill(red);
        doc.rect(0, 0, 8, PAGE_H).fill(wine);
        doc.lineWidth(1.25).strokeColor(wine).rect(16, 16, PAGE_W - 32, PAGE_H - 32).stroke();
        doc.lineWidth(0.6).strokeColor(line).rect(20, 20, PAGE_W - 40, PAGE_H - 40).stroke();

        doc.rect(16, PAGE_H - 36, PAGE_W - 32, 20).fill(ink);
        doc.font('Helvetica').fontSize(8).fillColor('#F3E6D6');
        write("Boy's Roofing   ·   409-868-8853   ·   services@boysroofing.company", 28, PAGE_H - 29, {
          width: 420,
        });
        doc.font('Helvetica').fontSize(8).fillColor('#F3E6D6');
        write(`Page ${pageIndex} of ${pageCount}`, PAGE_W - 118, PAGE_H - 29, { width: 86, align: 'right' });

        if (pageIndex > 1) {
          doc.font('Helvetica-Bold').fontSize(9).fillColor(wine);
          write("BOY'S ROOFING", LEFT, 28);
          doc.font('Helvetica').fontSize(9).fillColor(muted);
          write(`Invoice ${invoice.invoiceNumber || ''}   ·   continued`, LEFT + 118, 28, { width: 280 });
        }

        doc.restore();
        doc.page.margins.bottom = bottomMargin;
        doc.y = savedY;
      };

      const card = (x: number, y: number, w: number, h: number) => {
        doc.save();
        doc.fillColor(ivory).roundedRect(x, y, w, h, 8).fill();
        doc.lineWidth(1).strokeColor(line).roundedRect(x, y, w, h, 8).stroke();
        doc.restore();
      };

      // Cabecera
      doc.save();
      doc.fillColor(ink).roundedRect(LEFT, TOP, WIDTH, 78, 10).fill();
      doc.roundedRect(LEFT, TOP, WIDTH, 78, 10).clip();
      doc.rect(LEFT, TOP, 6, 78).fill(red);
      doc.restore();

      const logoPath = 'src/assets/boys-roofing-logo.png';
      try {
        if (fs.existsSync(logoPath)) {
          doc.save();
          doc.fillColor('#ffffff').circle(RIGHT - 40, TOP + 39, 26).fill();
          doc.restore();
          doc.image(logoPath, RIGHT - 62, TOP + 17, { width: 44, height: 44 });
        }
      } catch {
        // el invoice sigue sin el logo
      }

      doc.font('Helvetica').fontSize(9).fillColor('#E7C3B4');
      write('ROOFING ESTIMATE', LEFT + 22, TOP + 16, { width: WIDTH - 100 });
      doc.font('Helvetica-Bold').fontSize(20).fillColor('#FFFDF9');
      write("Boy's Roofing", LEFT + 22, TOP + 32, { width: WIDTH - 100 });
      doc.font('Helvetica').fontSize(9).fillColor('#F3E6D6');
      write('409-868-8853    ·    services@boysroofing.company', LEFT + 22, TOP + 56, { width: WIDTH - 100 });

      let y = TOP + 96;
      const billW = 312;
      const metaW = WIDTH - billW - 12;
      const metaX = LEFT + billW + 12;

      const billName = String(invoice.billTo || quote.name || '—');
      const cityLine = `${invoice.city || ''}${invoice.city && invoice.state ? ', ' : ''}${invoice.state || ''} ${invoice.zip || ''}`.trim();
      const billLines = [billName, invoice.address || '', cityLine, invoice.phone ? `Phone  ${invoice.phone}` : ''].filter(
        (line) => String(line).trim(),
      );
      doc.font('Helvetica').fontSize(10);
      const billH = Math.max(92, 36 + billLines.length * 15);

      card(LEFT, y, billW, billH);
      doc.save();
      doc.roundedRect(LEFT, y, billW, billH, 8).clip();
      doc.rect(LEFT, y, 5, billH).fill(red);
      doc.restore();
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('BILL TO', LEFT + 16, y + 12);
      doc.font('Helvetica').fontSize(10).fillColor(text);
      billLines.forEach((lineText, i) => {
        write(String(lineText), LEFT + 16, y + 30 + i * 15, { width: billW - 30 });
      });

      card(metaX, y, metaW, billH);
      const metaRows: [string, string][] = [
        ['INVOICE', String(invoice.invoiceNumber || '—')],
        ['DATE', dateStr || '—'],
        ['PHONE', String(invoice.phone || '—')],
      ];
      metaRows.forEach((row, i) => {
        const rowY = y + 14 + i * 24;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
        write(row[0], metaX + 14, rowY, { width: metaW - 28 });
        doc.font('Helvetica').fontSize(11).fillColor(text);
        write(row[1], metaX + 14, rowY + 11, { width: metaW - 28 });
      });

      y += billH + 14;
      const property = String(invoice.propertyLocation || quote.propertyLocation || '—');
      doc.font('Helvetica').fontSize(10);
      const propertyLines = wrapLines(property, WIDTH - 28).slice(0, 4);
      const propH = 28 + propertyLines.length * 13;
      card(LEFT, y, WIDTH, propH);
      doc.save();
      doc.roundedRect(LEFT, y, WIDTH, propH, 8).clip();
      doc.rect(LEFT, y, WIDTH, 4).fill(wine);
      doc.restore();
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('PROPERTY', LEFT + 14, y + 12);
      doc.font('Helvetica').fontSize(10).fillColor(text);
      propertyLines.forEach((lineText, i) => write(lineText, LEFT + 14, y + 26 + i * 13, { width: WIDTH - 28 }));
      y += propH + 16;

      // Tabla. Cada página cierra su propio marco.
      const colDate = 78;
      const colPrice = 88;
      const descX = LEFT + colDate + 8;
      const descW = WIDTH - colDate - colPrice - 20;
      const lineH = 16;
      doc.font('Helvetica').fontSize(9);
      const descLines = wrapLines(String(invoice.description || '—'), descW);

      const drawTableHeader = (top: number) => {
        doc.save();
        doc.fillColor(wine).rect(LEFT, top, WIDTH, 22).fill();
        doc.restore();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFDF9');
        write('DATE', LEFT + 10, top + 7);
        write('DESCRIPTION', descX, top + 7);
        write('PRICE', RIGHT - colPrice, top + 7, { width: colPrice - 10, align: 'right' });
      };

      const closeTable = (top: number, bottom: number) => {
        doc.save();
        doc.lineWidth(1).strokeColor(wine).rect(LEFT, top, WIDTH, bottom - top).stroke();
        doc.restore();
      };

      let lineIndex = 0;
      let firstPage = true;
      let pagesUsed = 1;
      while (lineIndex < descLines.length && pagesUsed < 12) {
        if (y + 22 + lineH + 8 > BOTTOM) {
          doc.addPage();
          y = TOP;
          firstPage = false;
        }
        const tableTop = y;
        drawTableHeader(y);
        y += 22;
        const room = Math.max(1, Math.floor((BOTTOM - 8 - y) / lineH));
        const slice = descLines.slice(lineIndex, lineIndex + room);
        if (!slice.length) break;
        slice.forEach((lineText, i) => {
          const rowY = y + i * lineH;
          if (i % 2 === 0) {
            doc.save();
            doc.fillColor(cream).rect(LEFT + 0.5, rowY - 1, WIDTH - 1, lineH).fill();
            doc.restore();
          }
          doc.font('Helvetica').fontSize(9).fillColor(text);
          if (firstPage && lineIndex === 0 && i === 0) {
            write(dateStr, LEFT + 10, rowY + 1, { width: colDate - 8 });
            doc.font('Helvetica').fontSize(9).fillColor(text);
            write(money(invoice.price), RIGHT - colPrice, rowY + 1, { width: colPrice - 10, align: 'right' });
          }
          write(lineText, descX, rowY + 1, { width: descW });
        });
        y += slice.length * lineH + 12;
        closeTable(tableTop, y);
        lineIndex += slice.length;
        if (lineIndex < descLines.length) {
          doc.addPage();
          y = TOP;
          firstPage = false;
          pagesUsed += 1;
        }
      }

      y += 16;
      const totalsH = 168;
      if (y + totalsH > BOTTOM) {
        doc.addPage();
        y = TOP;
      }

      const totalsW = 230;
      const totalsX = RIGHT - totalsW;
      card(totalsX, y, totalsW, 86);
      doc.font('Helvetica').fontSize(10).fillColor(muted);
      write('Subtotal', totalsX + 14, y + 14);
      write(money(invoice.subtotal), totalsX + 110, y + 14, { width: 104, align: 'right' });
      write('Other', totalsX + 14, y + 34);
      write(money(invoice.other ?? 0), totalsX + 110, y + 34, { width: 104, align: 'right' });
      doc.save();
      doc.fillColor(wine).roundedRect(totalsX + 8, y + 52, totalsW - 16, 26, 6).fill();
      doc.restore();
      doc.font('Helvetica-Bold').fontSize(11).fillColor('#FFFDF9');
      write('Total', totalsX + 18, y + 60);
      write(money(invoice.total), totalsX + 110, y + 60, { width: 96, align: 'right' });

      doc.font('Helvetica-Bold').fontSize(9).fillColor(wine);
      write('SIGNED', LEFT, y + 4);
      const signaturePath = 'src/assets/firma.png';
      let signed = false;
      try {
        if (fs.existsSync(signaturePath)) {
          doc.image(signaturePath, LEFT, y + 18, { width: 130, height: 36 });
          signed = true;
        }
      } catch {
        signed = false;
      }
      if (!signed) {
        doc.save();
        doc.moveTo(LEFT, y + 48).lineTo(LEFT + 160, y + 48).lineWidth(0.8).strokeColor(line).stroke();
        doc.restore();
      }
      doc.save();
      doc.moveTo(LEFT, y + 62).lineTo(LEFT + 210, y + 62).lineWidth(0.6).strokeColor(line).stroke();
      doc.restore();
      doc.font('Helvetica').fontSize(8).fillColor(muted);
      write("Boy's Roofing", LEFT, y + 66);

      y += 102;
      card(LEFT, y, WIDTH, 58);
      doc.font('Helvetica').fontSize(9).fillColor(text);
      write("Make checks payable to Boy's Roofing", LEFT + 14, y + 12);
      write('Paid check  ____________________', LEFT + 14, y + 32);
      write('Paid cash  ____________________', LEFT + 250, y + 32);
      y += 74;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(red);
      write('Thank you for your business.', LEFT, y, { width: WIDTH, align: 'center' });

      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        paintPageChrome(i + 1, range.count);
      }

      doc.end();
    });
  }
}
