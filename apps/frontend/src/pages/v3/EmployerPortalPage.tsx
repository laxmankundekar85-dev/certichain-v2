import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Briefcase, CheckCircle2, FileJson, KeyRound, Send, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { employerV3Service, vcV3Service } from '@/services/v3-phase5.service';

export default function EmployerPortalPage() {
  const qc = useQueryClient();
  const [certId, setCertId] = useState('');
  const [employerOrg, setEmployerOrg] = useState('');
  const [reason, setReason] = useState('');
  const [requestedFields, setRequestedFields] = useState<string[]>([
    'studentName',
    'courseName',
    'institutionName',
  ]);

  const [sdInput, setSdInput] = useState('');
  const [vcInput, setVcInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<any>(null);

  const { data: requests = [] } = useQuery({
    queryKey: ['v3-employer-requests'],
    queryFn: employerV3Service.listEmployerRequests,
  });

  const { data: history = [] } = useQuery({
    queryKey: ['v3-employer-history'],
    queryFn: employerV3Service.getHistory,
  });

  const handleRequestConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await employerV3Service.requestConsent({
        certificateId: certId.trim(),
        requestedFields,
        employerOrg: employerOrg.trim() || undefined,
        reason: reason.trim() || undefined,
      });
      toast.success('Consent request sent to candidate!');
      setCertId('');
      await qc.invalidateQueries({ queryKey: ['v3-employer-requests'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to request consent');
    }
  };

  const handleVerifySdJwt = async () => {
    try {
      const res = await vcV3Service.verifySdJwt(sdInput.trim());
      setVerifyResult({ mode: 'SD_JWT', ...res });
      if (res.certificateId) {
        await employerV3Service.logHistory({
          certificateId: res.certificateId,
          verificationMode: 'SD_JWT',
          result: res.valid ? 'VERIFIED' : 'INVALID',
        });
        await qc.invalidateQueries({ queryKey: ['v3-employer-history'] });
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'SD-JWT verification failed');
    }
  };

  const handleVerifyVc = async () => {
    try {
      const parsed = JSON.parse(vcInput);
      const res = await vcV3Service.verifyVc(parsed);
      setVerifyResult({ mode: 'W3C_VC', ...res });
      const cid = res.credentialSubject?.certificateId ?? 'UNKNOWN';
      await employerV3Service.logHistory({
        certificateId: cid,
        verificationMode: 'W3C_VC',
        result: res.valid ? 'VERIFIED' : 'INVALID',
      });
      await qc.invalidateQueries({ queryKey: ['v3-employer-history'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Invalid W3C VC JSON');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
          <Briefcase className="h-6 w-6 text-indigo-600" /> Employer Verification Portal
        </h1>
        <p className="text-sm text-slate-500">
          Request candidate consent, verify W3C Verifiable Credentials & SD-JWT presentations, and audit verification history
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Request Consent */}
        <form
          onSubmit={handleRequestConsent}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <Send className="h-4 w-4 text-indigo-600" /> Request Candidate Consent
          </h2>
          <input
            type="text"
            value={certId}
            onChange={e => setCertId(e.target.value)}
            placeholder="Certificate ID (e.g., CERT-MIT-2026-...)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <input
            type="text"
            value={employerOrg}
            onChange={e => setEmployerOrg(e.target.value)}
            placeholder="Organization Name"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder="Verification purpose (e.g., Software Engineer Offer)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2 text-xs">
            {['studentName', 'studentNumber', 'courseName', 'grade', 'institutionName', 'issueDate'].map(
              f => {
                const checked = requestedFields.includes(f);
                return (
                  <label key={f} className="inline-flex items-center gap-1 rounded border px-2 py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setRequestedFields(prev =>
                          checked ? prev.filter(x => x !== f) : [...prev, f],
                        )
                      }
                    />
                    {f}
                  </label>
                );
              },
            )}
          </div>
          <button
            type="submit"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Send Consent Request
          </button>
        </form>

        {/* SD-JWT & W3C VC Verifier */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <KeyRound className="h-4 w-4 text-indigo-600" /> Verify SD-JWT or W3C VC
          </h2>
          <textarea
            rows={2}
            value={sdInput}
            onChange={e => setSdInput(e.target.value)}
            placeholder="Paste SD-JWT presentation (<jwt>~<disclosure1>~...)"
            className="w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
          />
          <button
            onClick={handleVerifySdJwt}
            disabled={!sdInput.trim()}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            Verify SD-JWT Presentation
          </button>

          <textarea
            rows={3}
            value={vcInput}
            onChange={e => setVcInput(e.target.value)}
            placeholder="Paste W3C Verifiable Credential JSON-LD..."
            className="w-full rounded-lg border border-slate-300 p-2 font-mono text-xs"
          />
          <button
            onClick={handleVerifyVc}
            disabled={!vcInput.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <FileJson className="h-3.5 w-3.5" /> Verify W3C VC
          </button>

          {verifyResult && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                verifyResult.valid ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50'
              }`}
            >
              <div className="flex items-center gap-1.5 font-semibold">
                {verifyResult.valid ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                ) : (
                  <ShieldAlert className="h-4 w-4 text-rose-700" />
                )}
                <span>
                  {verifyResult.mode}: {verifyResult.valid ? 'VALID' : verifyResult.reason}
                </span>
              </div>
              {verifyResult.disclosedClaims && (
                <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px]">
                  {JSON.stringify(verifyResult.disclosedClaims, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sent Consent Requests & Verification History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold text-slate-900">Consent Requests</h2>
          <div className="space-y-2 text-xs">
            {requests.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                <span className="font-mono font-semibold">{r.certificateId}</span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium">{r.status}</span>
              </div>
            ))}
            {requests.length === 0 && <p className="text-slate-500">No consent requests sent.</p>}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-semibold text-slate-900">Verification History</h2>
          <div className="space-y-2 text-xs">
            {history.map((h: any) => (
              <div key={h.id} className="flex items-center justify-between border-b border-slate-100 py-2">
                <span className="font-mono">{h.certificateId}</span>
                <span>{h.verificationMode}</span>
                <span className="font-semibold">{h.result}</span>
              </div>
            ))}
            {history.length === 0 && <p className="text-slate-500">No verifications recorded.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

