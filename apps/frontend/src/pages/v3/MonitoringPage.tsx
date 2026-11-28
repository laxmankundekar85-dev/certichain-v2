import { useQuery } from '@tanstack/react-query';
import { Activity, BarChart3, Cpu, ExternalLink, Server } from 'lucide-react';
import { observabilityV3Service } from '@/services/v3-phase5.service';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function MonitoringPage() {
  const { data: obs } = useQuery({
    queryKey: ['v3-observability-summary'],
    queryFn: observabilityV3Service.getSummary,
    refetchInterval: 15000,
  });

  const { data: intel } = useQuery({
    queryKey: ['v3-analytics-intelligence'],
    queryFn: observabilityV3Service.getIntelligence,
  });

  const { data: health } = useQuery({
    queryKey: ['v3-system-health'],
    queryFn: v3EnterpriseService.getSystemHealth,
    refetchInterval: 30000,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#1E293B]">System Health & Observability</h1>
          <p className="text-sm text-[#64748B]">
            API, database, Sepolia RPC, V2/V3 contracts, queue, and storage readiness.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {health?.overall && <StatusBadge status={health.overall} />}
          <a
            href="/api/metrics"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#1E293B] hover:bg-[#F3F6FA]"
          >
            Prometheus /api/metrics <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Component Health Grid */}
      {health?.services && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {health.services.map((svc: any) => (
            <div key={svc.name} className="rounded-lg border border-[#E2E8F0] bg-white p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
                  <Server className="h-4 w-4 text-[#2878C8]" />
                  {svc.name}
                </span>
                <StatusBadge status={svc.status} />
              </div>
              <p className="text-xs text-[#64748B] truncate">{svc.detail || 'Operational'}</p>
              {svc.latencyMs !== undefined && (
                <p className="text-[11px] font-mono text-[#64748B]">Latency: {svc.latencyMs} ms</p>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Uptime</span>
            <Activity className="h-4 w-4 text-[#15803D]" />
          </div>
          <div className="mt-1 text-2xl font-semibold text-[#1E293B]">
            {obs ? `${obs.uptimeSeconds}s` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="flex items-center justify-between text-xs text-[#64748B]">
            <span>Memory RSS</span>
            <Cpu className="h-4 w-4 text-[#2878C8]" />
          </div>
          <div className="mt-1 text-2xl font-semibold text-[#1E293B]">
            {obs ? `${obs.memoryRssMb} MB` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs text-[#64748B]">24h Tx Failure Rate</div>
          <div className="mt-1 text-2xl font-semibold text-[#1E293B]">
            {health?.metrics ? `${health.metrics.txFailureRatePct}%` : '—'}
          </div>
        </div>
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-4">
          <div className="text-xs text-[#64748B]">SD-JWT Shares Issued</div>
          <div className="mt-1 text-2xl font-semibold text-[#1E293B]">
            {intel?.totalSelectiveShares ?? '—'}
          </div>
        </div>
      </div>

      {intel && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-[#1E293B]">
              <BarChart3 className="h-4 w-4 text-[#2878C8]" /> Lifecycle Status Breakdown
            </h2>
            <div className="space-y-2 text-xs">
              {(intel.statusBreakdown ?? []).map((row: any) => (
                <div key={row.status} className="flex justify-between border-b border-[#E2E8F0] py-1.5">
                  <span className="font-medium text-[#1E293B]">{row.status}</span>
                  <span className="font-semibold text-[#1E293B]">{row.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#1E293B]">Verification Outcomes</h2>
            <div className="space-y-2 text-xs">
              {(intel.verificationBreakdown ?? []).map((row: any) => (
                <div key={row.result} className="flex justify-between border-b border-[#E2E8F0] py-1.5">
                  <span className="font-medium text-[#1E293B]">{row.result}</span>
                  <span className="font-semibold text-[#1E293B]">{row.count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
