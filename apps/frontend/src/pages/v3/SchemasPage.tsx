import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Braces, Plus, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { SchemaFieldDefinition, SchemaFieldType } from '@certichain/shared-types';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

const FIELD_TYPES: SchemaFieldType[] = [
  'text',
  'number',
  'date',
  'email',
  'url',
  'boolean',
  'select',
  'multiselect',
  'textarea',
];

export default function SchemasPage() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [credentialTypeId, setCredentialTypeId] = useState('');
  const [fields, setFields] = useState<SchemaFieldDefinition[]>([
    { key: 'cgpa', label: 'CGPA', type: 'number', required: true },
  ]);

  const { data: schemas, isLoading } = useQuery({
    queryKey: ['v3', 'schemas'],
    queryFn: v3CredentialsService.getSchemas,
  });

  const { data: types } = useQuery({
    queryKey: ['v3', 'credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });

  const createMutation = useMutation({
    mutationFn: v3CredentialsService.createSchema,
    onSuccess: () => {
      toast.success('Credential schema created');
      queryClient.invalidateQueries({ queryKey: ['v3', 'schemas'] });
      setShowCreate(false);
      setName('');
    },
    onError: () => toast.error('Failed to create schema'),
  });

  const addField = () => {
    setFields(prev => [
      ...prev,
      { key: `field_${prev.length + 1}`, label: 'New Field', type: 'text', required: false },
    ]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Credential Schemas</h1>
          <p className="text-sm text-muted-foreground">
            Define structured, Zod-validated metadata fields for each credential type.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          <Plus className="h-4 w-4" /> Create Schema
        </button>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !schemas || schemas.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-muted-foreground">
          No custom schemas yet. Create a schema to enforce structured metadata fields during issuance.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {schemas.map(s => (
            <div key={s.id} className="rounded-xl border bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Braces className="h-4 w-4 text-certichain-600" />
                  <h3 className="font-semibold text-slate-900">{s.name}</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs">
                  v{s.currentVersion}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Type: {s.credentialType?.name ?? s.credentialTypeId}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {s.versions?.[0]?.fields?.map(f => (
                  <span
                    key={f.key}
                    className="rounded-md border bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
                  >
                    {f.label} ({f.type}){f.required ? ' *' : ''}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Schema Builder</h3>
            <div className="mt-4 space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium">Schema Name</label>
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="B.Tech Honors Schema"
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Credential Type</label>
                  <select
                    value={credentialTypeId}
                    onChange={e => setCredentialTypeId(e.target.value)}
                    className="mt-1 w-full rounded-lg border px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Select Type --</option>
                    {types?.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase text-slate-500">Fields</span>
                  <button
                    type="button"
                    onClick={addField}
                    className="text-xs font-medium text-certichain-600 hover:underline"
                  >
                    + Add Field
                  </button>
                </div>

                {fields.map((f, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-lg border p-2">
                    <input
                      value={f.key}
                      onChange={e => {
                        const copy = [...fields];
                        copy[idx] = { ...f, key: e.target.value.replace(/[^a-zA-Z0-9_]/g, '') };
                        setFields(copy);
                      }}
                      placeholder="key"
                      className="col-span-3 rounded border px-2 py-1 font-mono text-xs"
                    />
                    <input
                      value={f.label}
                      onChange={e => {
                        const copy = [...fields];
                        copy[idx] = { ...f, label: e.target.value };
                        setFields(copy);
                      }}
                      placeholder="Label"
                      className="col-span-4 rounded border px-2 py-1 text-xs"
                    />
                    <select
                      value={f.type}
                      onChange={e => {
                        const copy = [...fields];
                        copy[idx] = { ...f, type: e.target.value as SchemaFieldType };
                        setFields(copy);
                      }}
                      className="col-span-3 rounded border px-2 py-1 text-xs bg-white"
                    >
                      {FIELD_TYPES.map(ft => (
                        <option key={ft} value={ft}>
                          {ft}
                        </option>
                      ))}
                    </select>
                    <label className="col-span-1 flex items-center justify-center text-[11px]">
                      <input
                        type="checkbox"
                        checked={f.required}
                        onChange={e => {
                          const copy = [...fields];
                          copy[idx] = { ...f, required: e.target.checked };
                          setFields(copy);
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => setFields(fields.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-500 hover:text-rose-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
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
                disabled={!name || !credentialTypeId || createMutation.isPending}
                onClick={() =>
                  createMutation.mutate({ name, credentialTypeId, fields })
                }
                className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Create Schema
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

