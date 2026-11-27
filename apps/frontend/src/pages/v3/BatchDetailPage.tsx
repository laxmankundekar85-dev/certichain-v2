import { useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Download, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { batchesV3Service } from '@/services/v3-phase3.service';

export default function BatchDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['v3-batch-detail', id],
    queryFn: () => batchesV3Service.detail(id!),
    enabled: Boolean(id),
    refetchInterval: query => {
      const status = query.state.data?.batch?.status;
      return status === 'PROCESSING' || status === 'VALIDATING' ? 2500 : false;
    },
  });

  if (isLoading || !data) {
    return <div className="p-6 text-sm text-slate-500">Loading batch details...</div>;
  }

  const { batch, items } = data;
  const pct =
    batch.totalRecords > 0 ? Math.round((batch.processedRecords / batch.totalRecords) * 100) : 0;

  const handleRetry = async () => {
    try {
      await batchesV3Service.retry(batch.id);
      toast.success('Failed records queued for retry');
      await qc.invalidateQueries({ queryKey: ['v3-batch-detail', id] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Retry failed');
    }
  };

  const handleCancel = async () => {
    try {
      await batchesV3Service.cancel(batch.id);
      toast.success('Pending batch items cancelled');
      await qc.invalidateQueries({ queryKey: ['v3-batch-detail', id] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Cancel failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{batch.name}</h1>
          <p className="font-mono text-xs text-slate-500">
            {batch.batchCode} · {batch.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => batchesV3Service.downloadReport(batch.id, 'csv')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> CSV Report
          </button>
          <button
            onClick={() => batchesV3Service.downloadReport(batch.id, 'xlsx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" /> XLSX Report
          </button>
          {batch.failedCount > 0 && (
            <button
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Retry Failed ({batch.failedCount})
            </button>
          )}
          {batch.status !== 'COMPLETED' && batch.status !== 'CANCELLED' && (
            <button
              onClick={handleCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              <Ban className="h-3.5 w-3.5" /> Cancel Pending
            </button>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-2">
        <div className="flex justify-between text-xs font-medium text-slate-600">
          <span>
            Processed {batch.processedRecords} of {batch.totalRecords} ({batch.successCount} succeeded,{' '}
            {batch.failedCount} failed)
          </span>
          <span>{pct}%</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="h-full bg-indigo-600 transition-all" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 uppercase text-slate-500">
            <tr>
              <th className="px-3 py-2">Row</th>
              <th className="px-3 py-2">Student</th>
              <th className="px-3 py-2">Course</th>
              <th className="px-3 py-2">Certificate ID</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Tx Hash</th>
              <th className="px-3 py-2">Error</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map(item => (
              <tr key={item.id}>
                <td className="px-3 py-2 font-mono">{item.rowNumber}</td>
                <td className="px-3 py-2">
                  {item.studentName} ({item.studentNumber})
                </td>
                <td className="px-3 py-2">{item.courseName}</td>
                <td className="px-3 py-2 font-mono">{item.certificateId ?? '—'}</td>
                <td className="px-3 py-2 font-medium">{item.status}</td>
                <td className="px-3 py-2 font-mono">
                  {item.txHash ? `${item.txHash.slice(0, 10)}...` : '—'}
                </td>
                <td className="px-3 py-2 text-rose-600">{item.errorMessage ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

