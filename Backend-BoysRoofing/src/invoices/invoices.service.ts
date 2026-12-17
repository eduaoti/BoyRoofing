import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { MailService } from '../mail/mail.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import PDFDocument = require('pdfkit');
import { QuoteStatus } from '@prisma/client';
import {
  PDF,
  PDF_WIDTH,
  drawCard,
  drawLetterhead,
  findPdfAsset,
  paintPageBackground,
  paintPageChrome,
  wrapLines,
  writeText,
} from '../pdf/pdf-brand';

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
      const { LEFT, RIGHT, TOP, BOTTOM, wine, red, text, muted } = PDF;
      const WIDTH = PDF_WIDTH;

      const doc = new PDFDocument({
        size: 'LETTER',
        margins: { top: TOP, bottom: PDF.PAGE_H - BOTTOM, left: LEFT, right: 44 },
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));
      paintPageBackground(doc);
      doc.on('pageAdded', () => paintPageBackground(doc));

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
      const dateStr =
        !(dateSrc instanceof Date) || Number.isNaN(dateSrc.getTime())
          ? ''
          : dateSrc.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });

      const write = (value: string, x: number, y: number, opts: PDFKit.Mixins.TextOptions = {}) =>
        writeText(doc, value, x, y, opts);

      let y = drawLetterhead(doc, 'ROOFING INVOICE', `No. ${invoice.invoiceNumber || '—'}`, [
        dateStr || '—',
        PDF.web,
      ]);

      const billW = 318;
      const metaW = WIDTH - billW - 12;
      const metaX = LEFT + billW + 12;
      const billName = String(invoice.billTo || quote.name || '—');
      const cityLine = `${invoice.city || ''}${invoice.city && invoice.state ? ', ' : ''}${invoice.state || ''} ${invoice.zip || ''}`.trim();
      const billLines = [billName, invoice.address || '', cityLine, invoice.phone ? `Phone  ${invoice.phone}` : ''].filter(
        (line) => String(line).trim(),
      );
      doc.font('Helvetica').fontSize(10);
      const billH = Math.max(96, 38 + billLines.length * 15);

      drawCard(doc, LEFT, y, billW, billH, 'left');
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('BILL TO', LEFT + 16, y + 12);
      doc.font('Helvetica-Bold').fontSize(11).fillColor(text);
      write(billLines[0] || '—', LEFT + 16, y + 28, { width: billW - 30 });
      doc.font('Helvetica').fontSize(10).fillColor(text);
      billLines.slice(1).forEach((lineText, i) => {
        write(String(lineText), LEFT + 16, y + 46 + i * 15, { width: billW - 30 });
      });

      drawCard(doc, metaX, y, metaW, billH);
      const metaRows: [string, string][] = [
        ['INVOICE', String(invoice.invoiceNumber || '—')],
        ['DATE', dateStr || '—'],
        ['TERMS', 'Due upon receipt'],
      ];
      metaRows.forEach((row, i) => {
        const rowY = y + 14 + i * 26;
        doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
        write(row[0], metaX + 14, rowY, { width: metaW - 28 });
        doc.font('Helvetica').fontSize(11).fillColor(text);
        write(row[1], metaX + 14, rowY + 11, { width: metaW - 28 });
      });

      y += billH + 12;
      const property = String(invoice.propertyLocation || quote.propertyLocation || '—');
      doc.font('Helvetica').fontSize(10);
      const propertyLines = wrapLines(doc, property, WIDTH - 28).slice(0, 4);
      const propH = 30 + propertyLines.length * 13;
      drawCard(doc, LEFT, y, WIDTH, propH, 'top');
      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('PROPERTY', LEFT + 14, y + 12);
      doc.font('Helvetica').fontSize(10).fillColor(text);
      propertyLines.forEach((lineText, i) => write(lineText, LEFT + 14, y + 26 + i * 13, { width: WIDTH - 28 }));
      y += propH + 14;

      const colDate = 78;
      const colPrice = 88;
      const descX = LEFT + colDate + 8;
      const descW = WIDTH - colDate - colPrice - 20;
      const lineH = 15;
      doc.font('Helvetica').fontSize(9);
      const descLines = wrapLines(doc, String(invoice.description || '—'), descW);

      const drawTableHeader = (top: number) => {
        doc.save();
        doc.fillColor(wine).rect(LEFT, top, WIDTH, 22).fill();
        doc.restore();
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFDF9');
        write('DATE', LEFT + 10, top + 7);
        write('DESCRIPTION', descX, top + 7);
        write('AMOUNT', RIGHT - colPrice, top + 7, { width: colPrice - 10, align: 'right' });
      };

      const closeTable = (top: number, bottom: number) => {
        doc.save();
        doc.lineWidth(1).strokeColor(wine).rect(LEFT, top, WIDTH, Math.max(24, bottom - top)).stroke();
        doc.restore();
      };

      let lineIndex = 0;
      let firstChunk = true;
      let pagesUsed = 1;
      while (lineIndex < descLines.length && pagesUsed < 12) {
        if (y + 22 + lineH + 8 > BOTTOM) {
          doc.addPage();
          y = TOP + 16;
          firstChunk = false;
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
            doc.fillColor('#EFE4D6').rect(LEFT + 0.6, rowY - 1, WIDTH - 1.2, lineH).fill();
            doc.restore();
          }
          doc.font('Helvetica').fontSize(9).fillColor(text);
          if (firstChunk && i === 0) {
            write(dateStr, LEFT + 10, rowY + 2, { width: colDate - 8 });
            write(money(invoice.price), RIGHT - colPrice, rowY + 2, { width: colPrice - 10, align: 'right' });
          }
          write(lineText, descX, rowY + 2, { width: descW });
        });
        y += slice.length * lineH + 2;
        closeTable(tableTop, y);
        lineIndex += slice.length;
        firstChunk = false;
        if (lineIndex < descLines.length) {
          doc.addPage();
          y = TOP + 16;
          pagesUsed += 1;
        }
      }

      const totalsH = 168;
      if (y + totalsH > BOTTOM) {
        doc.addPage();
        y = TOP + 16;
      } else {
        y += 16;
      }

      const totalsW = 236;
      const totalsX = RIGHT - totalsW;
      drawCard(doc, totalsX, y, totalsW, 92);
      doc.font('Helvetica').fontSize(10).fillColor(muted);
      write('Subtotal', totalsX + 14, y + 14);
      write(money(invoice.subtotal), totalsX + 110, y + 14, { width: 110, align: 'right' });
      write('Other', totalsX + 14, y + 34);
      write(money(invoice.other ?? 0), totalsX + 110, y + 34, { width: 110, align: 'right' });
      doc.save();
      doc.fillColor(wine).roundedRect(totalsX + 8, y + 54, totalsW - 16, 28, 6).fill();
      doc.restore();
      doc.font('Helvetica-Bold').fontSize(12).fillColor('#FFFDF9');
      write('Total', totalsX + 18, y + 62);
      write(money(invoice.total), totalsX + 110, y + 62, { width: 102, align: 'right' });

      doc.font('Helvetica-Bold').fontSize(8).fillColor(red);
      write('AUTHORIZED', LEFT, y + 4);
      const signaturePath = findPdfAsset('firma.png');
      if (signaturePath) {
        doc.image(signaturePath, LEFT, y + 16, { width: 128, height: 36, fit: [128, 36] });
      } else {
        doc.save();
        doc.moveTo(LEFT, y + 48).lineTo(LEFT + 160, y + 48).lineWidth(0.8).strokeColor(PDF.line).stroke();
        doc.restore();
      }
      doc.save();
      doc.moveTo(LEFT, y + 60).lineTo(LEFT + 200, y + 60).lineWidth(0.6).strokeColor(PDF.line).stroke();
      doc.restore();
      doc.font('Helvetica').fontSize(8).fillColor(muted);
      write(PDF.company, LEFT, y + 64);

      y += 108;
      drawCard(doc, LEFT, y, WIDTH, 56);
      doc.font('Helvetica-Bold').fontSize(9).fillColor(text);
      write(`Make checks payable to ${PDF.company}`, LEFT + 14, y + 12);
      doc.font('Helvetica').fontSize(9).fillColor(muted);
      write('Paid check  ____________________', LEFT + 14, y + 32);
      write('Paid cash  ____________________', LEFT + 250, y + 32);
      y += 70;
      doc.font('Helvetica-Bold').fontSize(11).fillColor(red);
      write('Thank you for your business.', LEFT, y, { width: WIDTH, align: 'center' });

      const range = doc.bufferedPageRange();
      for (let i = 0; i < range.count; i++) {
        doc.switchToPage(range.start + i);
        paintPageChrome(
          doc,
          i + 1,
          range.count,
          `Invoice ${invoice.invoiceNumber || ''}   ·   continued`,
        );
      }

      doc.end();
    });
  }
}
