import { Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { CredentialBatchItem } from '@prisma/client';

@Injectable()
export class BatchReportService {
  private escapeSpreadsheetOutput(value: string | null | undefined): string {
    const str = value ?? '';
    return /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  }

  async generateReportBuffer(
    batchCode: string,
    items: CredentialBatchItem[],
    format: 'csv' | 'xlsx' = 'csv',
  ): Promise<{ buffer: Buffer; mimeType: string; fileName: string }> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Batch Report');

    sheet.columns = [
      { header: 'Row', key: 'rowNumber', width: 8 },
      { header: 'Student ID', key: 'studentNumber', width: 16 },
      { header: 'Student Name', key: 'studentName', width: 24 },
      { header: 'Student Email', key: 'studentEmail', width: 28 },
      { header: 'Course', key: 'courseName', width: 28 },
      { header: 'Grade', key: 'grade', width: 10 },
      { header: 'Issue Date', key: 'issueDate', width: 14 },
      { header: 'Status', key: 'status', width: 18 },
      { header: 'Certificate ID', key: 'certificateId', width: 22 },
      { header: 'Tx Hash', key: 'txHash', width: 40 },
      { header: 'Errors', key: 'errorMessage', width: 40 },
    ];

    for (const item of items) {
      const validationErrs = Array.isArray(item.validationErrors)
        ? (item.validationErrors as string[]).join('; ')
        : '';
      sheet.addRow({
        rowNumber: item.rowNumber,
        studentNumber: this.escapeSpreadsheetOutput(item.studentNumber),
        studentName: this.escapeSpreadsheetOutput(item.studentName),
        studentEmail: this.escapeSpreadsheetOutput(item.studentEmail),
        courseName: this.escapeSpreadsheetOutput(item.courseName),
        grade: this.escapeSpreadsheetOutput(item.grade),
        issueDate: item.issueDate ? item.issueDate.toISOString().split('T')[0] : '',
        status: item.status,
        certificateId: item.certificateId ?? '',
        txHash: item.txHash ?? '',
        errorMessage: this.escapeSpreadsheetOutput(item.errorMessage || validationErrs),
      });
    }

    if (format === 'xlsx') {
      const arrayBuffer = await workbook.xlsx.writeBuffer();
      return {
        buffer: Buffer.from(arrayBuffer),
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `${batchCode}-report.xlsx`,
      };
    }

    const csvBuffer = await workbook.csv.writeBuffer();
    return {
      buffer: Buffer.from(csvBuffer),
      mimeType: 'text/csv; charset=utf-8',
      fileName: `${batchCode}-report.csv`,
    };
  }
}

