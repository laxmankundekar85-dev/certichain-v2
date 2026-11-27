import { BadRequestException, Injectable } from '@nestjs/common';
import { BatchItemStatus, BatchStatus, CertificateStatus, Prisma } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { SchemaFieldDefinition } from '@certichain/shared-types';
import { PrismaService } from '../prisma/prisma.service';
import { validateCredentialPayloadAgainstSchema } from '../credential-schemas/schema-validator.util';

export interface ParsedSpreadsheet {
  format: 'csv' | 'xlsx';
  headers: string[];
  rows: Record<string, string>[];
}

const MAX_ROWS = 2000;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class BatchValidationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Neutralizes spreadsheet formula injection (CSV/Excel DDE & formula prefixes).
   */
  sanitizeCell(raw: unknown): string {
    if (raw === null || raw === undefined) return '';
    let str = '';
    if (raw instanceof Date) {
      str = raw.toISOString().split('T')[0];
    } else if (typeof raw === 'object' && 'text' in (raw as Record<string, unknown>)) {
      str = String((raw as { text: unknown }).text ?? '');
    } else {
      str = String(raw);
    }
    const trimmed = str.trim();
    if (/^[=+\-@\t\r]/.test(trimmed)) {
      return trimmed.replace(/^[=+\-@\t\r]+/, '').trim();
    }
    return trimmed;
  }

  async parseSpreadsheet(file: Express.Multer.File): Promise<ParsedSpreadsheet> {
    if (!file) throw new BadRequestException('Spreadsheet file is required');
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('Uploaded file exceeds 5MB limit');
    }

    const lowerName = file.originalname.toLowerCase();
    const isCsv = lowerName.endsWith('.csv');
    const isXlsx = lowerName.endsWith('.xlsx');

    if (!isCsv && !isXlsx) {
      throw new BadRequestException('Only .csv and .xlsx files are supported');
    }

    const allowedMimes = [
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/octet-stream',
    ];
    if (file.mimetype && !allowedMimes.includes(file.mimetype)) {
      throw new BadRequestException(`Unsupported MIME type: ${file.mimetype}`);
    }

    const workbook = new ExcelJS.Workbook();
    let worksheet: ExcelJS.Worksheet | undefined;

    try {
      if (isCsv) {
        const stream = Readable.from(file.buffer);
        worksheet = await workbook.csv.read(stream);
      } else {
        await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer);
        worksheet = workbook.worksheets[0];
      }
    } catch {
      throw new BadRequestException('Failed to parse spreadsheet file. Verify valid CSV/XLSX format.');
    }

    if (!worksheet || worksheet.rowCount < 2) {
      throw new BadRequestException('Spreadsheet must contain a header row and at least one data row');
    }

    const headerRow = worksheet.getRow(1);
    const headers: string[] = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const val = this.sanitizeCell(cell.value);
      if (val) headers[colNumber - 1] = val;
    });

    const cleanHeaders = headers.filter(Boolean);
    if (cleanHeaders.length === 0) {
      throw new BadRequestException('Spreadsheet header row is empty');
    }

    const rows: Record<string, string>[] = [];
    for (let r = 2; r <= worksheet.rowCount; r++) {
      const row = worksheet.getRow(r);
      const record: Record<string, string> = {};
      let hasAnyValue = false;

      for (let c = 0; c < headers.length; c++) {
        const key = headers[c];
        if (!key) continue;
        const val = this.sanitizeCell(row.getCell(c + 1).value);
        record[key] = val;
        if (val !== '') hasAnyValue = true;
      }

      if (hasAnyValue) {
        rows.push(record);
      }
      if (rows.length > MAX_ROWS) {
        throw new BadRequestException(`Maximum ${MAX_ROWS} rows per batch exceeded`);
      }
    }

    if (rows.length === 0) {
      throw new BadRequestException('No non-empty data rows found in spreadsheet');
    }

    return { format: isCsv ? 'csv' : 'xlsx', headers: cleanHeaders, rows };
  }

  async validateAndPersistRows(
    batchId: string,
    institutionId: string,
    rows: Record<string, string>[],
    columnMapping: Record<string, string>,
    schemaFields: SchemaFieldDefinition[],
  ) {
    const requiredMapped = ['studentNumber', 'studentName', 'studentEmail', 'courseName', 'issueDate'];
    for (const reqKey of requiredMapped) {
      if (!columnMapping[reqKey]) {
        throw new BadRequestException(`Column mapping is missing required field: ${reqKey}`);
      }
    }

    // Check existing active/pending certificates in this institution for conflict detection
    const existingCerts = await this.prisma.certificate.findMany({
      where: {
        institutionId,
        status: { in: [CertificateStatus.PENDING, CertificateStatus.ACTIVE, CertificateStatus.ISSUED, CertificateStatus.REINSTATED] },
      },
      select: {
        courseName: true,
        student: { select: { studentNumber: true } },
      },
    });
    const existingKeys = new Set(
      existingCerts.map(c => `${c.student.studentNumber.toLowerCase()}::${c.courseName.toLowerCase()}`),
    );

    const seenInBatch = new Set<string>();
    const itemsData: Prisma.CredentialBatchItemCreateManyInput[] = [];
    let validRecords = 0;
    let invalidRecords = 0;

    for (let idx = 0; idx < rows.length; idx++) {
      const rowNumber = idx + 1;
      const raw = rows[idx];
      const mapped = this.mapRow(raw, columnMapping, schemaFields);
      const errors = this.validateMappedRow(mapped, schemaFields, seenInBatch, existingKeys);

      const isValid = errors.length === 0;
      if (isValid) validRecords++;
      else invalidRecords++;

      itemsData.push({
        batchId,
        rowNumber,
        idempotencyKey: `batch:${batchId}:row:${rowNumber}`,
        studentNumber: mapped.studentNumber || `ROW-${rowNumber}`,
        studentName: mapped.studentName || 'Unknown',
        studentEmail: mapped.studentEmail || 'invalid@example.invalid',
        courseName: mapped.courseName || 'Unspecified',
        grade: mapped.grade || null,
        issueDate: mapped.parsedIssueDate ?? null,
        expiresAt: mapped.parsedExpiresAt ?? null,
        customFields: mapped.customFields as Prisma.InputJsonValue,
        rawRow: raw as Prisma.InputJsonValue,
        validationErrors: isValid ? Prisma.JsonNull : (errors as Prisma.InputJsonValue),
        status: isValid ? BatchItemStatus.VALIDATED : BatchItemStatus.INVALID,
      });
    }

    await this.prisma.$transaction(async tx => {
      await tx.credentialBatchItem.deleteMany({ where: { batchId } });
      await tx.credentialBatchItem.createMany({ data: itemsData });
      await tx.credentialBatch.update({
        where: { id: batchId },
        data: {
          columnMapping: columnMapping as Prisma.InputJsonValue,
          totalRecords: rows.length,
          validRecords,
          invalidRecords,
          status: BatchStatus.VALIDATED,
        },
      });
    });

    return { totalRecords: rows.length, validRecords, invalidRecords };
  }

  validateSingleItemFields(
    input: {
      studentNumber: string;
      studentName: string;
      studentEmail: string;
      courseName: string;
      grade?: string | null;
      issueDate?: string | null;
      expiresAt?: string | null;
      customFields?: Record<string, unknown>;
    },
    schemaFields: SchemaFieldDefinition[],
  ): { errors: string[]; parsedIssueDate?: Date; parsedExpiresAt?: Date; customFields: Record<string, unknown> } {
    const errors: string[] = [];
    if (!input.studentNumber?.trim()) errors.push('Student ID is required');
    if (!input.studentName?.trim()) errors.push('Student name is required');
    if (!input.studentEmail?.trim() || !EMAIL_REGEX.test(input.studentEmail.trim())) {
      errors.push('Valid student email is required');
    }
    if (!input.courseName?.trim()) errors.push('Course / credential title is required');

    let parsedIssueDate: Date | undefined;
    if (!input.issueDate || Number.isNaN(Date.parse(input.issueDate))) {
      errors.push('Valid issue date is required (YYYY-MM-DD)');
    } else {
      parsedIssueDate = new Date(input.issueDate);
    }

    let parsedExpiresAt: Date | undefined;
    if (input.expiresAt) {
      if (Number.isNaN(Date.parse(input.expiresAt))) {
        errors.push('Invalid expiry date format');
      } else {
        parsedExpiresAt = new Date(input.expiresAt);
        if (parsedIssueDate && parsedExpiresAt <= parsedIssueDate) {
          errors.push('Expiry date must be after issue date');
        }
      }
    }

    let customFields = input.customFields ?? {};
    if (schemaFields.length > 0) {
      try {
        customFields = validateCredentialPayloadAgainstSchema(schemaFields, customFields);
      } catch (err) {
        errors.push((err as Error).message);
      }
    }

    return { errors, parsedIssueDate, parsedExpiresAt, customFields };
  }

  private mapRow(
    raw: Record<string, string>,
    columnMapping: Record<string, string>,
    schemaFields: SchemaFieldDefinition[],
  ) {
    const get = (key: string) => {
      const col = columnMapping[key];
      return col ? (raw[col] ?? '').trim() : '';
    };

    const customFields: Record<string, unknown> = {};
    for (const field of schemaFields) {
      const mappedCol = columnMapping[field.key] ?? field.key;
      if (raw[mappedCol] !== undefined && raw[mappedCol] !== '') {
        if (field.type === 'boolean') {
          customFields[field.key] = ['true', '1', 'yes'].includes(raw[mappedCol].toLowerCase());
        } else if (field.type === 'multiselect') {
          customFields[field.key] = raw[mappedCol].split(',').map(s => s.trim()).filter(Boolean);
        } else {
          customFields[field.key] = raw[mappedCol];
        }
      }
    }

    const issueDateStr = get('issueDate');
    const expiresAtStr = get('expiresAt');

    return {
      studentNumber: get('studentNumber'),
      studentName: get('studentName'),
      studentEmail: get('studentEmail').toLowerCase(),
      courseName: get('courseName'),
      grade: get('grade') || null,
      issueDateStr,
      expiresAtStr,
      parsedIssueDate: issueDateStr && !Number.isNaN(Date.parse(issueDateStr)) ? new Date(issueDateStr) : undefined,
      parsedExpiresAt: expiresAtStr && !Number.isNaN(Date.parse(expiresAtStr)) ? new Date(expiresAtStr) : undefined,
      customFields,
    };
  }

  private validateMappedRow(
    mapped: ReturnType<BatchValidationService['mapRow']>,
    schemaFields: SchemaFieldDefinition[],
    seenInBatch: Set<string>,
    existingKeys: Set<string>,
  ): string[] {
    const errors: string[] = [];
    if (!mapped.studentNumber) errors.push('Missing studentNumber');
    if (!mapped.studentName) errors.push('Missing studentName');
    if (!mapped.studentEmail || !EMAIL_REGEX.test(mapped.studentEmail)) {
      errors.push('Invalid or missing studentEmail');
    }
    if (!mapped.courseName) errors.push('Missing courseName');
    if (!mapped.parsedIssueDate) errors.push('Invalid or missing issueDate');
    if (mapped.expiresAtStr && !mapped.parsedExpiresAt) errors.push('Invalid expiresAt date');
    if (mapped.parsedIssueDate && mapped.parsedExpiresAt && mapped.parsedExpiresAt <= mapped.parsedIssueDate) {
      errors.push('expiresAt must be after issueDate');
    }

    if (mapped.studentNumber && mapped.courseName) {
      const compositeKey = `${mapped.studentNumber.toLowerCase()}::${mapped.courseName.toLowerCase()}`;
      if (seenInBatch.has(compositeKey)) {
        errors.push(`Duplicate student+course in uploaded file (${mapped.studentNumber})`);
      } else {
        seenInBatch.add(compositeKey);
      }
      if (existingKeys.has(compositeKey)) {
        errors.push(`Existing active/pending credential conflict for ${mapped.studentNumber}`);
      }
    }

    if (schemaFields.length > 0) {
      try {
        mapped.customFields = validateCredentialPayloadAgainstSchema(schemaFields, mapped.customFields);
      } catch (err) {
        errors.push((err as Error).message);
      }
    }

    return errors;
  }
}

