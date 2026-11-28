import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Award, GraduationCap, ShieldCheck } from 'lucide-react';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function PublicPortfolioPage() {
  const { token } = useParams<{ token: string }>();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['public-portfolio', token],
    queryFn: () => v3EnterpriseService.viewPublicPortfolio(token!),
    enabled: Boolean(token),
    retry: false,
  });

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <div className="rounded-lg border border-red-200 bg-red-50 p-6">
          <h1 className="text-lg font-semibold text-[#DC2626]">Portfolio Unavailable</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            This portfolio share link is invalid, expired, or has been revoked by the student.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F6FA] py-10 px-4">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-6">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#17365D] text-white">
                <GraduationCap className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-[#1E293B]">{data.title}</h1>
                {data.profile && (
                  <p className="text-sm text-[#64748B]">
                    {data.profile.name} • {data.profile.institutionName}
                  </p>
                )}
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-[#159B91]">
              <ShieldCheck className="h-4 w-4" />
              Consent-Verified Portfolio
            </span>
          </div>

          {data.skills?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[#E2E8F0] pt-4">
              {data.skills.map((skill: string) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-[#F3F6FA] px-2.5 py-1 text-xs font-medium text-[#1E293B]"
                >
                  <Award className="h-3 w-3 text-[#159B91]" />
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
          {data.certificates.map((c: any) => (
            <div key={c.certificateId} className="flex items-center justify-between px-6 py-4 text-sm">
              <div>
                <p className="font-semibold text-[#1E293B]">{c.courseName}</p>
                <p className="text-xs text-[#64748B]">
                  {c.institution?.name} • {c.certificateId} • Issued{' '}
                  {new Date(c.issueDate).toLocaleDateString()}
                </p>
              </div>
              <StatusBadge status={c.status} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
