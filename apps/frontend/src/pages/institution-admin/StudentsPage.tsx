import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { UserPlus, Search, Trash2, Users, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { studentsService } from '@/services/students.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { EmptyState } from '@/components/common/EmptyState';

const createStudentSchema = z.object({
  name: z.string().min(2, 'Name is required'),
  email: z.string().email('Valid email required'),
  password: z.string().min(6, 'Password min 6 chars'),
  studentNumber: z.string().min(2, 'Student number required'),
  department: z.string().optional(),
  course: z.string().optional(),
  yearOfPassing: z.coerce.number().int().min(1950).max(2100).optional(),
});

type CreateStudentForm = z.infer<typeof createStudentSchema>;

export default function StudentsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const { data: students, isLoading } = useQuery({
    queryKey: ['students', search],
    queryFn: () => studentsService.getAll(search || undefined),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateStudentForm>({
    resolver: zodResolver(createStudentSchema),
  });

  const createMutation = useMutation({
    mutationFn: studentsService.create,
    onSuccess: () => {
      toast.success('Student registered successfully');
      queryClient.invalidateQueries({ queryKey: ['students'] });
      queryClient.invalidateQueries({ queryKey: ['analytics', 'institution'] });
      reset();
      setShowCreate(false);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string | string[] } } } })?.response
          ?.data?.error?.message || 'Failed to register student';
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: studentsService.remove,
    onSuccess: () => {
      toast.success('Student deleted');
      queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string } } } })?.response?.data
          ?.error?.message || 'Cannot delete student';
      toast.error(msg);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Student Management</h1>
          <p className="text-sm text-muted-foreground">
            Register and manage students belonging strictly to your institution.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          <UserPlus className="h-4 w-4" /> Register Student
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, email, student number..."
          className="w-full rounded-lg border bg-white pl-9 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-certichain-500"
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : !students || students.length === 0 ? (
        <EmptyState
          icon={<Users className="h-10 w-10" />}
          title="No students found"
          description="Register your first student to begin issuing certificates."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-white shadow-sm">
          <table className="w-full text-sm">
            <thead className="border-b bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Student No.</th>
                <th className="px-4 py-3">Department / Course</th>
                <th className="px-4 py-3">Certificates</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.map(s => (
                <tr key={s.id} className="border-b last:border-0 hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900">{s.user.name}</p>
                    <p className="text-xs text-slate-500">{s.user.email}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{s.studentNumber}</td>
                  <td className="px-4 py-3 text-xs">
                    <p>{s.department || '—'}</p>
                    <p className="text-slate-500">
                      {s.course || '—'} {s.yearOfPassing ? `(${s.yearOfPassing})` : ''}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs">{s._count?.certificates ?? 0}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(s.id)}
                      title="Delete student"
                      className="rounded-md p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Register New Student</h3>
            <form
              onSubmit={handleSubmit(data => createMutation.mutate(data))}
              className="mt-4 space-y-3"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium">Full Name *</label>
                  <input {...register('name')} className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                  {errors.name && <p className="text-xs text-rose-600">{errors.name.message}</p>}
                </div>
                <div>
                  <label className="text-xs font-medium">Student Number *</label>
                  <input {...register('studentNumber')} placeholder="DEMO-2026-002" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                  {errors.studentNumber && <p className="text-xs text-rose-600">{errors.studentNumber.message}</p>}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium">Email *</label>
                  <input {...register('email')} type="email" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                  {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
                </div>
                <div>
                  <label className="text-xs font-medium">Initial Password *</label>
                  <input {...register('password')} type="password" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                  {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-medium">Department</label>
                  <input {...register('department')} placeholder="CSE" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium">Course</label>
                  <input {...register('course')} placeholder="B.E." className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="text-xs font-medium">Passing Year</label>
                  <input {...register('yearOfPassing')} type="number" placeholder="2026" className="mt-1 w-full rounded-lg border px-3 py-2 text-sm" />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white hover:bg-certichain-500 disabled:opacity-60"
                >
                  {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Register Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

