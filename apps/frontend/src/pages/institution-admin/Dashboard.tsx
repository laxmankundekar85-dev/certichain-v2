import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Users, FileCheck2, Ban, CheckCircle2, FilePlus2 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { analyticsService } from '@/services/analytics.service';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export default function InstitutionDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'institution'],
    queryFn: analyticsService.getInstitution,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Institution Dashboard</h1>
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Institution Overview</h1>
          <p className="text-sm text-muted-foreground">
            Manage students, issue blockchain-anchored certificates, and track verifications.
          </p>
        </div>
        <Link
          to="/institution/certificates/issue"
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          <FilePlus2 className="h-4 w-4" /> Issue Certificate
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Registered Students"
          value={data.totalStudents}
          icon={<Users className="h-6 w-6" />}
          accent="indigo"
        />
        <StatCard
          title="Active Certificates"
          value={data.activeCertificates}
          subtitle={`${data.pendingCertificates} pending confirmation`}
          icon={<FileCheck2 className="h-6 w-6" />}
          accent="emerald"
        />
        <StatCard
          title="Revoked Certificates"
          value={data.revokedCertificates}
          icon={<Ban className="h-6 w-6" />}
          accent="rose"
        />
        <StatCard
          title="Verification Checks"
          value={data.totalVerifications}
          icon={<CheckCircle2 className="h-6 w-6" />}
          accent="amber"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-4">Issuance Activity</h2>
          {data.issuanceTrend.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              No certificates issued yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.issuanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-4">Recent Certificates</h2>
          <div className="space-y-3">
            {data.recentCertificates.length === 0 ? (
              <p className="text-sm text-muted-foreground">No certificates issued yet.</p>
            ) : (
              data.recentCertificates.map(cert => (
                <div key={cert.id} className="rounded-lg border p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold">{cert.certificateId}</span>
                    <StatusBadge status={cert.status} />
                  </div>
                  <p className="mt-1 text-slate-700 font-medium">{cert.courseName}</p>
                  <p className="text-slate-500">{cert.student?.user?.name}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
