import { useState } from 'react';
import { CheckCircle2, ShieldAlert, TreeDeciduous } from 'lucide-react';
import { toast } from 'sonner';
import { blockchainV3Service } from '@/services/v3-blockchain.service';

export default function BatchProofVerifyPage() {
  const [batchId, setBatchId] = useState('');
  const [institutionId, setInstitutionId] = useState('');
  const [credentialId, setCredentialId] = useState('');
  const [credentialHash, setCredentialHash] = useState('');
  const [proofJson, setProofJson] = useState('[]');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const proof = JSON.parse(proofJson) as string[];
      const res = await blockchainV3Service.verifyBatchProof({
        batchId: batchId.trim(),
        institutionId: institutionId.trim(),
        credentialId: credentialId.trim(),
        credentialHash: credentialHash.trim(),
        proof,
      });
      setResult(res);
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Invalid proof input or verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
          <TreeDeciduous className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Merkle Batch Proof Verification</h1>
          <p className="text-sm text-slate-500">
            Verify that a credential belongs to an institution&apos;s anchored Merkle batch root
          </p>
        </div>
      </div>

      <form onSubmit={handleVerify} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
        <input
          type="text"
          value={batchId}
          onChange={e => setBatchId(e.target.value)}
          placeholder="Batch UUID"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          required
        />
        <input
          type="text"
          value={institutionId}
          onChange={e => setInstitutionId(e.target.value)}
          placeholder="Institution UUID"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          required
        />
        <input
          type="text"
          value={credentialId}
          onChange={e => setCredentialId(e.target.value)}
          placeholder="Certificate ID (e.g., CERT-MIT-2026-...)"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          required
        />
        <input
          type="text"
          value={credentialHash}
          onChange={e => setCredentialHash(e.target.value)}
          placeholder="SHA-256 PDF Hash (64 hex chars)"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          required
        />
        <textarea
          rows={3}
          value={proofJson}
          onChange={e => setProofJson(e.target.value)}
          placeholder='Merkle Proof JSON array, e.g. ["0x..."]'
          className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          {busy ? 'Verifying...' : 'Verify Merkle Proof'}
        </button>
      </form>

      {result && (
        <div
          className={`rounded-xl border p-5 ${
            result.valid ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {result.valid ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-700" />
                <span className="text-emerald-900">Merkle Proof Valid</span>
              </>
            ) : (
              <>
                <ShieldAlert className="h-5 w-5 text-rose-700" />
                <span className="text-rose-900">Merkle Proof Invalid or Revoked</span>
              </>
            )}
          </div>
          <div className="mt-2 font-mono text-xs text-slate-700 break-all">
            Leaf: {result.leafHash}
            <br />
            Root: {result.merkleRoot ?? '—'}
          </div>
        </div>
      )}
    </div>
  );
}

