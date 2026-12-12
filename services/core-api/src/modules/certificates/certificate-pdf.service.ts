import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';

@Injectable()
export class CertificatePdfService {
  renderCertificatePdf(input: {
    learnerName: string;
    courseTitle: string;
    organizationName: string;
    verificationHash: string;
    issuedAt: Date;
  }): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 50 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.rect(24, 24, doc.page.width - 48, doc.page.height - 48).lineWidth(3).stroke('#1e3a8a');
      doc.rect(34, 34, doc.page.width - 68, doc.page.height - 68).lineWidth(1).stroke('#93c5fd');

      doc.moveDown(2);
      doc.fontSize(14).fillColor('#2563eb').text(input.organizationName.toUpperCase(), { align: 'center' });
      doc.moveDown(0.8);
      doc.fontSize(32).fillColor('#0f172a').text('CERTIFICATE OF COMPLETION', { align: 'center' });
      doc.moveDown(1.2);
      doc.fontSize(14).fillColor('#475569').text('This certifies that', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(28).fillColor('#1e3a8a').text(input.learnerName, { align: 'center' });
      doc.moveDown(0.6);
      doc.fontSize(14).fillColor('#475569').text('has successfully completed the course', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(22).fillColor('#0f172a').text(input.courseTitle, { align: 'center' });

      doc.moveDown(2);
      doc.fontSize(10).fillColor('#64748b').text(`Issued: ${input.issuedAt.toISOString().slice(0, 10)}`, { align: 'center' });
      doc.text(`Verification Hash (SHA-256): ${input.verificationHash}`, { align: 'center' });
      doc.end();
    });
  }
}
