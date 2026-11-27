import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Eye, FilePlus2, Layers } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { batchesV3Service } from '@/services/v3-phase3.service';

export default function BatchesDashboardPage() {
  const { user } = useAuth();
  const basePath =
    user?.role === 'AUTHORIZED_ISSUER'
      ? '/issuer'
      : user?.role === 'SUPER_ADMIN'
        ? '/super-admin'
        : '/institution';

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data: stats } = useQuery({
    queryKey: ['v3-batch-stats'],
    queryFn: batchesV3Service.stats,
  });

  const { data, isLoading } = useQuery({
    queryKey: ['v3-batches', page, status, search],
    queryFn: () =>
      batchesV3Service.list({
        page,
        limit: 15,
        status: status || undefined,
        search: search || undefined,
      }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bulk Issuance Batches</h1>
          <p className="text-sm text-slate-500">Monitor batch progress, failures, retries, and reports</p>
        </div>
        {user?.role !== 'SUPER_ADMIN' && (
          <Link
            to={`${basePath}/bulk-issuance`}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" /> New Bulk Batch
          </Link>
        )}
      </div>

      {stats && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Total Batches</div>
            <div className="text-2xl font-bold text-slate-900">{stats.totalBatches}</div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-xs text-emerald-700">Successful Credentials</div>
            <div className="text-2xl font-bold text-emerald-900">{stats.successfulCredentials}</div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
            <div className="text-xs text-rose-700">Failed Credentials</div>
            <div className="text-2xl font-bold text-rose-900">{stats.failedCredentials}</div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="text-xs text-slate-500">Avg Processing Time</div>
            <div className="text-2xl font-bold text-slate-900">
              {stats.averageProcessingMs ? `${Math.round(stats.averageProcessingMs / 1000)}s` : '—'}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search batch code or name..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={status}
          onChange={e => {
            setStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="UPLOADED">UPLOADED</option>
          <option value="VALIDATED">VALIDATED</option>
          <option value="PROCESSING">PROCESSING</option>
          <option value="COMPLETED">COMPLETED</option>
          <option value="PARTIALLY_COMPLETED">PARTIALLY_COMPLETED</option>
          <option value="FAILED">FAILED</option>
          <option value="CANCELLED">CANCELLED</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Batch</th>
              <th className="px-4 py-3">Type / Template</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading batches...
                </td>
              </tr>
            )}
            {(data?.items ?? []).map(b => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-semibold text-slate-900">{b.name}</div>
                  <div className="font-mono text-xs text-slate-500">{b.batchCode}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <Layers className="h-3.5 w-3.5" /> {b.credentialType?.name}
                  </span>
                  <div>
                    {b.templateVersion?.template?.name} v{b.templateVersion?.version}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs">
                  <div>
                    {b.successCount} / {b.totalRecords} succeeded
                  </div>
                  {b.failedCount > 0 && <div className="text-rose-600">{b.failedCount} failed</div>}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                    {b.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <Link
                    to={`${basePath}/batches/${b.id}`}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-100"
                  >
                    <Eye className="h-3.5 w-3.5" /> View
                  </Link>
                  <button
                    onClick={() => batchesV3Service.downloadReport(b.id, 'csv')}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs hover:bg-slate-100"
                  >
                    <Download className="h-3.5 w-3.5" /> CSV
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

