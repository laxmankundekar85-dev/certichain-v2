import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Check,
  Eye,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import type { ApprovalStatus } from '@certichain/shared-types';
import { institutionsService } from '@/services/institutions.service';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function InstitutionsPage({ defaultStatus }: { defaultStatus?: ApprovalStatus }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<ApprovalStatus | ''>(defaultStatus ?? '');
  const [search, setSearch] = useState('');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [invitationBanner, setInvitationBanner] = useState<{ name: string; link: string } | null>(null);

  const [form, setForm] = useState({
    name: '',
    institutionCode: '',
    registrationNo: '',
    institutionType: 'University',
    officialEmail: '',
    phone: '',
    country: '',
    state: '',
    city: '',
    website: '',
    address: '',
    logoUrl: '',
    primaryAdminName: '',
    primaryAdminEmail: '',
  });

  const { data: institutions, isLoading } = useQuery({
    queryKey: ['institutions', statusFilter],
    queryFn: () => institutionsService.getAll(statusFilter || undefined),
  });

  const { data: detailData, isLoading: loadingDetail } = useQuery({
    queryKey: ['institution-details', detailId],
    queryFn: () => v3EnterpriseService.getInstitutionDetails(detailId!),
    enabled: Boolean(detailId),
  });

  const filtered = useMemo(() => {
    if (!institutions) return [];
    const q = search.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter(
      inst =>
        inst.name.toLowerCase().includes(q) ||
        inst.registrationNo.toLowerCase().includes(q) ||
        inst.officialEmail.toLowerCase().includes(q),
    );
  }, [institutions, search]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['institutions'] });
    queryClient.invalidateQueries({ queryKey: ['analytics', 'super-admin'] });
    if (detailId) queryClient.invalidateQueries({ queryKey: ['institution-details', detailId] });
  };

  const createMutation = useMutation({
    mutationFn: v3EnterpriseService.adminCreateInstitution,
    onSuccess: () => {
      toast.success('Institution created in PENDING status. Review and approve to issue invitation.');
      setAddOpen(false);
      setForm({
        name: '',
        institutionCode: '',
        registrationNo: '',
        institutionType: 'University',
        officialEmail: '',
        phone: '',
        country: '',
        state: '',
        city: '',
        website: '',
        address: '',
        logoUrl: '',
        primaryAdminName: '',
        primaryAdminEmail: '',
      });
      invalidate();
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Failed to create institution'),
  });

  const approveMutation = useMutation({
    mutationFn: institutionsService.approve,
    onSuccess: (res: any) => {
      toast.success('Institution approved in database');
      if (res?.invitationToken) {
        setInvitationBanner({
          name: res.institution?.name ?? 'Institution',
          link: `${window.location.origin}/invitations/accept?type=institution&token=${res.invitationToken}`,
        });
      }
      invalidate();
    },
    onError: () => toast.error('Failed to approve institution'),
  });

  const approveV3Mutation = useMutation({
    mutationFn: v3EnterpriseService.approveInstitutionV3OnChain,
    onSuccess: res => {
      toast.success(`V3 on-chain approval confirmed (Block #${res.blockNumber})`);
      invalidate();
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'V3 on-chain approval failed'),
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
          <h1 className="text-xl font-semibold text-[#1E293B]">
            {defaultStatus === 'PENDING' ? 'Pending Institution Approvals' : 'Institution Management'}
          </h1>
          <p className="text-sm text-[#64748B]">
            Add, review, approve, and verify on-chain V3 status for participating institutions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search name, reg no..."
              className="rounded-md border border-[#E2E8F0] bg-white pl-8 pr-3 py-1.5 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as ApprovalStatus | '')}
            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="PENDING">Pending</option>
            <option value="APPROVED">Approved</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="REJECTED">Rejected</option>
          </select>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#2878C8] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]"
          >
            <Plus className="h-4 w-4" />
            Add Institution
          </button>
        </div>
      </div>

      {invitationBanner && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 p-4 text-xs space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#159B91]">
              Secure Primary Admin Invitation Generated for {invitationBanner.name}
            </span>
            <button type="button" onClick={() => setInvitationBanner(null)} className="text-[#64748B]">
              Dismiss
            </button>
          </div>
          <p className="text-[#1E293B]">
            Share this one-time setup link with the institution administrator (no default password was created):
          </p>
          <code className="block rounded bg-white p-2 font-mono text-[11px] break-all border border-[#E2E8F0]">
            {invitationBanner.link}
          </code>
        </div>
      )}

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-10 w-10" />}
          title="No institutions found"
          description="Try clearing filters or click Add Institution to register a new institution."
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
          <table className="w-full text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F3F6FA] text-left text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Institution</th>
                <th className="px-4 py-3">Reg. No</th>
                <th className="px-4 py-3">Admin</th>
                <th className="px-4 py-3">Students / Certs</th>
                <th className="px-4 py-3">DB Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map(inst => (
                <tr key={inst.id} className="hover:bg-[#F3F6FA]/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#1E293B]">{inst.name}</p>
                    <p className="text-xs text-[#64748B]">{inst.officialEmail}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{inst.registrationNo}</td>
                  <td className="px-4 py-3 text-xs">
                    <p className="font-medium text-[#1E293B]">{inst.adminMapping?.user.name ?? 'Pending Setup'}</p>
                    <p className="text-[#64748B]">{inst.adminMapping?.user.email ?? 'Invitation workflow'}</p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#64748B]">
                    {inst._count?.students ?? 0} students · {inst._count?.certificates ?? 0} certs
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={inst.approvalStatus} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDetailId(inst.id)}
                        className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#1E293B] hover:bg-[#F3F6FA]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Details
                      </button>
                      {inst.approvalStatus === 'PENDING' && (
                        <>
                          <button
                            type="button"
                            onClick={() => approveMutation.mutate(inst.id)}
                            disabled={approveMutation.isPending}
                            className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                          >
                            <Check className="h-3.5 w-3.5" /> Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectId(inst.id)}
                            className="inline-flex items-center gap-1 rounded bg-[#DC2626] px-2.5 py-1 text-xs font-medium text-white hover:opacity-90"
                          >
                            <X className="h-3.5 w-3.5" /> Reject
                          </button>
                        </>
                      )}
                      {inst.approvalStatus === 'APPROVED' && (
                        <button
                          type="button"
                          onClick={() => suspendMutation.mutate(inst.id)}
                          className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-[#D97706]"
                        >
                          <PauseCircle className="h-3.5 w-3.5" /> Suspend
                        </button>
                      )}
                      {inst.approvalStatus === 'SUSPENDED' && (
                        <button
                          type="button"
                          onClick={() => reactivateMutation.mutate(inst.id)}
                          className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-[#15803D]"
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

      {/* Add Institution Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <form
            onSubmit={e => {
              e.preventDefault();
              createMutation.mutate(form);
            }}
            className="w-full max-w-2xl rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <div>
                <h3 className="text-base font-semibold text-[#1E293B]">Add New Institution</h3>
                <p className="text-xs text-[#64748B]">
                  Created in PENDING status. Primary administrator receives an invitation upon approval.
                </p>
              </div>
              <button type="button" onClick={() => setAddOpen(false)}>
                <X className="h-4 w-4 text-[#64748B]" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <input required placeholder="Institution Name *" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input required placeholder="Registration No *" value={form.registrationNo} onChange={e => setForm({ ...form, registrationNo: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="Institution Code (e.g., MIT-01)" value={form.institutionCode} onChange={e => setForm({ ...form, institutionCode: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <select value={form.institutionType} onChange={e => setForm({ ...form, institutionType: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2">
                <option value="University">University</option>
                <option value="Engineering College">Engineering College</option>
                <option value="Training Institute">Training Institute</option>
                <option value="Government Body">Government Body</option>
              </select>
              <input required type="email" placeholder="Official Email *" value={form.officialEmail} onChange={e => setForm({ ...form, officialEmail: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="Contact Number" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="Country" value={form.country} onChange={e => setForm({ ...form, country: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="State / Province" value={form.state} onChange={e => setForm({ ...form, state: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="City" value={form.city} onChange={e => setForm({ ...form, city: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="Official Website" value={form.website} onChange={e => setForm({ ...form, website: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input placeholder="Address" value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} className="sm:col-span-2 rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input required placeholder="Primary Admin Name *" value={form.primaryAdminName} onChange={e => setForm({ ...form, primaryAdminName: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
              <input required type="email" placeholder="Primary Admin Email *" value={form.primaryAdminEmail} onChange={e => setForm({ ...form, primaryAdminEmail: e.target.value })} className="rounded-md border border-[#E2E8F0] px-3 py-2" />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
              <button type="button" onClick={() => setAddOpen(false)} className="rounded-md border border-[#E2E8F0] px-4 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={createMutation.isPending} className="rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]">
                {createMutation.isPending ? 'Creating...' : 'Create Institution'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Institution Details & V3 On-Chain Status Modal */}
      {detailId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-xl rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3">
              <h3 className="text-base font-semibold text-[#1E293B]">Institution Details & On-Chain V3 Status</h3>
              <button type="button" onClick={() => setDetailId(null)}><X className="h-4 w-4 text-[#64748B]" /></button>
            </div>
            {loadingDetail ? (
              <LoadingSkeleton rows={4} />
            ) : detailData ? (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 rounded-md bg-[#F3F6FA] p-3">
                  <div>
                    <span className="text-[#64748B] block">Institution</span>
                    <span className="font-semibold text-[#1E293B]">{detailData.institution.name}</span>
                  </div>
                  <div>
                    <span className="text-[#64748B] block">PostgreSQL Status</span>
                    <StatusBadge status={detailData.institution.approvalStatus} />
                  </div>
                  <div>
                    <span className="text-[#64748B] block">Sepolia V3 On-Chain Status</span>
                    <StatusBadge status={detailData.onChainV3?.status || 'NOT_REGISTERED'} />
                  </div>
                  <div>
                    <span className="text-[#64748B] block">Institution ID</span>
                    <span className="font-mono text-[11px]">{detailData.institution.id}</span>
                  </div>
                </div>

                {detailData.onChainV3?.status !== 'APPROVED' && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 flex items-center justify-between gap-3">
                    <span className="text-[#D97706]">
                      Not yet approved on V3 smart contract. Explicit authorization required for on-chain transaction:
                    </span>
                    <button
                      type="button"
                      disabled={approveV3Mutation.isPending}
                      onClick={() => approveV3Mutation.mutate(detailData.institution.id)}
                      className="shrink-0 inline-flex items-center gap-1 rounded bg-[#2878C8] px-3 py-1.5 font-medium text-white"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {approveV3Mutation.isPending ? 'Submitting...' : 'Approve on V3'}
                    </button>
                  </div>
                )}

                <div>
                  <p className="font-semibold text-[#1E293B] mb-1.5">Recent Institution Activity</p>
                  <div className="max-h-40 overflow-y-auto divide-y divide-[#E2E8F0] border border-[#E2E8F0] rounded-md">
                    {(detailData.recentLogs ?? []).map((log: any) => (
                      <div key={log.id} className="px-3 py-2 flex justify-between">
                        <span className="font-mono">{log.action}</span>
                        <span className="text-[#64748B]">{new Date(log.createdAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="text-base font-semibold text-[#1E293B]">Reject Institution</h3>
            <p className="mt-1 text-xs text-[#64748B]">
              Provide a clear reason for rejecting this registration.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={e => setRejectReason(e.target.value)}
              placeholder="e.g., Registration certificate could not be verified"
              className="mt-4 w-full rounded-md border border-[#E2E8F0] p-3 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setRejectId(null)} className="rounded-md border px-4 py-2 text-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={rejectReason.trim().length < 5 || rejectMutation.isPending}
                onClick={() => rejectMutation.mutate({ id: rejectId, reason: rejectReason.trim() })}
                className="rounded-md bg-[#DC2626] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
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
