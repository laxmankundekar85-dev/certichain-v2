import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, EyeOff, ShieldAlert } from 'lucide-react';
import { vcV3Service } from '@/services/v3-phase5.service';

export default function ShareVerifyPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, error } = useQuery({
    queryKey: ['v3-share-resolve', token],
    queryFn: () => vcV3Service.resolveShare(token!),
    enabled: Boolean(token),
    retry: false,
  });

  if (isLoading) {
    return <div className="mx-auto max-w-xl p-12 text-center text-sm text-slate-500">Verifying selective disclosure proof...</div>;
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl p-12 text-center space-y-2">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h1 className="text-xl font-bold text-slate-900">Share Link Invalid or Expired</h1>
        <p className="text-sm text-slate-500">
          {(error as any)?.response?.data?.message ?? 'This selective disclosure link is no longer active.'}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm space-y-6">
        <div className="flex items-center gap-3">
          {data.valid ? (
            <CheckCircle2 className="h-8 w-8 text-emerald-600" />
          ) : (
            <ShieldAlert className="h-8 w-8 text-rose-600" />
          )}
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              {data.valid ? 'Verified Selective Disclosure' : 'Verification Failed'}
            </h1>
            <p className="text-xs text-slate-500">
              Issuer: {data.issuer} · Registry Status: {data.registryStatus ?? 'UNKNOWN'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase text-slate-500">Disclosed Claims</div>
          {Object.entries(data.disclosedClaims ?? {}).map(([k, v]) => (
            <div key={k} className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <span className="font-medium text-slate-600">{k}</span>
              <span className="font-semibold text-slate-900">{String(v)}</span>
            </div>
          ))}
        </div>

        {typeof data.hiddenClaimsCount === 'number' && data.hiddenClaimsCount > 0 && (
          <div className="flex items-center gap-2 rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
            <EyeOff className="h-4 w-4" />
            <span>
              {data.hiddenClaimsCount} additional credential fields were withheld by the holder for privacy.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

