import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, Cpu, ExternalLink } from 'lucide-react';
import { observabilityV3Service } from '@/services/v3-phase5.service';

export default function MonitoringPage() {
  const { data: obs } = useQuery({
    queryKey: ['v3-observability-summary'],
    queryFn: observabilityV3Service.getSummary,
    refetchInterval: 10000,
  });

  const { data: intel } = useQuery({
    queryKey: ['v3-analytics-intelligence'],
    queryFn: observabilityV3Service.getIntelligence,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Monitoring & Credential Intelligence</h1>
          <p className="text-sm text-slate-500">
            Prometheus telemetry, runtime health, and V3 credential lifecycle analytics
          </p>
        </div>
        <a
          href="/api/metrics"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Prometheus /api/metrics <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Uptime</span>
            <Activity className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {obs ? `${obs.uptimeSeconds}s` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Memory RSS</span>
            <Cpu className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {obs ? `${obs.memoryRssMb} MB` : '—'}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Prometheus Metrics</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">{obs?.metricCount ?? '—'}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">SD-JWT Shares Issued</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {intel?.totalSelectiveShares ?? '—'}
          </div>
        </div>
      </div>

      {intel && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 flex items-center gap-2 font-semibold text-slate-900">
              <BarChart3 className="h-4 w-4 text-indigo-600" /> Lifecycle Status Breakdown
            </h2>
            <div className="space-y-2 text-xs">
              {(intel.statusBreakdown ?? []).map((row: any) => (
                <div key={row.status} className="flex justify-between border-b border-slate-100 py-1.5">
                  <span className="font-medium text-slate-700">{row.status}</span>
                  <span className="font-bold text-slate-900">{row.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-semibold text-slate-900">Verification Outcomes</h2>
            <div className="space-y-2 text-xs">
              {(intel.verificationBreakdown ?? []).map((row: any) => (
                <div key={row.result} className="flex justify-between border-b border-slate-100 py-1.5">
                  <span className="font-medium text-slate-700">{row.result}</span>
                  <span className="font-bold text-slate-900">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

