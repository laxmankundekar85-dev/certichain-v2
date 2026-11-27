import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Check, X, PauseCircle, PlayCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { ApprovalStatus } from '@certichain/shared-types';
import { institutionsService } from '@/services/institutions.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function InstitutionsPage({ defaultStatus }: { defaultStatus?: ApprovalStatus }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | ''>(defaultStatus ?? '');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const { data: institutions, isLoading } = useQuery({
    queryKey: ['institutions', statusFilter],
    queryFn: () => institutionsService.getAll(statusFilter || undefined),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['institutions'] });
    queryClient.invalidateQueries({ queryKey: ['analytics', 'super-admin'] });
  };

  const approveMutation = useMutation({
    mutationFn: institutionsService.approve,
    onSuccess: () => {
      toast.success('Institution approved and authorized');
      invalidate();
    },
    onError: () => toast.error('Failed to approve institution'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      institutionsService.reject(id, reason),
    onSuccess: () => {
      toast.success('Institution rejected');
      setRejectId(null);
      setRejectReason('');
      invalidate();
    },
    onError: () => toast.error('Failed to reject institution'),
  });

  const suspendMutation = useMutation({
    mutationFn: institutionsService.suspend,
    onSuccess: () => {
      toast.success('Institution suspended');
      invalidate();
    },
  });

  const reactivateMutation = useMutation({
    mutationFn: institutionsService.reactivate,
    onSuccess: () => {
      toast.success('Institution reactivated');
      invalidate();
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {defaultStatus === 'PENDING' ? 'Pending Institution Approvals' : 'Institution Management'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Review, approve, suspend, or reactivate participating educational institutions.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value as ApprovalStatus | '')}
          className="rounded-lg border bg-white px-3 py-2 text-sm"
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="APPROVED">Approved</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="REJECTED">Rejected</option>
        </select>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : !institutions || institutions.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-10 w-10" />}
          title="No institutions found"
          description="No institutions match the selected filter."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Institution</th>
                <th className="px-4 py-3">Reg. No</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Students / Certs</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {institutions.map(inst => (
                <tr key={inst.id} className="border-b last:border-0 hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{inst.name}</p>
                    <p className="text-xs text-slate-500">{inst.officialEmail}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{inst.registrationNo}</td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium">{inst.adminMapping?.user.name ?? '—'}</p>
                    <p className="text-slate-500">{inst.adminMapping?.user.email ?? '—'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {inst._count?.students ?? 0} students · {inst._count?.certificates ?? 0} certs
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inst.approvalStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {inst.approvalStatus === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => approveMutation.mutate(inst.id)}
                            disabled={approveMutation.isPending}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectId(inst.id)}
                            className="inline-flex items-center gap-1 rounded-md bg-rose-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {inst.approvalStatus === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => suspendMutation.mutate(inst.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-orange-300 bg-orange-50 px-2.5 py-1.5 text-xs font-medium text-orange-700 hover:bg-orange-100"
                        >
                          <PauseCircle className="h-3.5 w-3.5" /> Suspend
                        </button>
                      )}
                      {inst.approvalStatus === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() => reactivateMutation.mutate(inst.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                        >
                          <PlayCircle className="h-3.5 w-3.5" /> Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Reject Institution</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Provide a clear reason for rejecting this registration.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="e.g., Registration certificate could not be verified"
              className="mt-4 w-full rounded-lg border p-3 text-sm focus:outline-none focus:ring-2 focus:ring-certichain-500"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectId(null)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectReason.trim().length < 5 || rejectMutation.isPending}
                onClick={() => rejectMutation.mutate({ id: rejectId, reason: rejectReason.trim() })}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-500 disabled:opacity-50"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

