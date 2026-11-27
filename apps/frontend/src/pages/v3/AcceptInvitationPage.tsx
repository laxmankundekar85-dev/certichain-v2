import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { issuersV3Service } from '@/services/v3-phase3.service';

export default function AcceptInvitationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState<{ institutionName: string; email: string } | null>(null);

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) {
      toast.error('Invitation token is required');
      return;
    }
    setLoading(true);
    try {
      const res = await issuersV3Service.acceptInvitation({
        token: token.trim(),
        name: name.trim() || undefined,
        password: password || undefined,
      });
      setDone({ institutionName: res.institutionName, email: res.email });
      toast.success('Issuer invitation accepted!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to accept invitation');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Accept Issuer Invitation</h1>
            <p className="text-sm text-slate-500">Activate your authorized issuer account</p>
          </div>
        </div>

        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h2 className="text-lg font-semibold text-slate-900">Account Activated</h2>
            <p className="text-sm text-slate-600">
              You are now an Authorized Issuer for <strong>{done.institutionName}</strong> ({done.email}).
            </p>
            <button
              onClick={() => navigate('/login')}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Sign In to Issuer Dashboard
            </button>
          </div>
        ) : (
          <form onSubmit={handleAccept} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Invitation Token</label>
              <div className="relative">
                <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={token}
                  onChange={e => setToken(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
                  placeholder="Paste invitation token"
                  required
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Full Name (Optional)</label>
              <input
                type="text"
                value={name}
                onChange={e => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Dr. Priya Nair"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Set Password (min 8 chars)
              </label>
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={8}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="••••••••"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {loading ? 'Activating...' : 'Accept & Activate Account'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

