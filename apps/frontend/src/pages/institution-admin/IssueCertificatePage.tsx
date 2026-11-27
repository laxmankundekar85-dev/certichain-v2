import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { studentsService } from '@/services/students.service';
import { certificatesService } from '@/services/certificates.service';

const issueSchema = z.object({
  studentId: z.string().uuid('Please select a student'),
  certificateType: z.enum(['DEGREE', 'DIPLOMA', 'COURSE_COMPLETION', 'ACHIEVEMENT']),
  courseName: z.string().min(3, 'Course name is required'),
  grade: z.string().optional(),
  issueDate: z.string().min(1, 'Issue date is required'),
});

type IssueForm = z.infer<typeof issueSchema>;

export default function IssueCertificatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const { data: students } = useQuery({
    queryKey: ['students'],
    queryFn: () => studentsService.getAll(),
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<IssueForm>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      certificateType: 'DEGREE',
      issueDate: new Date().toISOString().split('T')[0],
    },
  });

  const issueMutation = useMutation({
    mutationFn: certificatesService.issue,
    onSuccess: res => {
      toast.success(`Certificate ${res.certificateId} queued for blockchain confirmation!`);
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      queryClient.invalidateQueries({ queryKey: ['analytics', 'institution'] });
      navigate('/institution/certificates');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string | string[] } } } })?.response
          ?.data?.error?.message || 'Failed to issue certificate';
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Issue Academic Certificate</h1>
        <p className="text-sm text-muted-foreground">
          Generates a tamper-evident PDF, computes its SHA-256 hash, stores it off-chain, and registers it on Ethereum.
        </p>
      </div>

      <form
        onSubmit={handleSubmit(data => issueMutation.mutate(data))}
        className="rounded-xl border bg-white p-6 shadow-sm space-y-4"
      >
        <div>
          <label className="block text-sm font-medium mb-1">Select Student *</label>
          <select
            {...register('studentId')}
            className="w-full rounded-lg border px-3 py-2.5 text-sm bg-white"
          >
            <option value="">-- Choose a registered student --</option>
            {students?.map(s => (
              <option key={s.id} value={s.id}>
                {s.user.name} ({s.studentNumber})
              </option>
            ))}
          </select>
          {errors.studentId && <p className="text-xs text-rose-600 mt-1">{errors.studentId.message}</p>}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Certificate Type *</label>
            <select
              {...register('certificateType')}
              className="w-full rounded-lg border px-3 py-2.5 text-sm bg-white"
            >
              <option value="DEGREE">Degree</option>
              <option value="DIPLOMA">Diploma</option>
              <option value="COURSE_COMPLETION">Course Completion</option>
              <option value="ACHIEVEMENT">Achievement</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Issue Date *</label>
            <input
              {...register('issueDate')}
              type="date"
              className="w-full rounded-lg border px-3 py-2.5 text-sm"
            />
            {errors.issueDate && <p className="text-xs text-rose-600 mt-1">{errors.issueDate.message}</p>}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Course / Qualification Name *</label>
          <input
            {...register('courseName')}
            placeholder="Bachelor of Engineering in Computer Science"
            className="w-full rounded-lg border px-3 py-2.5 text-sm"
          />
          {errors.courseName && <p className="text-xs text-rose-600 mt-1">{errors.courseName.message}</p>}
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Grade / Distinction (Optional)</label>
          <input
            {...register('grade')}
            placeholder="First Class with Distinction"
            className="w-full rounded-lg border px-3 py-2.5 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={issueMutation.isPending}
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-6 py-3 text-sm font-semibold text-white hover:bg-certichain-500 disabled:opacity-60"
        >
          {issueMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FilePlus2 className="h-4 w-4" />
          )}
          Generate PDF &amp; Submit to Blockchain
        </button>
      </form>
    </div>
  );
}

