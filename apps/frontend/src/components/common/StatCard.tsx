import type { ReactNode } from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  accent?: 'indigo' | 'emerald' | 'amber' | 'rose' | 'slate';
}

const accentStyles: Record<NonNullable<StatCardProps['accent']>, string> = {
  indigo: 'bg-[#F3F6FA] text-[#2878C8] border-[#E2E8F0]',
  emerald: 'bg-emerald-50 text-[#15803D] border-emerald-200',
  amber: 'bg-amber-50 text-[#D97706] border-amber-200',
  rose: 'bg-red-50 text-[#DC2626] border-red-200',
  slate: 'bg-[#F3F6FA] text-[#64748B] border-[#E2E8F0]',
};

export function StatCard({ title, value, subtitle, icon, accent = 'indigo' }: StatCardProps) {
  return (
    <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">{title}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#1E293B]">{value}</p>
          {subtitle && <p className="mt-1 truncate text-xs text-[#64748B]">{subtitle}</p>}
        </div>
        <div className={`shrink-0 rounded-lg border p-2.5 ${accentStyles[accent]}`}>{icon}</div>
      </div>
    </div>
  );
}

