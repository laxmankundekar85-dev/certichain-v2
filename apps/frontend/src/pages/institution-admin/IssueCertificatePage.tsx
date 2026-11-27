import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { FilePlus2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { studentsService } from '@/services/students.service';
import { v3CredentialsService } from '@/services/v3-credentials.service';

const issueSchema = z.object({
  studentId: z.string().uuid('Please select a student'),
  credentialTypeCode: z.string().min(2, 'Please select a credential type'),
  courseName: z.string().min(3, 'Course or qualification name is required'),
  grade: z.string().optional(),
  issueDate: z.string().min(1, 'Issue date is required'),
  expiresAt: z.string().optional(),
  templateId: z.string().optional(),
  schemaId: z.string().optional(),
});

type IssueForm = z.infer<typeof issueSchema>;

export default function IssueCertificatePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [customValues, setCustomValues] = useState<Record<string, string>>({});

  const { data: students } = useQuery({
    queryKey: ['students'],
    queryFn: () => studentsService.getAll(),
  });

  const { data: credTypes } = useQuery({
    queryKey: ['v3', 'credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });

  const { data: templates } = useQuery({
    queryKey: ['v3', 'templates'],
    queryFn: v3CredentialsService.getTemplates,
  });

  const { data: schemas } = useQuery({
    queryKey: ['v3', 'schemas'],
    queryFn: v3CredentialsService.getSchemas,
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<IssueForm>({
    resolver: zodResolver(issueSchema),
    defaultValues: {
      credentialTypeCode: 'DEGREE',
      issueDate: new Date().toISOString().split('T')[0],
    },
  });

  const selectedSchemaId = watch('schemaId');
  const activeSchema = schemas?.find(s => s.id === selectedSchemaId);
  const schemaFields = activeSchema?.versions?.[0]?.fields ?? [];

  const issueMutation = useMutation({
    mutationFn: (data: IssueForm) =>
      v3CredentialsService.issueV3({
        studentId: data.studentId,
        credentialTypeCode: data.credentialTypeCode,
        courseName: data.courseName,
        grade: data.grade || undefined,
        issueDate: data.issueDate,
        expiresAt: data.expiresAt || undefined,
        templateId: data.templateId || undefined,
        schemaId: data.schemaId || undefined,
        customFields: Object.keys(customValues).length > 0 ? customValues : undefined,
      }),
    onSuccess: res => {
      toast.success(`Credential ${res.certificateId} queued for blockchain confirmation!`);
      queryClient.invalidateQueries({ queryKey: ['certificates'] });
      queryClient.invalidateQueries({ queryKey: ['analytics', 'institution'] });
      navigate('/institution/certificates');
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: { message?: string | string[] } } } })?.response
          ?.data?.error?.message || 'Failed to issue credential';
      toast.error(Array.isArray(msg) ? msg[0] : msg);
    },
  });

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Issue Academic Credential</h1>
        <p className="text-sm text-muted-foreground">
          Supports all 12 credential types, versioned templates, custom schemas, expiry dates, and Ethereum anchoring.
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
            <label className="block text-sm font-medium mb-1">Credential Type *</label>
            <select
              {...register('credentialTypeCode')}
              className="w-full rounded-lg border px-3 py-2.5 text-sm bg-white"
            >
              {credTypes?.map(t => (
                <option key={t.id} value={t.code}>
                  {t.name}
                </option>
              )) ?? (
                <>
                  <option value="DEGREE">Degree Certificate</option>
                  <option value="DIPLOMA">Diploma Certificate</option>
                  <option value="COURSE_COMPLETION">Course Completion Certificate</option>
                  <option value="ACHIEVEMENT">Achievement Certificate</option>
                </>
              )}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Template (Optional)</label>
            <select
              {...register('templateId')}
              className="w-full rounded-lg border px-3 py-2.5 text-sm bg-white"
            >
              <option value="">Default CertiChain Template</option>
              {templates?.map(tpl => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} (v{tpl.publishedVersion ?? tpl.currentVersion})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Issue Date *</label>
            <input {...register('issueDate')} type="date" className="w-full rounded-lg border px-3 py-2.5 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Expiry Date (Optional)</label>
            <input {...register('expiresAt')} type="date" className="w-full rounded-lg border px-3 py-2.5 text-sm" />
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

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Grade / Distinction (Optional)</label>
            <input
              {...register('grade')}
              placeholder="First Class with Distinction"
              className="w-full rounded-lg border px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Metadata Schema (Optional)</label>
            <select
              {...register('schemaId')}
              className="w-full rounded-lg border px-3 py-2.5 text-sm bg-white"
            >
              <option value="">No Custom Schema</option>
              {schemas?.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name} (v{s.currentVersion})
                </option>
              ))}
            </select>
          </div>
        </div>

        {schemaFields.length > 0 && (
          <div className="rounded-lg border bg-slate-50 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase text-slate-600">Schema Custom Fields</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {schemaFields.map(field => (
                <div key={field.key}>
                  <label className="block text-xs font-medium mb-1">
                    {field.label} {field.required ? '*' : ''}
                  </label>
                  <input
                    type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                    value={customValues[field.key] ?? ''}
                    onChange={e =>
                      setCustomValues(prev => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full rounded border bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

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
