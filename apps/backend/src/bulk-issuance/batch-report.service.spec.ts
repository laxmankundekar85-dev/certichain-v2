import { BatchItemStatus } from '@prisma/client';
import { BatchReportService } from './batch-report.service';

describe('BatchReportService', () => {
  it('generates CSV and XLSX buffers with formula-output escaping', async () => {
    const service = new BatchReportService();
    const items: any[] = [
      {
        rowNumber: 1,
        studentNumber: 'STU001',
        studentName: '=1+1',
        studentEmail: 'a@b.edu',
        courseName: 'CS',
        grade: 'A',
        issueDate: new Date('2026-11-27'),
        status: BatchItemStatus.COMPLETED,
        certificateId: 'CERT-1',
        txHash: '0x123',
        errorMessage: null,
        validationErrors: null,
      },
    ];

    const csv = await service.generateReportBuffer('BATCH-1', items, 'csv');
    expect(csv.mimeType).toContain('text/csv');
    expect(csv.buffer.toString('utf-8')).toContain("'=1+1");

    const xlsx = await service.generateReportBuffer('BATCH-1', items, 'xlsx');
    expect(xlsx.mimeType).toContain('spreadsheetml');
    expect(xlsx.buffer.length).toBeGreaterThan(100);
  });
});

