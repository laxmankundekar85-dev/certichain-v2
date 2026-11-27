import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import {
  Download,
  QrCode,
  Ban,
  FileCheck2,
  RefreshCw,
  PauseCircle,
  PlayCircle,
  History,
  Repeat,
} from 'lucide-react';
import { toast } from 'sonner';
import type { Certificate, CertificateStatus } from '@certichain/shared-types';
import { certificatesService } from '@/services/certificates.service';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function CertificatesPage({ defaultStatus }: { defaultStatus?: CertificateStatus }) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<CertificateStatus | ''>(defaultStatus ?? '');
  const [qrCert, setQrCert] = useState<Certificate | null>(null);
  const [actionModal, setActionModal] = useState<{
    cert: Certificate;
    mode: 'revoke' | 'suspend' | 'reinstate' | 'supersede';
  } | null>(null);
  const [actionReason, setActionReason] = useState('');
  const [replacementCourse, setReplacementCourse] = useState('');
  const [historyCertId, setHistoryCertId] = useState<string | null>(null);

  const { data: certs, isLoading, refetch } = useQuery({
    queryKey: ['certificates', statusFilter],
    queryFn: () => certificatesService.getAll(statusFilter || undefined),
    refetchInterval: query =>
      query.state.data?.some(c => c.status === 'PENDING') ? 3000 : false,
  });

  const { data: history } = useQuery({
    queryKey: ['v3', 'history', historyCertId],
    queryFn: () => v3CredentialsService.getHistory(historyCertId!),
    enabled: Boolean(historyCertId),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['certificates'] });
    queryClient.invalidateQueries({ queryKey: ['analytics', 'institution'] });
  };

  const lifecycleMutation = useMutation({
    mutationFn: async () => {
      if (!actionModal) return;
      const { cert, mode } = actionModal;
      const reason = actionReason.trim();
      if (mode === 'revoke') return certificatesService.revoke(cert.id, reason);
      if (mode === 'suspend') return v3CredentialsService.suspend(cert.id, reason);
      if (mode === 'reinstate') return v3CredentialsService.reinstate(cert.id, reason);
      return v3CredentialsService.supersede(cert.id, {
        studentId: cert.studentId,
        credentialTypeCode: cert.certificateType,
        courseName: replacementCourse.trim() || cert.courseName,
        grade: cert.grade,
        issueDate: new Date().toISOString().split('T')[0],
        reason,
      });
    },
    onSuccess: () => {
      toast.success(`Credential ${actionModal?.mode} completed`);
      setActionModal(null);
      setActionReason('');
      setReplacementCourse('');
      invalidate();
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message || 'Action failed';
      toast.error(msg);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {defaultStatus === 'REVOKED' ? 'Revoked Certificates' : 'Credential Management'}
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage issued credentials, blockchain status, suspension, reinstatement, superseding, and revocation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3 py-2 text-sm hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          {!defaultStatus && (
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as CertificateStatus | '')}
              className="rounded-lg border bg-white px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="REINSTATED">Reinstated</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="EXPIRED">Expired</option>
              <option value="SUPERSEDED">Superseded</option>
              <option value="REVOKED">Revoked</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
          )}
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : !certs || certs.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-10 w-10" />}
          title="No credentials found"
          description="Issue a credential to see it listed here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Credential ID</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Tx Hash</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {certs.map(cert => {
                const isActiveOrReinstated =
                  cert.status === 'ACTIVE' || cert.status === 'REINSTATED';
                return (
                  <tr key={cert.id} className="border-b last:border-0 hover:bg-slate-50/60">
                    <td className="px-4 py-3 font-mono text-xs font-semibold">{cert.certificateId}</td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-medium text-slate-900">{cert.student?.user?.name}</p>
                      <p className="text-slate-500">{cert.student?.studentNumber}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">{cert.courseName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={cert.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">
                      {cert.blockchainTransaction?.txHash
                        ? `${cert.blockchainTransaction.txHash.slice(0, 10)}...`
                        : cert.blockchainTransaction?.txStatus ?? '—'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => certificatesService.downloadPdf(cert.id, cert.certificateId)}
                          className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          <Download className="h-3.5 w-3.5" /> PDF
                        </button>
                        <button
                          type="button"
                          onClick={() => setQrCert(cert)}
                          className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          <QrCode className="h-3.5 w-3.5" /> QR
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryCertId(cert.id)}
                          className="rounded-md border px-2 py-1 text-xs hover:bg-slate-50 inline-flex items-center gap-1"
                        >
                          <History className="h-3.5 w-3.5" /> History
                        </button>

                        {isActiveOrReinstated && (
                          <>
                            <button
                              type="button"
                              onClick={() => setActionModal({ cert, mode: 'suspend' })}
                              className="rounded-md border border-orange-200 bg-orange-50 px-2 py-1 text-xs text-orange-700 hover:bg-orange-100 inline-flex items-center gap-1"
                            >
                              <PauseCircle className="h-3.5 w-3.5" /> Suspend
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setReplacementCourse(cert.courseName);
                                setActionModal({ cert, mode: 'supersede' });
                              }}
                              className="rounded-md border border-purple-200 bg-purple-50 px-2 py-1 text-xs text-purple-700 hover:bg-purple-100 inline-flex items-center gap-1"
                            >
                              <Repeat className="h-3.5 w-3.5" /> Supersede
                            </button>
                            <button
                              type="button"
                              onClick={() => setActionModal({ cert, mode: 'revoke' })}
                              className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1 text-xs text-rose-700 hover:bg-rose-100 inline-flex items-center gap-1"
                            >
                              <Ban className="h-3.5 w-3.5" /> Revoke
                            </button>
                          </>
                        )}

                        {cert.status === 'SUSPENDED' && (
                          <button
                            type="button"
                            onClick={() => setActionModal({ cert, mode: 'reinstate' })}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-100 inline-flex items-center gap-1"
                          >
                            <PlayCircle className="h-3.5 w-3.5" /> Reinstate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {qrCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <h3 className="text-lg font-bold">Verification QR Code</h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{qrCert.certificateId}</p>
            <div className="my-6 flex justify-center">
              <QRCodeSVG value={`${window.location.origin}/verify/${qrCert.certificateId}`} size={200} />
            </div>
            <button
              type="button"
              onClick={() => setQrCert(null)}
              className="w-full rounded-lg bg-slate-900 py-2 text-sm font-medium text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl space-y-3">
            <h3 className="text-lg font-bold capitalize">{actionModal.mode} Credential</h3>
            <p className="text-xs font-mono text-slate-600">{actionModal.cert.certificateId}</p>
            {actionModal.mode === 'supersede' && (
              <div>
                <label className="text-xs font-medium">Replacement Course / Title</label>
                <input
                  value={replacementCourse}
                  onChange={e => setReplacementCourse(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            )}
            <textarea
              rows={3}
              value={actionReason}
              onChange={e => setActionReason(e.target.value)}
              placeholder="Enter reason (min 5 characters)"
              className="w-full rounded-lg border p-3 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionReason.trim().length < 5 || lifecycleMutation.isPending}
                onClick={() => lifecycleMutation.mutate()}
                className="rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 capitalize"
              >
                Confirm {actionModal.mode}
              </button>
            </div>
          </div>
        </div>
      )}

      {historyCertId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Credential Lifecycle History</h3>
            <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
              {!history || history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No lifecycle transitions recorded yet.</p>
              ) : (
                history.map(item => (
                  <div key={item.id} className="rounded-lg border p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">
                        {item.previousStatus} → {item.newStatus}
                      </span>
                      <span className="text-slate-500">
                        {new Date(item.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-600">{item.reason}</p>
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={() => setHistoryCertId(null)}
              className="mt-4 w-full rounded-lg bg-slate-900 py-2 text-sm text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
