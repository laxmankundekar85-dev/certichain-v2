import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

export default function ActivityHistoryPage() {
  const { data: events, isLoading } = useQuery({
    queryKey: ['student-activity'],
    queryFn: v3EnterpriseService.getStudentActivity,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1E293B]">Credential Activity History</h1>
        <p className="text-sm text-[#64748B]">
          Issuance, public verifications, sharing events, lifecycle changes, and correction updates.
        </p>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : !events || events.length === 0 ? (
        <EmptyState
          icon={<History className="h-9 w-9" />}
          title="No activity yet"
          description="Credential events will appear here as your credentials are issued, shared, and verified."
        />
      ) : (
        <div className="rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
          {events.map((ev: any) => (
            <div key={ev.id} className="flex items-start justify-between gap-4 px-5 py-3.5 text-sm">
              <div>
                <p className="font-medium text-[#1E293B]">{ev.title}</p>
                <p className="text-xs text-[#64748B] mt-0.5">{ev.detail}</p>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-block rounded bg-[#F3F6FA] px-2 py-0.5 text-[10px] font-semibold text-[#17365D]">
                  {ev.type}
                </span>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {new Date(ev.timestamp).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
