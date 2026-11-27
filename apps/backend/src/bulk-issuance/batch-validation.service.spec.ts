import { BadRequestException } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { BatchValidationService } from './batch-validation.service';

describe('BatchValidationService', () => {
  const makeService = () => {
    const prisma: any = {
      certificate: { findMany: jest.fn().mockResolvedValue([]) },
      credentialBatchItem: { deleteMany: jest.fn(), createMany: jest.fn() },
      credentialBatch: { update: jest.fn() },
      $transaction: jest.fn(async (cb: any) => cb(prisma)),
    };
    return { service: new BatchValidationService(prisma), prisma };
  };

  it('parses CSV safely and neutralizes spreadsheet formula injection', async () => {
    const { service } = makeService();
    const csv = [
      'student_name,student_email,student_id,course,grade,issue_date',
      '=CMD("calc"),john@example.edu,STU001,Computer Science,A,2026-11-27',
    ].join('\n');

    const parsed = await service.parseSpreadsheet({
      originalname: 'roster.csv',
      mimetype: 'text/csv',
      size: Buffer.byteLength(csv),
      buffer: Buffer.from(csv, 'utf-8'),
    } as Express.Multer.File);

    expect(parsed.format).toBe('csv');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0].student_name.startsWith('=')).toBe(false);
  });

  it('parses XLSX files using ExcelJS and rejects unsupported extensions', async () => {
    const { service } = makeService();
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sheet1');
    ws.addRow(['student_name', 'student_email', 'student_id', 'course', 'grade', 'issue_date']);
    ws.addRow(['Jane Smith', 'jane@example.edu', 'STU002', 'IT', 'B', '2026-11-27']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const parsed = await service.parseSpreadsheet({
      originalname: 'roster.xlsx',
      mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      size: buf.length,
      buffer: buf,
    } as Express.Multer.File);

    expect(parsed.format).toBe('xlsx');
    expect(parsed.rows[0].student_id).toBe('STU002');

    await expect(
      service.parseSpreadsheet({
        originalname: 'malware.exe',
        mimetype: 'application/octet-stream',
        size: 100,
        buffer: Buffer.from('test'),
      } as Express.Multer.File),
    ).rejects.toThrow(BadRequestException);
  });

  it('detects invalid emails, duplicate rows in batch, and existing credential conflicts', async () => {
    const { service, prisma } = makeService();
    prisma.certificate.findMany.mockResolvedValue([
      { courseName: 'Computer Science', student: { studentNumber: 'STU-EXISTING' } },
    ]);

    const summary = await service.validateAndPersistRows(
      'batch-1',
      'inst-1',
      [
        {
          student_id: 'STU001',
          student_name: 'Alice',
          student_email: 'alice@example.edu',
          course: 'Math',
          issue_date: '2026-11-27',
        },
        {
          student_id: 'STU001',
          student_name: 'Alice Dup',
          student_email: 'bad-email',
          course: 'Math',
          issue_date: '2026-11-27',
        },
        {
          student_id: 'STU-EXISTING',
          student_name: 'Bob',
          student_email: 'bob@example.edu',
          course: 'Computer Science',
          issue_date: '2026-11-27',
        },
      ],
      {
        studentNumber: 'student_id',
        studentName: 'student_name',
        studentEmail: 'student_email',
        courseName: 'course',
        issueDate: 'issue_date',
      },
      [],
    );

    expect(summary.totalRecords).toBe(3);
    expect(summary.validRecords).toBe(1);
    expect(summary.invalidRecords).toBe(2);
  });
});

