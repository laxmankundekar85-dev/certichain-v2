import { Injectable } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';

export interface CertificatePdfData {
  certificateId: string;
  institutionName: string;
  institutionEmail: string;
  studentName: string;
  studentNumber: string;
  certificateType: string;
  courseName: string;
  grade?: string | null;
  issueDate: Date;
  verificationUrl: string;
  qrBuffer: Buffer;
}

export interface TemplatedPdfData extends CertificatePdfData {
  layout?: 'LANDSCAPE' | 'PORTRAIT';
  primaryColor?: string;
  accentColor?: string;
  footerText?: string | null;
  expiresAt?: Date | null;
  logoBuffer?: Buffer | null;
  signatureBuffer?: Buffer | null;
  dynamicFields?: Array<{ label: string; value: string }>;
}

@Injectable()
export class PdfService {
  /**
   * Preserved V2 certificate generator.
   */
  async generateCertificatePdf(data: CertificatePdfData): Promise<Buffer> {
    return this.generateTemplatedPdf({
      ...data,
      layout: 'LANDSCAPE',
      primaryColor: '#312e81',
      accentColor: '#4f46e5',
    });
  }

  /**
   * V3 Templated Credential PDF Generator.
   * Supports PORTRAIT and LANDSCAPE layouts, custom branding colors,
   * institution logo, authorized signature image, dynamic fields, and expiry date.
   */
  async generateTemplatedPdf(data: TemplatedPdfData): Promise<Buffer> {
    const isPortrait = data.layout === 'PORTRAIT';
    const primary = data.primaryColor || '#312e81';
    const accent = data.accentColor || '#4f46e5';

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: isPortrait ? 'portrait' : 'landscape',
        margin: 40,
        info: {
          Title: `Academic Credential - ${data.certificateId}`,
          Author: data.institutionName,
          Subject: `${data.certificateType} - ${data.courseName}`,
          Creator: 'CertiChain V3',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const pageWidth = doc.page.width;
      const pageHeight = doc.page.height;

      // Background & double border
      doc.rect(0, 0, pageWidth, pageHeight).fill('#fdfdff');
      doc
        .lineWidth(3)
        .strokeColor(primary)
        .rect(20, 20, pageWidth - 40, pageHeight - 40)
        .stroke();
      doc
        .lineWidth(1)
        .strokeColor(accent)
        .rect(28, 28, pageWidth - 56, pageHeight - 56)
        .stroke();

      let cursorY = 48;

      if (data.logoBuffer) {
        try {
          doc.image(data.logoBuffer, pageWidth / 2 - 28, cursorY, { fit: [56, 56] });
          cursorY += 64;
        } catch {
          // Ignore invalid image buffer gracefully
        }
      }

      doc
        .fillColor(primary)
        .font('Helvetica-Bold')
        .fontSize(isPortrait ? 20 : 24)
        .text(data.institutionName.toUpperCase(), 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 30;
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(10)
        .text(data.institutionEmail, 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 22;
      doc
        .moveTo(isPortrait ? 100 : 180, cursorY)
        .lineTo(pageWidth - (isPortrait ? 100 : 180), cursorY)
        .lineWidth(1.5)
        .strokeColor('#c7d2fe')
        .stroke();

      cursorY += 18;
      const formattedType = data.certificateType.replace(/_/g, ' ');
      doc
        .fillColor(accent)
        .font('Helvetica-Bold')
        .fontSize(13)
        .text(`CERTIFICATE OF ${formattedType}`, 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
          characterSpacing: 2,
        });

      cursorY += 34;
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(12)
        .text('This is to certify that', 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 24;
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(isPortrait ? 24 : 28)
        .text(data.studentName, 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 34;
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(11)
        .text(`Student / Recipient ID: ${data.studentNumber}`, 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 26;
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(12)
        .text('has successfully fulfilled the requirements for', 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 24;
      doc
        .fillColor(primary)
        .font('Helvetica-Bold')
        .fontSize(isPortrait ? 17 : 20)
        .text(data.courseName, 50, cursorY, {
          width: pageWidth - 100,
          align: 'center',
        });

      cursorY += 28;
      if (data.grade) {
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(12)
          .text(`Grade / Distinction: ${data.grade}`, 50, cursorY, {
            width: pageWidth - 100,
            align: 'center',
          });
        cursorY += 22;
      }

      // Render dynamic custom fields if present
      if (data.dynamicFields && data.dynamicFields.length > 0) {
        cursorY += 6;
        for (const field of data.dynamicFields.slice(0, 6)) {
          doc
            .fillColor('#334155')
            .font('Helvetica')
            .fontSize(10)
            .text(`${field.label}: ${field.value}`, 70, cursorY, {
              width: pageWidth - 140,
              align: 'center',
            });
          cursorY += 15;
        }
      }

      // Footer section
      const footerY = pageHeight - 165;
      const formattedDate = data.issueDate.toISOString().split('T')[0];

      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('Issue Date', 65, footerY + 12)
        .font('Helvetica')
        .text(formattedDate, 65, footerY + 26);

      if (data.expiresAt) {
        doc
          .font('Helvetica-Bold')
          .text('Valid Until', 65, footerY + 46)
          .font('Helvetica')
          .text(data.expiresAt.toISOString().split('T')[0], 65, footerY + 60);
      }

      doc
        .font('Helvetica-Bold')
        .text('Credential ID', 65, footerY + (data.expiresAt ? 80 : 54))
        .font('Courier')
        .fontSize(9)
        .text(data.certificateId, 65, footerY + (data.expiresAt ? 94 : 68));

      // Center: Authorized Signature
      const sigX = pageWidth / 2 - 85;
      if (data.signatureBuffer) {
        try {
          doc.image(data.signatureBuffer, sigX + 35, footerY + 14, { fit: [100, 44] });
        } catch {
          // Ignore invalid image buffer gracefully
        }
      }
      doc
        .moveTo(sigX, footerY + 66)
        .lineTo(sigX + 170, footerY + 66)
        .lineWidth(1)
        .strokeColor('#64748b')
        .stroke();
      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text('Authorized Signatory', sigX, footerY + 74, { width: 170, align: 'center' })
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#64748b')
        .text(data.institutionName, sigX, footerY + 89, { width: 170, align: 'center' });

      // Right: QR Code
      const qrSize = 90;
      const qrX = pageWidth - 155;
      doc.image(data.qrBuffer, qrX, footerY, { width: qrSize, height: qrSize });
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(8)
        .text('Scan to verify', qrX - 10, footerY + qrSize + 4, {
          width: qrSize + 20,
          align: 'center',
        });

      const footerNote = data.footerText || `Verify at: ${data.verificationUrl}`;
      doc
        .fillColor('#94a3b8')
        .font('Helvetica')
        .fontSize(8)
        .text(footerNote, 50, pageHeight - 42, {
          width: pageWidth - 100,
          align: 'center',
        });

      doc.end();
    });
  }
}
