import { CheckCircle2, XCircle, Ban, AlertTriangle, ExternalLink } from 'lucide-react';
import type { VerificationResponse } from '@certichain/shared-types';
import { StatusBadge } from '../common/StatusBadge';

export function VerificationResultCard({ data }: { data: VerificationResponse }) {
  const config = {
    VERIFIED: {
      border: 'border-emerald-300 bg-emerald-50/70',
      icon: <CheckCircle2 className="h-12 w-12 text-emerald-600" />,
      title: 'Certificate Verified',
      subtitle:
        'This academic certificate is authentic, active, and its SHA-256 hash matches the Ethereum blockchain record.',
    },
    INVALID: {
      border: 'border-rose-300 bg-rose-50/70',
      icon: <XCircle className="h-12 w-12 text-rose-600" />,
      title: 'Invalid or Tampered Certificate',
      subtitle:
        'No matching active record was found, or the uploaded PDF hash does not match the blockchain.',
    },
    REVOKED: {
      border: 'border-rose-300 bg-rose-50/70',
      icon: <Ban className="h-12 w-12 text-rose-600" />,
      title: 'Certificate Revoked',
      subtitle: 'This certificate was previously issued but has been officially revoked by the institution.',
    },
    SUSPENDED: {
      border: 'border-orange-300 bg-orange-50/70',
      icon: <AlertTriangle className="h-12 w-12 text-orange-600" />,
      title: 'Credential Suspended',
      subtitle: 'This credential is temporarily suspended by the issuing institution pending review.',
    },
    EXPIRED: {
      border: 'border-amber-300 bg-amber-50/70',
      icon: <AlertTriangle className="h-12 w-12 text-amber-600" />,
      title: 'Credential Expired',
      subtitle: 'This credential was valid previously but has passed its expiration date.',
    },
    SUPERSEDED: {
      border: 'border-purple-300 bg-purple-50/70',
      icon: <AlertTriangle className="h-12 w-12 text-purple-600" />,
      title: 'Credential Superseded',
      subtitle: 'This credential has been replaced by a newer issued credential.',
    },
    UNAVAILABLE: {
      border: 'border-slate-300 bg-slate-50',
      icon: <AlertTriangle className="h-12 w-12 text-slate-600" />,
      title: 'Verification Infrastructure Unavailable',
      subtitle: 'The blockchain node could not be reached right now. Please try again shortly.',
    },
  }[data.result];

  return (
    <div className={`rounded-2xl border-2 p-6 md:p-8 ${config.border}`}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        {config.icon}
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-2xl font-bold text-slate-900">{config.title}</h2>
            <StatusBadge status={data.result} />
          </div>
          <p className="mt-1 text-sm text-slate-600">{config.subtitle}</p>
        </div>
      </div>

      {(data.certificateId || data.institutionName) && (
        <div className="mt-6 grid sm:grid-cols-2 gap-4 border-t border-slate-200/80 pt-6 text-sm">
          {data.certificateId && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Certificate ID</p>
              <p className="mt-0.5 font-mono font-semibold text-slate-900">{data.certificateId}</p>
            </div>
          )}
          {data.institutionName && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Issuing Institution</p>
              <p className="mt-0.5 font-semibold text-slate-900">{data.institutionName}</p>
            </div>
          )}
          {data.studentName && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Recipient</p>
              <p className="mt-0.5 font-semibold text-slate-900">{data.studentName}</p>
            </div>
          )}
          {data.courseName && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Course / Qualification</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {data.courseName} {data.certificateType ? `(${data.certificateType.replace(/_/g, ' ')})` : ''}
              </p>
            </div>
          )}
          {data.issueDate && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Issue Date</p>
              <p className="mt-0.5 font-semibold text-slate-900">{data.issueDate}</p>
            </div>
          )}
          {data.blockchainNetwork && (
            <div>
              <p className="text-xs font-medium uppercase text-slate-500">Blockchain Network</p>
              <p className="mt-0.5 font-semibold text-slate-900">{data.blockchainNetwork}</p>
            </div>
          )}
          {data.revocationReason && (
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase text-rose-600">Revocation Reason</p>
              <p className="mt-0.5 font-medium text-rose-900">{data.revocationReason}</p>
            </div>
          )}
          {data.blockchainTxHash && (
            <div className="sm:col-span-2">
              <p className="text-xs font-medium uppercase text-slate-500">Transaction Reference</p>
              <div className="mt-0.5 flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs text-slate-800 break-all">
                  {data.blockchainTxHash}
                </span>
                {data.explorerUrl && (
                  <a
                    href={data.explorerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                  >
                    View Explorer <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

