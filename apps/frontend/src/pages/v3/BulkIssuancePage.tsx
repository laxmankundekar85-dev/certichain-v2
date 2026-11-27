import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, FileSpreadsheet, Play, Upload, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { CredentialBatchItemRecord } from '@certichain/shared-types';
import { useAuth } from '@/hooks/useAuth';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import { batchesV3Service } from '@/services/v3-phase3.service';

export default function BulkIssuancePage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const basePath = user?.role === 'AUTHORIZED_ISSUER' ? '/issuer' : '/institution';

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [batchName, setBatchName] = useState('');
  const [credentialTypeId, setCredentialTypeId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({
    studentNumber: 'student_id',
    studentName: 'student_name',
    studentEmail: 'student_email',
    courseName: 'course',
    grade: 'grade',
    issueDate: 'issue_date',
  });
  const [schemaFields, setSchemaFields] = useState<any[]>([]);
  const [previewItems, setPreviewItems] = useState<CredentialBatchItemRecord[]>([]);
  const [summary, setSummary] = useState({ totalRecords: 0, validRecords: 0, invalidRecords: 0 });
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const { data: credTypes = [] } = useQuery({
    queryKey: ['v3-credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });
  const { data: templates = [] } = useQuery({
    queryKey: ['v3-templates'],
    queryFn: v3CredentialsService.getTemplates,
  });

  const publishedTemplates = templates.filter(
    t => t.status === 'PUBLISHED' && (!credentialTypeId || t.credentialTypeId === credentialTypeId),
  );

  const handleCreateBatch = async () => {
    if (!batchName.trim() || !credentialTypeId || !templateId) {
      toast.error('Enter batch name, credential type, and published template');
      return;
    }
    setBusy(true);
    try {
      const batch = await batchesV3Service.create({
        name: batchName.trim(),
        credentialTypeId,
        templateId,
      });
      setBatchId(batch.id);
      setStep(3);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to create batch');
    } finally {
      setBusy(false);
    }
  };

  const handleFileUpload = async (file: File) => {
    if (!batchId) return;
    setBusy(true);
    try {
      const res = await batchesV3Service.upload(batchId, file);
      setHeaders(res.headers);
      setSchemaFields(res.schemaFields ?? []);
      // Auto-match common header names
      const nextMap = { ...mapping };
      for (const h of res.headers) {
        const lower = h.toLowerCase();
        if (lower.includes('student_id') || lower === 'id') nextMap.studentNumber = h;
        if (lower.includes('student_name') || lower === 'name') nextMap.studentName = h;
        if (lower.includes('email')) nextMap.studentEmail = h;
        if (lower.includes('course')) nextMap.courseName = h;
        if (lower === 'grade') nextMap.grade = h;
        if (lower.includes('issue_date') || lower === 'date') nextMap.issueDate = h;
      }
      setMapping(nextMap);
      setStep(4);
      toast.success(`Uploaded ${res.totalRows} rows`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleValidate = async () => {
    setBusy(true);
    try {
      const res = await batchesV3Service.validate(batchId, mapping);
      setPreviewItems(res.items);
      setSummary({
        totalRecords: res.batch.totalRecords,
        validRecords: res.batch.validRecords,
        invalidRecords: res.batch.invalidRecords,
      });
      setStep(5);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Validation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!confirmed) return;
    setBusy(true);
    try {
      await batchesV3Service.confirm(batchId);
      toast.success('Batch processing started in background!');
      navigate(`${basePath}/batches/${batchId}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to start batch');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bulk Credential Issuance</h1>
        <p className="text-sm text-slate-500">
          Upload CSV/XLSX rosters, map schema fields, validate every row, and process in background
        </p>
      </div>

      {/* Stepper */}
      <div className="flex flex-wrap gap-2 text-xs">
        {[
          '1. Type',
          '2. Template',
          '3. Upload',
          '4. Map Columns',
          '5. Validate & Preview',
          '6. Confirm',
        ].map((label, idx) => (
          <div
            key={label}
            className={`rounded-full px-3 py-1 font-medium ${
              step === idx + 1
                ? 'bg-indigo-600 text-white'
                : step > idx + 1
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-slate-100 text-slate-500'
            }`}
          >
            {label}
          </div>
        ))}
      </div>

      {step <= 2 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Batch Name</label>
            <input
              type="text"
              value={batchName}
              onChange={e => setBatchName(e.target.value)}
              placeholder="e.g., Fall 2026 Computer Science Graduates"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Step 1: Credential Type
            </label>
            <select
              value={credentialTypeId}
              onChange={e => {
                setCredentialTypeId(e.target.value);
                setTemplateId('');
                setStep(2);
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">Select credential type...</option>
              {credTypes.filter(c => c.isActive).map(ct => (
                <option key={ct.id} value={ct.id}>
                  {ct.name} ({ct.code})
                </option>
              ))}
            </select>
          </div>

          {credentialTypeId && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Step 2: Published Template
              </label>
              <div className="grid gap-3 md:grid-cols-2">
                {publishedTemplates.map(tpl => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateId(tpl.id)}
                    className={`rounded-lg border p-3 text-left text-sm ${
                      templateId === tpl.id
                        ? 'border-indigo-600 bg-indigo-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="font-semibold text-slate-900">{tpl.name}</div>
                    <div className="text-xs text-slate-500">
                      v{tpl.publishedVersion ?? tpl.currentVersion} · Updated{' '}
                      {new Date(tpl.updatedAt).toLocaleDateString()}
                    </div>
                  </button>
                ))}
                {publishedTemplates.length === 0 && (
                  <p className="text-xs text-amber-700">
                    No published templates found for this credential type. Publish a template first.
                  </p>
                )}
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleCreateBatch}
            disabled={busy || !batchName || !credentialTypeId || !templateId}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Continue to File Upload
          </button>
        </div>
      )}

      {step === 3 && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-4">
          <FileSpreadsheet className="mx-auto h-10 w-10 text-indigo-600" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Upload CSV or XLSX Roster</h2>
            <p className="text-xs text-slate-500">
              Max 5MB, up to 2,000 rows. Formulas are automatically neutralized.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <Upload className="h-4 w-4" /> Choose File
            <input
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={e => {
                const f = e.target.files?.[0];
                if (f) void handleFileUpload(f);
              }}
            />
          </label>
        </div>
      )}

      {step === 4 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="font-semibold text-slate-900">Map Uploaded Columns</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {[
              { key: 'studentNumber', label: 'Student ID *' },
              { key: 'studentName', label: 'Student Name *' },
              { key: 'studentEmail', label: 'Student Email *' },
              { key: 'courseName', label: 'Course / Title *' },
              { key: 'grade', label: 'Grade' },
              { key: 'issueDate', label: 'Issue Date *' },
              { key: 'expiresAt', label: 'Expiry Date' },
              ...schemaFields.map((f: any) => ({ key: f.key, label: `${f.label} (Schema)` })),
            ].map(field => (
              <div key={field.key}>
                <label className="mb-1 block text-xs font-medium text-slate-700">{field.label}</label>
                <select
                  value={mapping[field.key] ?? ''}
                  onChange={e => setMapping(prev => ({ ...prev, [field.key]: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">-- Not Mapped --</option>
                  {headers.map(h => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
          <button
            onClick={handleValidate}
            disabled={busy}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {busy ? 'Validating...' : 'Validate Rows'}
          </button>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Rows</div>
              <div className="text-2xl font-bold text-slate-900">{summary.totalRecords}</div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="text-xs text-emerald-700">Valid Rows</div>
              <div className="text-2xl font-bold text-emerald-900">{summary.validRecords}</div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <div className="text-xs text-rose-700">Invalid Rows</div>
              <div className="text-2xl font-bold text-rose-900">{summary.invalidRecords}</div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Row</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Course</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewItems.slice(0, 100).map(item => (
                  <tr key={item.id}>
                    <td className="px-3 py-2 font-mono">{item.rowNumber}</td>
                    <td className="px-3 py-2">
                      {item.studentName} ({item.studentNumber})
                    </td>
                    <td className="px-3 py-2">{item.studentEmail}</td>
                    <td className="px-3 py-2">{item.courseName}</td>
                    <td className="px-3 py-2">
                      {item.status === 'VALIDATED' ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Valid
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-rose-700 font-medium">
                          <AlertCircle className="h-3.5 w-3.5" /> Invalid
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-rose-600">
                      {Array.isArray(item.validationErrors) ? item.validationErrors.join('; ') : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              onClick={() => batchesV3Service.downloadReport(batchId, 'csv')}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Download Validation CSV
            </button>
            <button
              onClick={() => setStep(6)}
              disabled={summary.validRecords === 0}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              Proceed to Confirmation
            </button>
          </div>
        </div>
      )}

      {step === 6 && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Confirm Batch Issuance</h2>
          <p className="text-sm text-slate-600">
            Ready to issue <strong>{summary.validRecords}</strong> valid credentials for batch{' '}
            <strong>{batchName}</strong>. {summary.invalidRecords} invalid rows will be skipped.
          </p>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={e => setConfirmed(e.target.checked)}
            />
            I confirm that all validated student records are accurate and authorized for on-chain anchoring.
          </label>
          <button
            onClick={handleConfirm}
            disabled={!confirmed || busy}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" /> {busy ? 'Starting...' : 'Start Background Issuance'}
          </button>
        </div>
      )}
    </div>
  );
}
