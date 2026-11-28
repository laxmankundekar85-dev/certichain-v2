import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ClipboardCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function ApprovalsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'issuance' | 'corrections'>('issuance');
  const [newTitle, setNewTitle] = useState('');
  const [requestType, setRequestType] = useState('BATCH');

  const { data: approvals, isLoading: loadingApprovals } = useQuery({
    queryKey: ['institution-approvals'],
    queryFn: () => v3EnterpriseService.listApprovals(),
  });

  const { data: corrections, isLoading: loadingCorrections } = useQuery({
    queryKey: ['institution-corrections'],
    queryFn: v3EnterpriseService.listInstitutionCorrections,
  });

  const createMutation = useMutation({
    mutationFn: v3EnterpriseService.createApproval,
    onSuccess: () => {
      toast.success('Approval request submitted');
      setNewTitle('');
      queryClient.invalidateQueries({ queryKey: ['institution-approvals'] });
    },
  });

  const coordMutation = useMutation({
    mutationFn: ({ id, decision, notes }: { id: string; decision: 'APPROVE' | 'REJECT'; notes?: string }) =>
      v3EnterpriseService.coordinatorReviewApproval(id, decision, notes),
    onSuccess: () => {
      toast.success('Coordinator review recorded');
      queryClient.invalidateQueries({ queryKey: ['institution-approvals'] });
    },
  });

  const adminMutation = useMutation({
    mutationFn: ({ id, decision, notes }: { id: string; decision: 'APPROVE' | 'REJECT'; notes?: string }) =>
      v3EnterpriseService.adminReviewApproval(id, decision, notes),
    onSuccess: () => {
      toast.success('Final admin decision recorded');
      queryClient.invalidateQueries({ queryKey: ['institution-approvals'] });
    },
  });

  const reviewCorrectionMutation = useMutation({
    mutationFn: ({ id, decision, notes }: { id: string; decision: 'APPROVED' | 'REJECTED'; notes?: string }) =>
      v3EnterpriseService.reviewCorrection(id, decision, notes),
    onSuccess: () => {
      toast.success('Correction request updated');
      queryClient.invalidateQueries({ queryKey: ['institution-corrections'] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1E293B]">Approvals & Correction Reviews</h1>
          <p className="text-sm text-[#64748B]">
            Multi-level issuance approvals (Operator → Coordinator → Admin) and student correction requests.
          </p>
        </div>
        <div className="inline-flex rounded-md border border-[#E2E8F0] bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('issuance')}
            className={`rounded px-3 py-1.5 font-medium ${tab === 'issuance' ? 'bg-[#2878C8] text-white' : 'text-[#64748B]'}`}
          >
            Issuance Approvals ({approvals?.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab('corrections')}
            className={`rounded px-3 py-1.5 font-medium ${tab === 'corrections' ? 'bg-[#2878C8] text-white' : 'text-[#64748B]'}`}
          >
            Correction Requests ({corrections?.length ?? 0})
          </button>
        </div>
      </div>

      {tab === 'issuance' ? (
        <div className="space-y-5">
          <form
            onSubmit={e => {
              e.preventDefault();
              createMutation.mutate({ requestType, title: newTitle, payload: { submittedFrom: 'portal' } });
            }}
            className="flex flex-col sm:flex-row gap-3 rounded-lg border border-[#E2E8F0] bg-white p-4"
          >
            <select
              value={requestType}
              onChange={e => setRequestType(e.target.value)}
              className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="BATCH">Batch Issuance</option>
              <option value="SINGLE">Single Credential</option>
            </select>
            <input
              required
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="Approval request title (e.g., Fall 2026 CSE Graduating Batch)"
              className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]"
            >
              Submit for Approval
            </button>
          </form>

          {loadingApprovals ? (
            <LoadingSkeleton rows={4} />
          ) : !approvals?.length ? (
            <EmptyState
              icon={<ClipboardCheck className="h-9 w-9" />}
              title="No approval requests"
              description="Submit a batch or credential issuance request for coordinator and admin sign-off."
            />
          ) : (
            <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Request</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Created</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {approvals.map((a: any) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3 font-medium text-[#1E293B]">
                        {a.title}
                        {a.rejectionReason && (
                          <p className="text-xs text-[#DC2626] mt-0.5">Reason: {a.rejectionReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">{a.requestType}</td>
                      <td className="px-4 py-3"><StatusBadge status={a.status} /></td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {new Date(a.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {a.status === 'PENDING_COORDINATOR' && (
                          <>
                            <button
                              type="button"
                              onClick={() => coordMutation.mutate({ id: a.id, decision: 'APPROVE' })}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#15803D]"
                            >
                              <Check className="h-3.5 w-3.5" /> Coordinator Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => coordMutation.mutate({ id: a.id, decision: 'REJECT', notes: 'Rejected at coordinator review' })}
                              className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-[#DC2626]"
                            >
                              <X className="h-3.5 w-3.5" /> Reject
                            </button>
                          </>
                        )}
                        {(a.status === 'PENDING_ADMIN' || a.status === 'PENDING_COORDINATOR') && (
                          <button
                            type="button"
                            onClick={() => adminMutation.mutate({ id: a.id, decision: 'APPROVE' })}
                            className="inline-flex items-center gap-1 rounded bg-[#2878C8] px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Admin Final Approve
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : loadingCorrections ? (
        <LoadingSkeleton rows={4} />
      ) : !corrections?.length ? (
        <EmptyState
          icon={<ClipboardCheck className="h-9 w-9" />}
          title="No correction requests"
          description="Student credential correction requests will appear here for review."
        />
      ) : (
        <div className="rounded-lg border border-[#E2E8F0] bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Certificate</th>
                <th className="px-4 py-3">Field & Change</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Decision</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {corrections.map((c: any) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono text-xs">{c.certificateId}</td>
                  <td className="px-4 py-3 text-xs">
                    <span className="font-semibold">{c.fieldName}:</span>{' '}
                    <span className="line-through text-[#64748B]">{c.currentValue}</span> →{' '}
                    <span className="font-medium text-[#1E293B]">{c.requestedValue}</span>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">{c.reason}</td>
                  <td className="px-4 py-3"><StatusBadge status={c.status} /></td>
                  <td className="px-4 py-3 text-right space-x-2">
                    {c.status === 'PENDING' && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            reviewCorrectionMutation.mutate({
                              id: c.id,
                              decision: 'APPROVED',
                              notes: 'Approved for lifecycle supersede/reissue',
                            })
                          }
                          className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#15803D]"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reviewCorrectionMutation.mutate({
                              id: c.id,
                              decision: 'REJECTED',
                              notes: 'Insufficient supporting record',
                            })
                          }
                          className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-[#DC2626]"
                        >
                          Reject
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
