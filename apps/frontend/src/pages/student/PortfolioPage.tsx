import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, Copy, ExternalLink, GraduationCap, Share2, ShieldCheck, Trash2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function PortfolioPage() {
  const queryClient = useQueryClient();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [title, setTitle] = useState('Verified Academic Portfolio');
  const [includeProfile, setIncludeProfile] = useState(true);
  const [includeSkills, setIncludeSkills] = useState(true);
  const [expiresInHours, setExpiresInHours] = useState(168);
  const [latestLink, setLatestLink] = useState<string | null>(null);

  const { data: portfolio, isLoading } = useQuery({
    queryKey: ['student-portfolio'],
    queryFn: v3EnterpriseService.getStudentPortfolio,
  });

  const { data: shares } = useQuery({
    queryKey: ['student-portfolio-shares'],
    queryFn: v3EnterpriseService.listPortfolioShares,
  });

  const shareMutation = useMutation({
    mutationFn: v3EnterpriseService.createPortfolioShare,
    onSuccess: res => {
      const url = `${window.location.origin}/portfolio/${res.token}`;
      setLatestLink(url);
      toast.success('Portfolio share link generated');
      queryClient.invalidateQueries({ queryKey: ['student-portfolio-shares'] });
    },
    onError: () => toast.error('Select at least one active verified credential'),
  });

  const revokeMutation = useMutation({
    mutationFn: v3EnterpriseService.revokePortfolioShare,
    onSuccess: () => {
      toast.success('Share link revoked');
      queryClient.invalidateQueries({ queryKey: ['student-portfolio-shares'] });
    },
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  const activeCerts = (portfolio?.certificates ?? []).filter(
    (c: any) => c.status === 'ACTIVE' || c.status === 'REINSTATED',
  );

  const toggleCert = (certId: string) => {
    setSelectedIds(prev =>
      prev.includes(certId) ? prev.filter(id => id !== certId) : [...prev, certId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1E293B]">Smart Academic Portfolio</h1>
          <p className="text-sm text-[#64748B]">
            Your verified academic history, skills, and consent-controlled portfolio sharing.
          </p>
        </div>
      </div>

      {/* Student & Institution Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-lg border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-[#F3F6FA] text-[#2878C8] border border-[#E2E8F0]">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-[#1E293B]">{portfolio?.student?.name}</h2>
              <p className="text-sm text-[#64748B]">
                {portfolio?.student?.institution?.name} • ID: {portfolio?.student?.studentNumber}
              </p>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-md bg-[#F3F6FA] px-3 py-2">
                  <span className="text-[#64748B] block">Department</span>
                  <span className="font-medium text-[#1E293B]">{portfolio?.student?.department || '—'}</span>
                </div>
                <div className="rounded-md bg-[#F3F6FA] px-3 py-2">
                  <span className="text-[#64748B] block">Program / Course</span>
                  <span className="font-medium text-[#1E293B]">{portfolio?.student?.course || '—'}</span>
                </div>
                <div className="rounded-md bg-[#F3F6FA] px-3 py-2">
                  <span className="text-[#64748B] block">Verified Credentials</span>
                  <span className="font-semibold text-[#15803D]">
                    {portfolio?.summary?.verifiedCredentials ?? 0} / {portfolio?.summary?.totalCredentials ?? 0}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Skills & Achievements */}
          {portfolio?.skills?.length > 0 && (
            <div className="mt-5 border-t border-[#E2E8F0] pt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B] mb-2">
                Verified Competencies & Courses
              </p>
              <div className="flex flex-wrap gap-2">
                {portfolio.skills.map((skill: string) => (
                  <span
                    key={skill}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F3F6FA] px-2.5 py-1 text-xs font-medium text-[#1E293B]"
                  >
                    <Award className="h-3 w-3 text-[#159B91]" />
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Share Portfolio Card */}
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-[#2878C8]" />
            <h3 className="text-sm font-semibold text-[#1E293B]">Share Portfolio Link</h3>
          </div>
          <p className="text-xs text-[#64748B]">
            Select credentials below and choose what profile details to include. Private contact data is never shared.
          </p>

          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Portfolio Title"
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-1.5 text-sm"
          />

          <div className="space-y-1.5 text-xs text-[#1E293B]">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeProfile}
                onChange={e => setIncludeProfile(e.target.checked)}
              />
              Include name, department & institution
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeSkills}
                onChange={e => setIncludeSkills(e.target.checked)}
              />
              Include verified competencies
            </label>
          </div>

          <select
            value={expiresInHours}
            onChange={e => setExpiresInHours(Number(e.target.value))}
            className="w-full rounded-md border border-[#E2E8F0] px-3 py-1.5 text-xs"
          >
            <option value={24}>Expires in 24 hours</option>
            <option value={168}>Expires in 7 days</option>
            <option value={720}>Expires in 30 days</option>
          </select>

          <button
            type="button"
            disabled={shareMutation.isPending || activeCerts.length === 0}
            onClick={() =>
              shareMutation.mutate({
                title,
                includeProfile,
                includeSkills,
                certificateIds:
                  selectedIds.length > 0
                    ? selectedIds
                    : activeCerts.map((c: any) => c.certificateId),
                expiresInHours,
              })
            }
            className="w-full rounded-md bg-[#2878C8] px-3 py-2 text-xs font-medium text-white hover:bg-[#1D5FA3] disabled:opacity-50"
          >
            {shareMutation.isPending ? 'Generating...' : 'Generate Secure Link & QR'}
          </button>

          {latestLink && (
            <div className="mt-3 rounded-md border border-[#E2E8F0] bg-[#F3F6FA] p-3 text-center space-y-2">
              <div className="flex justify-center bg-white p-2 rounded border border-[#E2E8F0] inline-block mx-auto">
                <QRCodeSVG value={latestLink} size={110} />
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  readOnly
                  value={latestLink}
                  className="flex-1 rounded border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(latestLink);
                    toast.success('Copied link');
                  }}
                  className="rounded border border-[#E2E8F0] bg-white p-1.5 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <a
                  href={latestLink}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded border border-[#E2E8F0] bg-white p-1.5 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Verified Credentials Selection */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white">
        <div className="border-b border-[#E2E8F0] px-5 py-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[#1E293B]">Verified Credentials</h3>
          <span className="text-xs text-[#64748B]">
            Check items to include in custom share link (defaults to all active)
          </span>
        </div>
        <div className="divide-y divide-[#E2E8F0]">
          {(portfolio?.certificates ?? []).map((cert: any) => (
            <div key={cert.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  disabled={cert.status !== 'ACTIVE' && cert.status !== 'REINSTATED'}
                  checked={selectedIds.includes(cert.certificateId)}
                  onChange={() => toggleCert(cert.certificateId)}
                />
                <div>
                  <p className="font-medium text-[#1E293B]">{cert.courseName}</p>
                  <p className="text-xs text-[#64748B] font-mono">
                    {cert.certificateId} • {cert.certificateType} • Grade: {cert.grade}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <ShieldCheck className="h-4 w-4 text-[#159B91]" />
                <StatusBadge status={cert.status} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Active Portfolio Shares */}
      {shares && shares.length > 0 && (
        <div className="rounded-lg border border-[#E2E8F0] bg-white">
          <div className="border-b border-[#E2E8F0] px-5 py-3">
            <h3 className="text-sm font-semibold text-[#1E293B]">Portfolio Share Links</h3>
          </div>
          <div className="divide-y divide-[#E2E8F0]">
            {shares.map((s: any) => (
              <div key={s.id} className="flex items-center justify-between px-5 py-3 text-xs">
                <div>
                  <p className="font-medium text-[#1E293B]">{s.title}</p>
                  <p className="text-[#64748B]">
                    Views: {s.viewCount} • Expires: {new Date(s.expiresAt).toLocaleDateString()}
                  </p>
                </div>
                {s.revokedAt ? (
                  <StatusBadge status="REVOKED" />
                ) : (
                  <button
                    type="button"
                    onClick={() => revokeMutation.mutate(s.id)}
                    className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-[#DC2626] hover:bg-red-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
