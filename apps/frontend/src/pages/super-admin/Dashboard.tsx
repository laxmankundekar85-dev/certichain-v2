import { useQuery } from '@tanstack/react-query';
import { Building2, Users, FileCheck2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { analyticsService } from '@/services/analytics.service';
import { StatCard } from '@/components/common/StatCard';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export default function SuperAdminDashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'super-admin'],
    queryFn: analyticsService.getSuperAdmin,
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Super Admin Dashboard</h1>
        <LoadingSkeleton rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Platform Overview</h1>
        <p className="text-sm text-muted-foreground">
          Monitor registered institutions, certificate issuance, and verification activity.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Total Institutions"
          value={data.totalInstitutions}
          subtitle={`${data.approvedInstitutions} approved · ${data.pendingInstitutions} pending`}
          icon={<Building2 className="h-6 w-6" />}
          accent="indigo"
        />
        <StatCard
          title="Total Students"
          value={data.totalStudents}
          icon={<Users className="h-6 w-6" />}
          accent="slate"
        />
        <StatCard
          title="Active Certificates"
          value={data.activeCertificates}
          subtitle={`${data.revokedCertificates} revoked`}
          icon={<FileCheck2 className="h-6 w-6" />}
          accent="emerald"
        />
        <StatCard
          title="Total Verifications"
          value={data.totalVerifications}
          subtitle={`${data.suspendedInstitutions} suspended colleges`}
          icon={<CheckCircle2 className="h-6 w-6" />}
          accent="amber"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-xl border bg-card p-6 shadow-sm">
          <h2 className="font-semibold text-slate-900 mb-4">Certificate Issuance Trend</h2>
          {data.issuanceTrend.length === 0 ? (
            <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
              No certificates issued yet.
            </div>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.issuanceTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="count"
                    stroke="#4f46e5"
                    fill="#e0e7ff"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-xl border bg-card p-6 shadow-sm">
          <div className="flex items-center gap-2 mb-4">
            <ShieldAlert className="h-5 w-5 text-certichain-600" />
            <h2 className="font-semibold text-slate-900">Recent Platform Activity</h2>
          </div>
          <div className="space-y-3">
            {data.recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent activity.</p>
            ) : (
              data.recentActivity.slice(0, 6).map(log => (
                <div key={log.id} className="rounded-lg border bg-slate-50 p-3 text-xs">
                  <p className="font-semibold text-slate-800">{log.action.replace(/_/g, ' ')}</p>
                  <p className="mt-0.5 text-slate-500">
                    {log.entityType} · {new Date(log.createdAt).toLocaleString()}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
