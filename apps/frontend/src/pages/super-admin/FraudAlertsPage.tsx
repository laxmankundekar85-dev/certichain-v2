import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { EmptyState } from '@/components/common/EmptyState';

export default function FraudAlertsPage() {
  const queryClient = useQueryClient();

  const { data: alerts, isLoading } = useQuery({
    queryKey: ['fraud-alerts'],
    queryFn: () => v3EnterpriseService.listFraudAlerts(),
  });

  const scanMutation = useMutation({
    mutationFn: v3EnterpriseService.runFraudScan,
    onSuccess: res => {
      toast.success(`Risk scan completed: ${res.newAlertsCreated} new alert(s)`);
      queryClient.invalidateQueries({ queryKey: ['fraud-alerts'] });
    },
    onError: () => toast.error('Risk scan failed'),
  });

  const reviewMutation = useMutation({
    mutationFn: ({ id, status, notes }: { id: string; status: string; notes?: string }) =>
      v3EnterpriseService.reviewFraudAlert(id, status, notes),
    onSuccess: () => {
      toast.success('Alert status updated');
      queryClient.invalidateQueries({ queryKey: ['fraud-alerts'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1E293B]">Risk & Fraud Detection Alerts</h1>
          <p className="text-sm text-[#64748B]">
            Rules-based anomaly detection for human review. Alerts never auto-revoke credentials or alter blockchain roles.
          </p>
        </div>
        <button
          type="button"
          onClick={() => scanMutation.mutate()}
          disabled={scanMutation.isPending}
          className="inline-flex items-center gap-2 rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3] disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" />
          {scanMutation.isPending ? 'Scanning...' : 'Run Risk Scan'}
        </button>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : !alerts?.length ? (
        <EmptyState
          icon={<ShieldAlert className="h-9 w-9" />}
          title="No risk alerts detected"
          description="Click Run Risk Scan to evaluate issuance spikes, failed transactions, and verification anomalies."
        />
      ) : (
        <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Detected</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Human Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {alerts.map((a: any) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1E293B]">{a.category}</td>
                  <td className="px-4 py-3 text-xs font-semibold">{a.severity}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B] max-w-md">{a.reason}</td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{new Date(a.detectedAt).toLocaleString()}</td>
                  <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {a.status === 'OPEN' && (
                      <>
                        <button
                          type="button"
                          onClick={() => reviewMutation.mutate({ id: a.id, status: 'REVIEWED', notes: 'Reviewed by Super Admin' })}
                          className="rounded border border-teal-200 bg-teal-50 px-2 py-1 text-xs text-[#159B91]"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() => reviewMutation.mutate({ id: a.id, status: 'DISMISSED', notes: 'Expected operational activity' })}
                          className="rounded border border-[#E2E8F0] px-2 py-1 text-xs text-[#64748B]"
                        >
                          Dismiss
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
