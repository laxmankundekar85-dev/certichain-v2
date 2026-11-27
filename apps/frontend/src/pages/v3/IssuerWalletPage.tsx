import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, KeyRound, Shield, Wallet } from 'lucide-react';
import { toast } from 'sonner';
import { issuersV3Service } from '@/services/v3-phase3.service';

export default function IssuerWalletPage() {
  const qc = useQueryClient();
  const { data: profile, isLoading } = useQuery({
    queryKey: ['v3-issuer-me'],
    queryFn: issuersV3Service.me,
  });

  const [walletInput, setWalletInput] = useState('');
  const [challenge, setChallenge] = useState<string | null>(null);
  const [signature, setSignature] = useState('');
  const [busy, setBusy] = useState(false);

  const handleRequestChallenge = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      const res = await issuersV3Service.requestWalletChallenge(profile.id, walletInput.trim());
      setChallenge(res.challenge);
      toast.success('Challenge generated. Sign it with your wallet to prove ownership.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to request challenge');
    } finally {
      setBusy(false);
    }
  };

  const handleSignWithMetaMask = async () => {
    const eth = (window as any).ethereum;
    if (!eth || !challenge) {
      toast.error('MetaMask / browser wallet not detected. Paste a signature manually.');
      return;
    }
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const signerAddr = accounts[0];
      setWalletInput(signerAddr);
      const sig = (await eth.request({
        method: 'personal_sign',
        params: [challenge, signerAddr],
      })) as string;
      setSignature(sig);
      toast.success('Message signed! Click Verify Ownership to complete.');
    } catch (err: any) {
      toast.error(err?.message ?? 'Wallet signing cancelled');
    }
  };

  const handleVerify = async () => {
    if (!profile) return;
    setBusy(true);
    try {
      await issuersV3Service.verifyWallet(profile.id, walletInput.trim(), signature.trim());
      toast.success('Wallet ownership verified!');
      setChallenge(null);
      setSignature('');
      await qc.invalidateQueries({ queryKey: ['v3-issuer-me'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeWallet = async () => {
    if (!profile) return;
    const reason = window.prompt('Reason for revoking this wallet (e.g., key compromised):');
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    try {
      await issuersV3Service.revokeWallet(profile.id, reason.trim());
      toast.success('Wallet authorization revoked');
      await qc.invalidateQueries({ queryKey: ['v3-issuer-me'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to revoke wallet');
    } finally {
      setBusy(false);
    }
  };

  if (isLoading || !profile) {
    return <div className="p-6 text-sm text-slate-500">Loading issuer profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Issuer Dashboard & Wallet</h1>
        <p className="text-sm text-slate-500">
          {profile.officialName} · {profile.institution?.name} ({profile.status})
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Shield className="h-4 w-4 text-indigo-600" /> Assigned Permissions
            </h2>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
              {profile.permissions?.length ?? 0} types
            </span>
          </div>
          <div className="space-y-2">
            {(profile.permissions ?? []).map(p => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm"
              >
                <span className="font-medium text-slate-800">{p.credentialType?.name ?? p.credentialTypeId}</span>
                <span className="text-xs text-emerald-700">
                  {p.canIssue ? 'Can Issue' : 'Read Only'}
                </span>
              </div>
            ))}
            {(profile.permissions ?? []).length === 0 && (
              <p className="text-sm text-slate-500">No credential types assigned yet.</p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900">
              <Wallet className="h-4 w-4 text-indigo-600" /> Wallet Ownership
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {profile.walletStatus}
            </span>
          </div>

          {profile.walletAddress && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
              <div className="font-medium text-slate-700">Linked Address</div>
              <div className="mt-1 font-mono text-slate-900 break-all">{profile.walletAddress}</div>
              {profile.walletStatus === 'VERIFIED' && (
                <div className="mt-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Signature Verified
                  </span>
                  <button
                    onClick={handleRevokeWallet}
                    className="text-xs font-medium text-rose-600 hover:underline"
                  >
                    Revoke Compromised Wallet
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <input
              type="text"
              value={walletInput}
              onChange={e => setWalletInput(e.target.value)}
              placeholder="0x... Ethereum wallet address"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <button
              onClick={handleRequestChallenge}
              disabled={busy || !walletInput.trim()}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Request Verification Challenge
            </button>

            {challenge && (
              <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
                <div className="font-semibold text-amber-900 flex items-center gap-1">
                  <KeyRound className="h-3.5 w-3.5" /> Sign This Challenge
                </div>
                <pre className="whitespace-pre-wrap font-mono text-[11px] text-amber-800">
                  {challenge}
                </pre>
                <div className="flex gap-2">
                  <button
                    onClick={handleSignWithMetaMask}
                    className="rounded bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    Sign with Browser Wallet
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={signature}
                  onChange={e => setSignature(e.target.value)}
                  placeholder="Paste 0x... signature"
                  className="w-full rounded border border-amber-300 bg-white p-2 font-mono text-[11px]"
                />
                <button
                  onClick={handleVerify}
                  disabled={busy || !signature.trim()}
                  className="rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  Verify Ownership
                </button>
              </div>
            )}

            <p className="flex items-start gap-1.5 text-[11px] text-slate-500">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500 mt-0.5" />
              CertiChain never requests or stores private keys. Wallet authorization is verified via cryptographic signature and checked against platform permissions.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-3 font-semibold text-slate-900">Wallet History</h2>
        <div className="space-y-2 text-xs">
          {(profile.walletHistory ?? []).map((h: any) => (
            <div key={h.id} className="flex items-center justify-between border-b border-slate-100 py-2">
              <span className="font-mono text-slate-800">{h.walletAddress}</span>
              <span className="font-medium text-slate-700">{h.action} ({h.status})</span>
              <span className="text-slate-400">{new Date(h.createdAt).toLocaleString()}</span>
            </div>
          ))}
          {(profile.walletHistory ?? []).length === 0 && (
            <p className="text-slate-500">No wallet activity recorded.</p>
          )}
        </div>
      </div>
    </div>
  );
}

