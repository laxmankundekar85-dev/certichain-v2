import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import { Download, QrCode, Copy, ExternalLink, Wallet, History } from 'lucide-react';
import { toast } from 'sonner';
import { certificatesService } from '@/services/certificates.service';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import type { Certificate } from '@certichain/shared-types';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function StudentWalletPage() {
  const [qrCert, setQrCert] = useState<Certificate | null>(null);
  const [detailCertId, setDetailCertId] = useState<string | null>(null);

  const { data: certs, isLoading } = useQuery({
    queryKey: ['certificates', 'student'],
    queryFn: () => certificatesService.getAll(),
  });

  const { data: lifecycle } = useQuery({
    queryKey: ['v3', 'lifecycle', detailCertId],
    queryFn: () => v3CredentialsService.getLifecycle(detailCertId!),
    enabled: Boolean(detailCertId),
  });

  const { data: history } = useQuery({
    queryKey: ['v3', 'history', detailCertId],
    queryFn: () => v3CredentialsService.getHistory(detailCertId!),
    enabled: Boolean(detailCertId),
  });

  const getVerifyUrl = (certId: string) => `${window.location.origin}/verify/${certId}`;

  const copyLink = async (certId: string) => {
    await navigator.clipboard.writeText(getVerifyUrl(certId));
    toast.success('Verification link copied!');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Digital Certificate Wallet</h1>
        <p className="text-sm text-muted-foreground">
          Download official PDFs, inspect credential lifecycle history, display QR codes, and share proof links.
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !certs || certs.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-10 w-10" />}
          title="Your wallet is empty"
          description="Certificates issued by your institution will appear here once confirmed."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {certs.map(cert => (
            <div key={cert.id} className="rounded-xl border bg-white p-6 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-certichain-600">
                      {cert.certificateType.replace(/_/g, ' ')}
                    </p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">{cert.courseName}</h3>
                    <p className="text-sm text-slate-600">{cert.institution?.name}</p>
                  </div>
                  <StatusBadge status={cert.status} />
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600 border-t pt-4">
                  <p>
                    <span className="font-medium">Certificate ID:</span>{' '}
                    <span className="font-mono font-semibold text-slate-900">{cert.certificateId}</span>
                  </p>
                  <p>
                    <span className="font-medium">Issue Date:</span>{' '}
                    {new Date(cert.issueDate).toISOString().split('T')[0]}
                  </p>
                  {cert.blockchainTransaction?.txHash && (
                    <p className="truncate">
                      <span className="font-medium">Tx Hash:</span>{' '}
                      <span className="font-mono">{cert.blockchainTransaction.txHash}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">
                <button
                  type="button"
                  onClick={() => certificatesService.downloadPdf(cert.id, cert.certificateId)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-certichain-600 px-3 py-2 text-xs font-medium text-white hover:bg-certichain-500"
                >
                  <Download className="h-3.5 w-3.5" /> PDF
                </button>
                <button
                  type="button"
                  onClick={() => setQrCert(cert)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-slate-50"
                >
                  <QrCode className="h-3.5 w-3.5" /> QR
                </button>
                <button
                  type="button"
                  onClick={() => setDetailCertId(cert.id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-slate-50"
                >
                  <History className="h-3.5 w-3.5" /> Lifecycle
                </button>
                <button
                  type="button"
                  onClick={() => copyLink(cert.certificateId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Link
                </button>
                <a
                  href={`/verify/${cert.certificateId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium text-certichain-600 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Verify
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {qrCert && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-xl">
            <h3 className="text-lg font-bold">Verification QR Code</h3>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{qrCert.certificateId}</p>
            <div className="my-6 flex justify-center">
              <QRCodeSVG value={getVerifyUrl(qrCert.certificateId)} size={200} />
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

      {detailCertId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Credential Lifecycle &amp; History</h3>
              {lifecycle && <StatusBadge status={lifecycle.databaseStatus} />}
            </div>

            {lifecycle?.expiresAt && (
              <p className="text-xs text-slate-600">
                <strong>Expires At:</strong> {new Date(lifecycle.expiresAt).toISOString().split('T')[0]}
              </p>
            )}
            {lifecycle?.supersededBy && lifecycle.supersededBy.length > 0 && (
              <div className="rounded-lg border border-purple-200 bg-purple-50 p-3 text-xs">
                <strong>Replaced by newer credential:</strong>{' '}
                <span className="font-mono">{lifecycle.supersededBy[0]?.certificateId}</span>
              </div>
            )}
            {lifecycle?.supersedes && lifecycle.supersedes.length > 0 && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs">
                <strong>Supersedes previous credential:</strong>{' '}
                <span className="font-mono">{lifecycle.supersedes[0]?.certificateId}</span>
              </div>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {!history || history.length === 0 ? (
                <p className="text-xs text-muted-foreground">No V3 lifecycle events recorded.</p>
              ) : (
                history.map(h => (
                  <div key={h.id} className="rounded-lg border p-2.5 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span>{h.previousStatus} → {h.newStatus}</span>
                      <span className="text-slate-500">{new Date(h.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-0.5 text-slate-600">{h.reason}</p>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setDetailCertId(null)}
              className="w-full rounded-lg bg-slate-900 py-2 text-sm text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
