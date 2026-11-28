import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, EyeOff, FileJson, Share2, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { certificatesService } from '@/services/certificates.service';
import { employerV3Service, vcV3Service } from '@/services/v3-phase5.service';

const ALL_CLAIM_OPTIONS = [
  'studentName',
  'studentNumber',
  'courseName',
  'grade',
  'issueDate',
  'expiresAt',
  'institutionName',
  'credentialType',
  'certificateHash',
];

export default function StudentConsentAndVcPage() {
  const qc = useQueryClient();
  const [selectedCertId, setSelectedCertId] = useState('');
  const [disclosedFields, setDisclosedFields] = useState<string[]>([
    'studentName',
    'courseName',
    'institutionName',
  ]);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [createdShare, setCreatedShare] = useState<{
    shareUrl: string;
    sdJwtPresentation: string;
  } | null>(null);

  const { data: certs = [] } = useQuery({
    queryKey: ['certificates', 'student'],
    queryFn: () => certificatesService.getAll(),
  });

  const { data: shares = [] } = useQuery({
    queryKey: ['v3-my-shares'],
    queryFn: vcV3Service.listMyShares,
  });

  const { data: consentRequests = [] } = useQuery({
    queryKey: ['v3-student-consent-requests'],
    queryFn: employerV3Service.listStudentRequests,
  });

  const handleExportW3cVc = async () => {
    if (!selectedCertId) return;
    try {
      const vc = await vcV3Service.issueVc(selectedCertId);
      const blob = new Blob([JSON.stringify(vc, null, 2)], { type: 'application/ld+json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${selectedCertId}.vc.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('W3C Verifiable Credential exported');
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to export W3C VC');
    }
  };

  const handleCreateSdShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCertId) {
      toast.error('Select a credential first');
      return;
    }
    try {
      const res = await vcV3Service.createSdShare({
        certificateId: selectedCertId,
        disclosedFields,
        recipientEmail: recipientEmail.trim() || undefined,
      });
      setCreatedShare({ shareUrl: res.shareUrl, sdJwtPresentation: res.sdJwtPresentation });
      toast.success('Selective disclosure share link created');
      await qc.invalidateQueries({ queryKey: ['v3-my-shares'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to create share link');
    }
  };

  const handleRespondConsent = async (id: string, decision: 'APPROVED' | 'DENIED') => {
    try {
      await employerV3Service.respondConsent(id, decision);
      toast.success(`Consent request ${decision.toLowerCase()}`);
      await qc.invalidateQueries({ queryKey: ['v3-student-consent-requests'] });
      await qc.invalidateQueries({ queryKey: ['v3-my-shares'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to respond');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">W3C Credentials, Selective Disclosure & Consent</h1>
        <p className="text-sm text-slate-500">
          Export W3C Verifiable Credentials, share privacy-preserving SD-JWT proofs, and manage employer consent
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleCreateSdShare}
          className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-4"
        >
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <EyeOff className="h-4 w-4 text-indigo-600" /> Selective Disclosure Builder (SD-JWT)
          </h2>

          <select
            value={selectedCertId}
            onChange={e => setSelectedCertId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          >
            <option value="">Select a credential...</option>
            {certs.map(c => (
              <option key={c.id} value={c.certificateId}>
                {c.courseName} ({c.certificateId})
              </option>
            ))}
          </select>

          <div>
            <div className="mb-1 text-xs font-medium text-slate-700">
              Select Claims to Disclose (unselected fields remain hidden)
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {ALL_CLAIM_OPTIONS.map(f => {
                const checked = disclosedFields.includes(f);
                return (
                  <label key={f} className="inline-flex items-center gap-1 rounded border px-2 py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setDisclosedFields(prev =>
                          checked ? prev.filter(x => x !== f) : [...prev, f],
                        )
                      }
                    />
                    {f}
                  </label>
                );
              })}
            </div>
          </div>

          <input
            type="email"
            value={recipientEmail}
            onChange={e => setRecipientEmail(e.target.value)}
            placeholder="Recipient Employer Email (optional)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Share2 className="h-3.5 w-3.5" /> Create SD-JWT Share Link
            </button>
            <button
              type="button"
              onClick={handleExportW3cVc}
              disabled={!selectedCertId}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <FileJson className="h-3.5 w-3.5" /> <Download className="h-3.5 w-3.5" /> Export W3C VC JSON
            </button>
          </div>

          {createdShare && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-2">
              <div className="font-semibold text-[#15803D]">Share Link & QR Code Ready</div>
              <div className="flex items-center gap-3">
                <div className="rounded border border-[#E2E8F0] bg-white p-1.5 shrink-0">
                  <QRCodeSVG value={createdShare.shareUrl} size={84} />
                </div>
                <div className="flex-1 min-w-0 space-y-2">
                  <code className="block break-all text-emerald-800">{createdShare.shareUrl}</code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(createdShare.shareUrl);
                      toast.success('Copied share link');
                    }}
                    className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1 text-white"
                  >
                    <Copy className="h-3 w-3" /> Copy Link
                  </button>
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Employer Consent Requests */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-3">
          <h2 className="font-semibold text-slate-900">Employer Consent Requests</h2>
          <div className="space-y-3 text-xs">
            {consentRequests.map((req: any) => (
              <div key={req.id} className="rounded-lg border border-slate-200 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    {req.employerOrg || req.employerEmail}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium">{req.status}</span>
                </div>
                <div className="text-slate-600">
                  Credential: <span className="font-mono">{req.certificateId}</span> · Requested:{' '}
                  {(req.requestedFields ?? []).join(', ')}
                </div>
                {req.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleRespondConsent(req.id, 'APPROVED')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                    <button
                      onClick={() => handleRespondConsent(req.id, 'DENIED')}
                      className="inline-flex items-center gap-1 rounded bg-rose-600 px-2.5 py-1 font-semibold text-white"
                    >
                      <X className="h-3 w-3" /> Deny
                    </button>
                  </div>
                )}
              </div>
            ))}
            {consentRequests.length === 0 && (
              <p className="text-slate-500">No employer consent requests yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Active Share Links */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-semibold text-slate-900">My Selective Disclosure Links</h2>
        <div className="space-y-2 text-xs">
          {shares.map((s: any) => (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
              <div>
                <span className="font-mono font-semibold">{s.certificateId}</span> · Fields:{' '}
                {(s.disclosedFields ?? []).join(', ')} · Views: {s.accessCount}
              </div>
              {s.revokedAt ? (
                <span className="text-rose-600 font-medium">Revoked</span>
              ) : (
                <button
                  onClick={async () => {
                    await vcV3Service.revokeShare(s.id);
                    toast.success('Share link revoked');
                    await qc.invalidateQueries({ queryKey: ['v3-my-shares'] });
                  }}
                  className="text-rose-600 hover:underline"
                >
                  Revoke Link
                </button>
              )}
            </div>
          ))}
          {shares.length === 0 && <p className="text-slate-500">No share links created yet.</p>}
        </div>
      </div>
    </div>
  );
}

