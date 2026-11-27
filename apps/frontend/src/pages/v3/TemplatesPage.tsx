import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  LayoutTemplate,
  Plus,
  Eye,
  CheckCircle2,
  Copy,
  Trash2,
  History,
  Upload,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import type { CredentialTemplateItem, TemplateLayout } from '@certichain/shared-types';
import { v3CredentialsService } from '@/services/v3-credentials.service';
import { StatusBadge } from '@/components/common/StatusBadge';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';

export default function TemplatesPage() {
  const queryClient = useQueryClient();
  const [showBuilder, setShowBuilder] = useState(false);
  const [editing, setEditing] = useState<CredentialTemplateItem | null>(null);
  const [versionsFor, setVersionsFor] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [credentialTypeId, setCredentialTypeId] = useState('');
  const [schemaId, setSchemaId] = useState('');
  const [layout, setLayout] = useState<TemplateLayout>('LANDSCAPE');
  const [primaryColor, setPrimaryColor] = useState('#312e81');
  const [accentColor, setAccentColor] = useState('#4f46e5');
  const [footerText, setFooterText] = useState('');

  const { data: templates, isLoading } = useQuery({
    queryKey: ['v3', 'templates'],
    queryFn: v3CredentialsService.getTemplates,
  });

  const { data: types } = useQuery({
    queryKey: ['v3', 'credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });

  const { data: schemas } = useQuery({
    queryKey: ['v3', 'schemas'],
    queryFn: v3CredentialsService.getSchemas,
  });

  const { data: versionHistory } = useQuery({
    queryKey: ['v3', 'template-versions', versionsFor],
    queryFn: () => v3CredentialsService.getTemplateVersions(versionsFor!),
    enabled: Boolean(versionsFor),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['v3', 'templates'] });

  const saveMutation = useMutation({
    mutationFn: () =>
      editing
        ? v3CredentialsService.updateTemplate(editing.id, {
            name,
            layout,
            primaryColor,
            accentColor,
            footerText,
          })
        : v3CredentialsService.createTemplate({
            name,
            credentialTypeId,
            schemaId: schemaId || undefined,
            layout,
            primaryColor,
            accentColor,
            footerText: footerText || undefined,
          }),
    onSuccess: () => {
      toast.success(editing ? 'Template updated (new version saved if published)' : 'Template created');
      invalidate();
      setShowBuilder(false);
      setEditing(null);
    },
    onError: () => toast.error('Failed to save template'),
  });

  const publishMutation = useMutation({
    mutationFn: v3CredentialsService.publishTemplate,
    onSuccess: () => {
      toast.success('Template published');
      invalidate();
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: v3CredentialsService.duplicateTemplate,
    onSuccess: () => {
      toast.success('Template duplicated');
      invalidate();
    },
  });

  const archiveMutation = useMutation({
    mutationFn: v3CredentialsService.deleteOrArchiveTemplate,
    onSuccess: res => {
      toast.success(`Template ${res.action.toLowerCase()}`);
      invalidate();
    },
  });

  const openCreate = () => {
    setEditing(null);
    setName('');
    setCredentialTypeId(types?.[0]?.id ?? '');
    setSchemaId('');
    setLayout('LANDSCAPE');
    setPrimaryColor('#312e81');
    setAccentColor('#4f46e5');
    setFooterText('');
    setShowBuilder(true);
  };

  const openEdit = (tpl: CredentialTemplateItem) => {
    const latest = tpl.versions?.[0];
    setEditing(tpl);
    setName(tpl.name);
    setCredentialTypeId(tpl.credentialTypeId);
    setSchemaId(tpl.schemaId ?? '');
    setLayout(latest?.layout ?? 'LANDSCAPE');
    setPrimaryColor(latest?.primaryColor ?? '#312e81');
    setAccentColor(latest?.accentColor ?? '#4f46e5');
    setFooterText(latest?.footerText ?? '');
    setShowBuilder(true);
  };

  const handleBrandingUpload = async (id: string, kind: 'logo' | 'signature', file?: File) => {
    if (!file) return;
    try {
      await v3CredentialsService.uploadTemplateBranding(id, kind, file);
      toast.success(`${kind} uploaded`);
      invalidate();
    } catch {
      toast.error(`Failed to upload ${kind} (PNG/JPEG under 2MB required)`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Credential Templates</h1>
          <p className="text-sm text-muted-foreground">
            Design versioned portrait or landscape templates with custom branding, logos, and signatures.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-certichain-500"
        >
          <Plus className="h-4 w-4" /> New Template
        </button>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : !templates || templates.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-white p-10 text-center text-sm text-muted-foreground">
          No templates created yet. Click <strong>New Template</strong> to open the Template Builder.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {templates.map(tpl => {
            const latest = tpl.versions?.[0];
            return (
              <div key={tpl.id} className="rounded-xl border bg-white p-6 shadow-sm space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <LayoutTemplate className="h-4 w-4 text-certichain-600" />
                      <h3 className="font-bold text-slate-900">{tpl.name}</h3>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {tpl.credentialType?.name} · {latest?.layout ?? 'LANDSCAPE'} · v{tpl.currentVersion}
                      {tpl.publishedVersion ? ` (Published v${tpl.publishedVersion})` : ''}
                    </p>
                  </div>
                  <StatusBadge status={tpl.status} />
                </div>

                {/* Color swatches & branding upload */}
                <div className="flex flex-wrap items-center gap-3 text-xs border-t pt-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full border"
                      style={{ backgroundColor: latest?.primaryColor || '#312e81' }}
                    />
                    Primary
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 rounded-full border"
                      style={{ backgroundColor: latest?.accentColor || '#4f46e5' }}
                    />
                    Accent
                  </span>

                  <label className="ml-auto inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 hover:bg-slate-50">
                    <Upload className="h-3 w-3" /> Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={e => handleBrandingUpload(tpl.id, 'logo', e.target.files?.[0])}
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 hover:bg-slate-50">
                    <Upload className="h-3 w-3" /> Signature
                    <input
                      type="file"
                      accept="image/png,image/jpeg"
                      className="hidden"
                      onChange={e => handleBrandingUpload(tpl.id, 'signature', e.target.files?.[0])}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 border-t pt-3">
                  <button
                    type="button"
                    onClick={() => openEdit(tpl)}
                    className="rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => v3CredentialsService.openTemplatePreviewPdf(tpl.id)}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" /> PDF Preview
                  </button>
                  {tpl.status !== 'PUBLISHED' && (
                    <button
                      type="button"
                      onClick={() => publishMutation.mutate(tpl.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Publish
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => duplicateMutation.mutate(tpl.id)}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => setVersionsFor(tpl.id)}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5" /> Versions
                  </button>
                  <button
                    type="button"
                    onClick={() => archiveMutation.mutate(tpl.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Archive
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Template Builder Modal with Live Preview */}
      {showBuilder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-2xl bg-white p-6 shadow-xl grid md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-lg font-bold">
                {editing ? `Edit Template (v${editing.currentVersion})` : 'Template Builder'}
              </h3>
              <div>
                <label className="text-xs font-medium">Template Name *</label>
                <input
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Official Engineering Degree"
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>
              {!editing && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium">Credential Type *</label>
                    <select
                      value={credentialTypeId}
                      onChange={e => setCredentialTypeId(e.target.value)}
                      className="mt-1 w-full rounded-lg border px-2.5 py-2 text-sm bg-white"
                    >
                      {types?.map(t => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium">Schema (Optional)</label>
                    <select
                      value={schemaId}
                      onChange={e => setSchemaId(e.target.value)}
                      className="mt-1 w-full rounded-lg border px-2.5 py-2 text-sm bg-white"
                    >
                      <option value="">None</option>
                      {schemas?.map(s => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-xs font-medium">Layout</label>
                  <select
                    value={layout}
                    onChange={e => setLayout(e.target.value as TemplateLayout)}
                    className="mt-1 w-full rounded-lg border px-2 py-2 text-sm bg-white"
                  >
                    <option value="LANDSCAPE">Landscape</option>
                    <option value="PORTRAIT">Portrait</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium">Primary Color</label>
                  <input
                    type="color"
                    value={primaryColor}
                    onChange={e => setPrimaryColor(e.target.value)}
                    className="mt-1 h-9 w-full rounded border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium">Accent Color</label>
                  <input
                    type="color"
                    value={accentColor}
                    onChange={e => setAccentColor(e.target.value)}
                    className="mt-1 h-9 w-full rounded border cursor-pointer"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium">Footer Text</label>
                <input
                  value={footerText}
                  onChange={e => setFooterText(e.target.value)}
                  placeholder="Issued under official academic seal."
                  className="mt-1 w-full rounded-lg border px-3 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setShowBuilder(false)}
                  className="rounded-lg border px-4 py-2 text-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!name || (!editing && !credentialTypeId) || saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                  className="inline-flex items-center gap-2 rounded-lg bg-certichain-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                >
                  {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save Draft
                </button>
              </div>
            </div>

            {/* Live Visual Preview */}
            <div className="flex flex-col justify-center rounded-xl bg-slate-100 p-4">
              <p className="mb-2 text-xs font-semibold uppercase text-slate-500 text-center">
                Live Layout Preview ({layout})
              </p>
              <div
                className={`mx-auto w-full rounded-lg bg-white p-6 text-center shadow-md flex flex-col justify-between ${
                  layout === 'PORTRAIT' ? 'max-w-[260px] min-h-[340px]' : 'min-h-[240px]'
                }`}
                style={{ border: `4px solid ${primaryColor}`, outline: `2px solid ${accentColor}`, outlineOffset: '-8px' }}
              >
                <div>
                  <p className="text-sm font-bold tracking-wide" style={{ color: primaryColor }}>
                    INSTITUTION NAME
                  </p>
                  <p className="mt-2 text-[11px] font-semibold uppercase tracking-widest" style={{ color: accentColor }}>
                    {name || 'CREDENTIAL TITLE'}
                  </p>
                </div>
                <div className="my-4">
                  <p className="text-[10px] text-slate-500">Awarded to</p>
                  <p className="text-base font-bold text-slate-900">Jane Sample Student</p>
                </div>
                <p className="text-[9px] text-slate-400">
                  {footerText || 'Verify at: https://certichain-v2.vercel.app/verify/...'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Version History Modal */}
      {versionsFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">Template Version History</h3>
            <div className="mt-4 space-y-2 max-h-72 overflow-y-auto">
              {versionHistory?.map(v => (
                <div key={v.id} className="flex items-center justify-between rounded-lg border p-3 text-xs">
                  <div>
                    <p className="font-semibold">Version {v.version} ({v.layout})</p>
                    <p className="text-slate-500">{new Date(v.createdAt).toLocaleString()}</p>
                  </div>
                  <StatusBadge status={v.isPublished ? 'PUBLISHED' : 'DRAFT'} />
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setVersionsFor(null)}
              className="mt-4 w-full rounded-lg bg-slate-900 py-2 text-sm text-white"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

