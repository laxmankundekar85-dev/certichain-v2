interface StatusBadgeProps {
  status: string;
}

const colorMap: Record<string, string> = {
  APPROVED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  ISSUED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  REINSTATED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  PUBLISHED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  CONFIRMED: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  VERIFIED: 'bg-teal-50 text-[#159B91] border-teal-200',
  HEALTHY: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  REVIEWED: 'bg-teal-50 text-[#159B91] border-teal-200',
  PENDING: 'bg-amber-50 text-[#D97706] border-amber-200',
  PENDING_COORDINATOR: 'bg-amber-50 text-[#D97706] border-amber-200',
  PENDING_ADMIN: 'bg-blue-50 text-[#2878C8] border-blue-200',
  DRAFT: 'bg-amber-50 text-[#D97706] border-amber-200',
  EXPIRED: 'bg-amber-50 text-[#D97706] border-amber-200',
  DEGRADED: 'bg-amber-50 text-[#D97706] border-amber-200',
  OPEN: 'bg-amber-50 text-[#D97706] border-amber-200',
  SUBMITTED: 'bg-blue-50 text-[#2878C8] border-blue-200',
  SUPERSEDED: 'bg-slate-100 text-[#1E293B] border-[#E2E8F0]',
  REJECTED: 'bg-red-50 text-[#DC2626] border-red-200',
  REVOKED: 'bg-red-50 text-[#DC2626] border-red-200',
  INVALID: 'bg-red-50 text-[#DC2626] border-red-200',
  FAILED: 'bg-red-50 text-[#DC2626] border-red-200',
  ESCALATED: 'bg-red-50 text-[#DC2626] border-red-200',
  SUSPENDED: 'bg-orange-50 text-[#D97706] border-orange-200',
  DISMISSED: 'bg-[#F3F6FA] text-[#64748B] border-[#E2E8F0]',
  ARCHIVED: 'bg-[#F3F6FA] text-[#64748B] border-[#E2E8F0]',
  UNAVAILABLE: 'bg-[#F3F6FA] text-[#64748B] border-[#E2E8F0]',
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const classes = colorMap[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      {status}
    </span>
  );
}
