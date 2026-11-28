import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { issuersV3Service } from '@/services/v3-phase3.service';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';

export type InvitationFlowType = 'institution' | 'issuer';

export function resolveInvitationType(rawType: string | null): InvitationFlowType {
  return rawType === 'institution' ? 'institution' : 'issuer';
}

export function validateInvitationInput(
  token: string,
  password: string,
  flowType: InvitationFlowType,
): string | null {
  if (!token.trim() || token.trim().length < 8) {
    return 'A valid invitation token is required';
  }
  if (flowType === 'institution' && password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (password && password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  return null;
}

export default function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const flowType = resolveInvitationType(params.get('type'));
  const isInstitution = flowType === 'institution';

  const [token, setToken] = useState(params.get('token') ?? '');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState<{ title: string; detail: string } | null>(null);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const validationError = validateInvitationInput(token, password, flowType);
    if (validationError) {
      setErrorMsg(validationError);
      toast.error(validationError);
      return;
    }

    setLoading(true);
    try {
      if (isInstitution) {
        const res = await v3EnterpriseService.acceptInstitutionInvitation(token.trim(), password);
        setDone({
          title: 'Institution Administrator Activated',
          detail:
            res?.message ||
            'Your institution administrator account is active. You may now sign in.',
        });
        toast.success('Institution administrator account activated!');
      } else {
        const res = await issuersV3Service.acceptInvitation({
          token: token.trim(),
          name: name.trim() || undefined,
          password: password || undefined,
        });
        setDone({
          title: 'Issuer Account Activated',
          detail: `You are now an Authorized Issuer for ${res.institutionName} (${res.email}).`,
        });
        toast.success('Issuer invitation accepted!');
      }
    } catch (err: any) {
      const msg = err?.response?.data?.message ?? 'Invalid or expired invitation token';
      setErrorMsg(Array.isArray(msg) ? msg[0] : msg);
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F3F6FA] px-4 py-16">
      <div className="mx-auto max-w-md rounded-lg border border-[#E2E8F0] bg-white p-7 shadow-xs">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#17365D] text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[#1E293B]">
              {isInstitution ? 'Accept Institution Admin Invitation' : 'Accept Issuer Invitation'}
            </h1>
            <p className="text-xs text-[#64748B]">
              {isInstitution
                ? 'Set your password to activate your institution administrator account'
                : 'Activate your authorized issuer account'}
            </p>
          </div>
        </div>

        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-[#15803D]" />
            <h2 className="text-base font-semibold text-[#1E293B]">{done.title}</h2>
            <p className="text-sm text-[#64748B]">{done.detail}</p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="w-full rounded-md bg-[#2878C8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1D5FA3]"
            >
              Sign In to Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4">
            {errorMsg && (
              <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]">
                {errorMsg}
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">Invitation Token</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-[#64748B]" />
                <input
                  type="text"
                  value={token}
                  onChange={e => setToken(e.target.value)}
                  className="w-full rounded-md border border-[#E2E8F0] py-2 pl-9 pr-3 text-sm"
                  placeholder="Paste invitation token"
                  required
                />
              </div>
            </div>
            {!isInstitution && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                  Full Name (Optional)
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                  placeholder="Dr. Priya Nair"
                />
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs font-medium text-[#1E293B]">
                Set Password (min 8 chars)
              </label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={8}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
                placeholder="••••••••"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-[#2878C8] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#1D5FA3] disabled:opacity-50"
            >
              {loading ? 'Activating...' : 'Accept & Activate Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
