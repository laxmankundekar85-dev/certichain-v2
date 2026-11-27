import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Layers, Plus, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export default function CredentialTypesPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const { data: types, isLoading } = useQuery({
    queryKey: ['v3', 'credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });

  const createMutation = useMutation({
    mutationFn: v3CredentialsService.createType,
    onSuccess: () => {
      toast.success('Credential type created');
      queryClient.invalidateQueries({ queryKey: ['v3', 'credential-types'] });
      setShowCreate(false);
      setCode('');
      setName('');
      setDescription('');
    },
    onError: () => toast.error('Failed to create credential type'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Credential Types</h1>
          <p className="text-sm text-muted-foreground">
            12 standard platform credential types plus institution-specific custom types.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          <Plus className="h-4 w-4" /> Add Custom Type
        </button>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {types?.map(t => (
            <div key={t.id} className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-certichain-600" />
                  <h3 className="font-semibold text-slate-900">{t.name}</h3>
                </div>
                <StatusBadge status={t.isActive ? 'ACTIVE' : 'ARCHIVED'} />
              </div>
              <p className="mt-2 font-mono text-xs text-certichain-700">{t.code}</p>
              <p className="mt-1 text-xs text-slate-600">{t.description || '—'}</p>
              <p className="mt-3 text-[11px] font-medium text-muted-foreground">
                {t.isSystem ? 'Platform Standard' : 'Institution Custom'}
              </p>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Create Credential Type</h3>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium">Type Code (UPPERCASE_UNDERSCORE)</label>
                <input
                  value={code}
                  onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, ''))}
                  placeholder="HONORS_DIPLOMA"
                  className="mt-1 w-full rounded-lg border px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium">Display Name</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Honors Diploma"
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-medium">Description</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={code.length < 2 || name.length < 2 || createMutation.isPending}
                onClick={() => createMutation.mutate({ code, name, description })}
                className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Type
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

