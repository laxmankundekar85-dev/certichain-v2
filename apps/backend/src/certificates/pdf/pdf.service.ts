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

@Injectable()
export class PdfService {
  async generateCertificatePdf(data: CertificatePdfData): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margin: 40,
        info: {
          Title: `Academic Certificate - ${data.certificateId}`,
          Author: data.institutionName,
          Subject: `${data.certificateType} - ${data.courseName}`,
          Creator: 'CertiChain V2',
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
        .strokeColor('#312e81')
        .rect(20, 20, pageWidth - 40, pageHeight - 40)
        .stroke();
      doc
        .lineWidth(1)
        .strokeColor('#6366f1')
        .rect(28, 28, pageWidth - 56, pageHeight - 56)
        .stroke();

      // Header - Institution
      doc
        .fillColor('#312e81')
        .font('Helvetica-Bold')
        .fontSize(24)
        .text(data.institutionName.toUpperCase(), 60, 58, {
          width: pageWidth - 120,
          align: 'center',
        });

      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(10)
        .text(data.institutionEmail, 60, 88, {
          width: pageWidth - 120,
          align: 'center',
        });

      // Divider
      doc
        .moveTo(180, 112)
        .lineTo(pageWidth - 180, 112)
        .lineWidth(1.5)
        .strokeColor('#c7d2fe')
        .stroke();

      // Certificate title
      const formattedType = data.certificateType.replace(/_/g, ' ');
      doc
        .fillColor('#4f46e5')
        .font('Helvetica-Bold')
        .fontSize(14)
        .text(`CERTIFICATE OF ${formattedType}`, 60, 132, {
          width: pageWidth - 120,
          align: 'center',
          characterSpacing: 2,
        });

      // Body text
      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(13)
        .text('This is to certify that', 60, 170, {
          width: pageWidth - 120,
          align: 'center',
        });

      // Student Name
      doc
        .fillColor('#0f172a')
        .font('Helvetica-Bold')
        .fontSize(30)
        .text(data.studentName, 60, 198, {
          width: pageWidth - 120,
          align: 'center',
        });

      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(11)
        .text(`Student ID: ${data.studentNumber}`, 60, 236, {
          width: pageWidth - 120,
          align: 'center',
        });

      doc
        .fillColor('#475569')
        .font('Helvetica')
        .fontSize(13)
        .text('has successfully completed the academic requirements for', 60, 266, {
          width: pageWidth - 120,
          align: 'center',
        });

      // Course Name
      doc
        .fillColor('#312e81')
        .font('Helvetica-Bold')
        .fontSize(20)
        .text(data.courseName, 60, 294, {
          width: pageWidth - 120,
          align: 'center',
        });

      if (data.grade) {
        doc
          .fillColor('#334155')
          .font('Helvetica-Bold')
          .fontSize(13)
          .text(`Grade / Distinction: ${data.grade}`, 60, 326, {
            width: pageWidth - 120,
            align: 'center',
          });
      }

      // Footer section: Issue Date, Signature, QR Code
      const footerY = pageHeight - 165;

      // Left: Issue Date & Certificate ID
      const formattedDate = data.issueDate.toISOString().split('T')[0];
      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Issue Date', 70, footerY + 20)
        .font('Helvetica')
        .text(formattedDate, 70, footerY + 36)
        .font('Helvetica-Bold')
        .text('Certificate ID', 70, footerY + 62)
        .font('Courier')
        .fontSize(10)
        .text(data.certificateId, 70, footerY + 78);

      // Center: Authorized Signature
      const sigX = pageWidth / 2 - 90;
      doc
        .moveTo(sigX, footerY + 68)
        .lineTo(sigX + 180, footerY + 68)
        .lineWidth(1)
        .strokeColor('#64748b')
        .stroke();
      doc
        .fillColor('#334155')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('Authorized Signatory', sigX, footerY + 76, {
          width: 180,
          align: 'center',
        })
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#64748b')
        .text(data.institutionName, sigX, footerY + 92, {
          width: 180,
          align: 'center',
        });

      // Right: QR Code
      const qrSize = 95;
      const qrX = pageWidth - 165;
      doc.image(data.qrBuffer, qrX, footerY, { width: qrSize, height: qrSize });
      doc
        .fillColor('#64748b')
        .font('Helvetica')
        .fontSize(8)
        .text('Scan to verify on blockchain', qrX - 15, footerY + qrSize + 4, {
          width: qrSize + 30,
          align: 'center',
        });

      // Bottom verification URL
      doc
        .fillColor('#94a3b8')
        .font('Helvetica')
        .fontSize(8)
        .text(`Verify at: ${data.verificationUrl}`, 60, pageHeight - 44, {
          width: pageWidth - 120,
          align: 'center',
        });

      doc.end();
    });
  }
}

