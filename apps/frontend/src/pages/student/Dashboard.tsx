import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Wallet, FileCheck2, ArrowRight } from 'lucide-react';
import { certificatesService } from '@/services/certificates.service';
import { useAuth } from '@/hooks/useAuth';
import { StatCard } from '@/components/common/StatCard';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export default function StudentDashboard() {
  const { user } = useAuth();
  const { data: certs, isLoading } = useQuery({
    queryKey: ['certificates', 'student'],
    queryFn: () => certificatesService.getAll(),
  });

  const activeCount = certs?.filter(c => c.status === 'ACTIVE').length ?? 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.name}</h1>
        <p className="text-sm text-muted-foreground">
          Access your verified academic certificates, QR codes, and blockchain proofs.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          title="My Certificates"
          value={certs?.length ?? 0}
          icon={<Wallet className="h-6 w-6" />}
          accent="indigo"
        />
        <StatCard
          title="Verified Active Credentials"
          value={activeCount}
          icon={<FileCheck2 className="h-6 w-6" />}
          accent="emerald"
        />
      </div>

      <div className="rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-900">Recent Certificates</h2>
          <Link
            to="/student/certificates"
            className="inline-flex items-center gap-1 text-sm font-medium text-certichain-600 hover:underline"
          >
            Open Wallet <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : !certs || certs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No certificates issued to your account yet.</p>
        ) : (
          <div className="space-y-3">
            {certs.slice(0, 5).map(cert => (
              <div key={cert.id} className="flex items-center justify-between rounded-lg border p-4">
                <div>
                  <p className="font-semibold text-slate-900">{cert.courseName}</p>
                  <p className="text-xs text-muted-foreground">
                    {cert.institution?.name} · <span className="font-mono">{cert.certificateId}</span>
                  </p>
                </div>
                <StatusBadge status={cert.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
