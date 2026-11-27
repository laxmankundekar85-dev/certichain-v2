import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { analyticsService } from '@/services/analytics.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function AuditLogsPage({ scope = 'super-admin' }: { scope?: 'super-admin' | 'institution' }) {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', scope, page],
    queryFn: () =>
      scope === 'super-admin'
        ? analyticsService.getAuditLogs(page, 20)
        : analyticsService.getInstitutionAuditLogs(page, 20),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {scope === 'super-admin' ? 'Platform Audit Trail' : 'Institution Activity Logs'}
        </h1>
        <p className="text-sm text-muted-foreground">
          Append-only administrative and certificate lifecycle events.
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="h-10 w-10" />}
          title="No audit logs yet"
          description="Administrative actions will appear here automatically."
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {data.data.map(log => (
                  <tr key={log.id} className="border-b last:border-0">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-certichain-700">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {log.entityType}
                      {log.entityId ? ` (${log.entityId.slice(0, 8)}...)` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {log.actorUserId ? log.actorUserId.slice(0, 8) + '...' : 'System'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">
              Page {data.pagination.page} of {Math.max(1, data.pagination.totalPages)}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage(p => p - 1)}
                className="rounded-lg border bg-white px-3 py-1.5 disabled:opacity-50"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage(p => p + 1)}
                className="rounded-lg border bg-white px-3 py-1.5 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

