import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderTree, Plus, Power, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function DepartmentsPage() {
  const queryClient = useQueryClient();
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [headName, setHeadName] = useState('');

  const [progDeptId, setProgDeptId] = useState('');
  const [progName, setProgName] = useState('');
  const [progCode, setProgCode] = useState('');

  const [yearLabel, setYearLabel] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const { data: departments, isLoading } = useQuery({
    queryKey: ['institution-departments'],
    queryFn: v3EnterpriseService.listDepartments,
  });

  const { data: programs } = useQuery({
    queryKey: ['institution-programs'],
    queryFn: v3EnterpriseService.listPrograms,
  });

  const { data: years } = useQuery({
    queryKey: ['institution-academic-years'],
    queryFn: v3EnterpriseService.listAcademicYears,
  });

  const createDept = useMutation({
    mutationFn: v3EnterpriseService.createDepartment,
    onSuccess: () => {
      toast.success('Department created');
      setDeptName('');
      setDeptCode('');
      setHeadName('');
      queryClient.invalidateQueries({ queryKey: ['institution-departments'] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Failed to create department'),
  });

  const toggleDept = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      v3EnterpriseService.updateDepartment(id, { isActive }),
    onSuccess: () => {
      toast.success('Department status updated');
      queryClient.invalidateQueries({ queryKey: ['institution-departments'] });
    },
  });

  const deleteDept = useMutation({
    mutationFn: v3EnterpriseService.deleteDepartment,
    onSuccess: () => {
      toast.success('Department deleted');
      queryClient.invalidateQueries({ queryKey: ['institution-departments'] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Cannot delete referenced department'),
  });

  const createProg = useMutation({
    mutationFn: v3EnterpriseService.createProgram,
    onSuccess: () => {
      toast.success('Program created');
      setProgName('');
      setProgCode('');
      queryClient.invalidateQueries({ queryKey: ['institution-programs'] });
    },
    onError: (e: any) => toast.error(e?.response?.data?.message || 'Failed to create program'),
  });

  const createYear = useMutation({
    mutationFn: v3EnterpriseService.createAcademicYear,
    onSuccess: () => {
      toast.success('Academic year added');
      setYearLabel('');
      queryClient.invalidateQueries({ queryKey: ['institution-academic-years'] });
    },
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1E293B]">Departments, Programs & Academic Years</h1>
        <p className="text-sm text-[#64748B]">
          Manage institutional academic structure. Referenced departments can be deactivated but not deleted.
        </p>
      </div>

      {/* Departments */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <FolderTree className="h-4 w-4 text-[#2878C8]" />
          <h2 className="text-sm font-semibold text-[#1E293B]">Departments</h2>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            createDept.mutate({ name: deptName, code: deptCode, headName });
          }}
          className="grid grid-cols-1 sm:grid-cols-4 gap-3"
        >
          <input
            required
            value={deptName}
            onChange={e => setDeptName(e.target.value)}
            placeholder="Department Name (e.g., Computer Science)"
            className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <input
            required
            value={deptCode}
            onChange={e => setDeptCode(e.target.value)}
            placeholder="Code (e.g., CSE)"
            className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <input
            value={headName}
            onChange={e => setHeadName(e.target.value)}
            placeholder="Department Head (optional)"
            className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2878C8] px-3 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]"
          >
            <Plus className="h-4 w-4" /> Add Department
          </button>
        </form>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
          <table className="w-full text-sm">
            <thead className="bg-[#F3F6FA] border-b border-[#E2E8F0] text-left text-xs uppercase text-[#64748B]">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Name</th>
                <th className="px-4 py-2.5">Head</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {(departments ?? []).map((d: any) => (
                <tr key={d.id}>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold">{d.code}</td>
                  <td className="px-4 py-2.5">{d.name}</td>
                  <td className="px-4 py-2.5 text-xs text-[#64748B]">{d.headName || '—'}</td>
                  <td className="px-4 py-2.5"><StatusBadge status={d.isActive ? 'ACTIVE' : 'SUSPENDED'} /></td>
                  <td className="px-4 py-2.5 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => toggleDept.mutate({ id: d.id, isActive: !d.isActive })}
                      className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2 py-1 text-xs"
                    >
                      <Power className="h-3 w-3" /> {d.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteDept.mutate(d.id)}
                      className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-[#DC2626]"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Programs & Academic Years */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1E293B]">Courses & Programs</h2>
          <form
            onSubmit={e => {
              e.preventDefault();
              createProg.mutate({ departmentId: progDeptId, name: progName, code: progCode });
            }}
            className="space-y-2.5"
          >
            <select
              required
              value={progDeptId}
              onChange={e => setProgDeptId(e.target.value)}
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            >
              <option value="">Select department...</option>
              {(departments ?? []).map((d: any) => (
                <option key={d.id} value={d.id}>{d.code} — {d.name}</option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                required
                value={progName}
                onChange={e => setProgName(e.target.value)}
                placeholder="Program (e.g., B.Tech CSE)"
                className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
              <input
                required
                value={progCode}
                onChange={e => setProgCode(e.target.value)}
                placeholder="Code"
                className="w-28 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="rounded-md bg-[#2878C8] px-3 py-1.5 text-xs font-medium text-white">
              Add Program
            </button>
          </form>
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {(programs ?? []).map((p: any) => (
              <div key={p.id} className="py-2 flex justify-between">
                <span className="font-medium text-[#1E293B]">{p.name} ({p.code})</span>
                <span className="text-[#64748B]">{p.department?.code}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#1E293B]">Academic Years</h2>
          <form
            onSubmit={e => {
              e.preventDefault();
              createYear.mutate({ label: yearLabel, startDate, endDate, isCurrent: true });
            }}
            className="space-y-2.5"
          >
            <input
              required
              value={yearLabel}
              onChange={e => setYearLabel(e.target.value)}
              placeholder="Label (e.g., 2026-2027)"
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="date"
                required
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
              <input
                type="date"
                required
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="rounded-md bg-[#2878C8] px-3 py-1.5 text-xs font-medium text-white">
              Add Academic Year
            </button>
          </form>
          <div className="divide-y divide-[#E2E8F0] text-xs">
            {(years ?? []).map((y: any) => (
              <div key={y.id} className="py-2 flex justify-between items-center">
                <span className="font-medium text-[#1E293B]">{y.label}</span>
                {y.isCurrent && <StatusBadge status="ACTIVE" />}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
