interface StatusBadgeProps {
  status: string;
}

const colorMap: Record<string, string> = {
  APPROVED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ACTIVE: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ISSUED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  REINSTATED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PUBLISHED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  CONFIRMED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  VERIFIED: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  DRAFT: 'bg-amber-100 text-amber-800 border-amber-200',
  EXPIRED: 'bg-amber-100 text-amber-800 border-amber-200',
  SUBMITTED: 'bg-blue-100 text-blue-800 border-blue-200',
  SUPERSEDED: 'bg-purple-100 text-purple-800 border-purple-200',
  REJECTED: 'bg-rose-100 text-rose-800 border-rose-200',
  REVOKED: 'bg-rose-100 text-rose-800 border-rose-200',
  INVALID: 'bg-rose-100 text-rose-800 border-rose-200',
  FAILED: 'bg-rose-100 text-rose-800 border-rose-200',
  SUSPENDED: 'bg-orange-100 text-orange-800 border-orange-200',
  ARCHIVED: 'bg-slate-200 text-slate-700 border-slate-300',
  UNAVAILABLE: 'bg-slate-100 text-slate-800 border-slate-200',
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
