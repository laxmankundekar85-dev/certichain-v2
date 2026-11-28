import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { StatCard } from '@/components/common/StatCard';

export default function ReconciliationPage() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['blockchain-reconciliation-report'],
    queryFn: v3EnterpriseService.getReconciliationReport,
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1E293B]">Blockchain Reconciliation</h1>
          <p className="text-sm text-[#64748B]">
            Read-only comparison of database transaction records against Sepolia on-chain state. Failed transactions are never auto-retried.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-2 rounded-md border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#1E293B] hover:bg-[#F3F6FA]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh Report
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard title="Inspected" value={data?.summary?.totalInspected ?? 0} icon={<RefreshCw className="h-4 w-4" />} />
        <StatCard title="Confirmed" value={data?.summary?.confirmed ?? 0} accent="emerald" icon={<RefreshCw className="h-4 w-4" />} />
        <StatCard title="Failed" value={data?.summary?.failed ?? 0} accent="rose" icon={<RefreshCw className="h-4 w-4" />} />
        <StatCard title="Mismatches" value={data?.summary?.mismatches ?? 0} accent="amber" icon={<RefreshCw className="h-4 w-4" />} />
      </div>

      <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
            <tr>
              <th className="px-4 py-3">Certificate ID</th>
              <th className="px-4 py-3">Version</th>
              <th className="px-4 py-3">DB Status</th>
              <th className="px-4 py-3">On-Chain</th>
              <th className="px-4 py-3">Mismatch</th>
              <th className="px-4 py-3">Safe Recommendation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0]">
            {(data?.items ?? []).map((item: any) => (
              <tr key={item.id}>
                <td className="px-4 py-3 font-mono text-xs font-medium">{item.certificateId}</td>
                <td className="px-4 py-3 text-xs">{item.contractVersion}</td>
                <td className="px-4 py-3"><StatusBadge status={item.txStatus} /></td>
                <td className="px-4 py-3 text-xs">
                  {item.onChainExists === null ? 'N/A' : item.onChainExists ? 'Present' : 'Not Found'}
                </td>
                <td className="px-4 py-3 text-xs font-semibold">
                  {item.mismatch ? <span className="text-[#D97706]">YES</span> : <span className="text-[#15803D]">NO</span>}
                </td>
                <td className="px-4 py-3 text-xs text-[#64748B] max-w-md">{item.recommendation}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
