import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Play, Trash2, Webhook } from 'lucide-react';
import { toast } from 'sonner';
import { v3EnterpriseService } from '@/services/v3-enterprise.service';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';

export default function IntegrationsPage() {
  const queryClient = useQueryClient();
  const [keyName, setKeyName] = useState('');
  const [newSecretKey, setNewSecretKey] = useState<string | null>(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [newWebhookSecret, setNewWebhookSecret] = useState<string | null>(null);

  const { data: apiKeys, isLoading } = useQuery({
    queryKey: ['institution-api-keys'],
    queryFn: v3EnterpriseService.listApiKeys,
  });

  const { data: webhooks } = useQuery({
    queryKey: ['institution-webhooks'],
    queryFn: v3EnterpriseService.listWebhooks,
  });

  const createKey = useMutation({
    mutationFn: v3EnterpriseService.createApiKey,
    onSuccess: res => {
      setNewSecretKey(res.apiKey);
      setKeyName('');
      toast.success('API key created — copy it now, it will not be shown again');
      queryClient.invalidateQueries({ queryKey: ['institution-api-keys'] });
    },
  });

  const revokeKey = useMutation({
    mutationFn: v3EnterpriseService.revokeApiKey,
    onSuccess: () => {
      toast.success('API key revoked');
      queryClient.invalidateQueries({ queryKey: ['institution-api-keys'] });
    },
  });

  const createWebhook = useMutation({
    mutationFn: v3EnterpriseService.createWebhook,
    onSuccess: res => {
      setNewWebhookSecret(res.signingSecret);
      setWebhookUrl('');
      toast.success('Webhook configured');
      queryClient.invalidateQueries({ queryKey: ['institution-webhooks'] });
    },
  });

  const testWebhook = useMutation({
    mutationFn: v3EnterpriseService.testWebhook,
    onSuccess: res => {
      toast[res.success ? 'success' : 'error'](
        res.success ? `Test delivered (HTTP ${res.statusCode})` : `Delivery failed: ${res.error || res.statusCode}`,
      );
      queryClient.invalidateQueries({ queryKey: ['institution-webhooks'] });
    },
  });

  if (isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#1E293B]">ERP & API Integrations</h1>
        <p className="text-sm text-[#64748B]">
          Manage hashed institution API keys, HMAC-signed webhooks, and review API endpoints.
        </p>
      </div>

      {/* API Keys */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#2878C8]" />
          <h2 className="text-sm font-semibold text-[#1E293B]">Institution API Keys</h2>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            createKey.mutate({ name: keyName });
          }}
          className="flex gap-3"
        >
          <input
            required
            value={keyName}
            onChange={e => setKeyName(e.target.value)}
            placeholder="Key label (e.g., University SIS Production)"
            className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]"
          >
            Generate Key
          </button>
        </form>

        {newSecretKey && (
          <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-xs space-y-1.5">
            <p className="font-semibold text-[#D97706]">
              Save this API key now — only its SHA-256 hash is stored and it cannot be retrieved again:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 rounded bg-white px-2 py-1 font-mono text-[#1E293B]">{newSecretKey}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(newSecretKey);
                  toast.success('Copied API key');
                }}
                className="rounded border bg-white p-1.5"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="divide-y divide-[#E2E8F0] text-sm">
          {(apiKeys ?? []).map((k: any) => (
            <div key={k.id} className="py-3 flex items-center justify-between">
              <div>
                <p className="font-medium text-[#1E293B]">{k.name}</p>
                <p className="text-xs font-mono text-[#64748B]">
                  {k.keyPrefix}•••••••• • Rate limit: {k.rateLimitPerMin}/min
                </p>
              </div>
              {k.revokedAt ? (
                <StatusBadge status="REVOKED" />
              ) : (
                <button
                  type="button"
                  onClick={() => revokeKey.mutate(k.id)}
                  className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 text-xs text-[#DC2626]"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Webhooks */}
      <div className="rounded-lg border border-[#E2E8F0] bg-white p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Webhook className="h-4 w-4 text-[#159B91]" />
          <h2 className="text-sm font-semibold text-[#1E293B]">Webhooks & Delivery History</h2>
        </div>

        <form
          onSubmit={e => {
            e.preventDefault();
            createWebhook.mutate({
              url: webhookUrl,
              events: ['certificate.issued', 'certificate.revoked', 'batch.completed'],
            });
          }}
          className="flex gap-3"
        >
          <input
            required
            type="url"
            value={webhookUrl}
            onChange={e => setWebhookUrl(e.target.value)}
            placeholder="https://erp.university.edu/webhooks/certichain"
            className="flex-1 rounded-md border border-[#E2E8F0] px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="rounded-md bg-[#2878C8] px-4 py-2 text-sm font-medium text-white hover:bg-[#1D5FA3]"
          >
            Add Webhook
          </button>
        </form>

        {newWebhookSecret && (
          <div className="rounded-md border border-teal-200 bg-teal-50 p-3 text-xs">
            <span className="font-semibold text-[#159B91]">Signing Secret (save once): </span>
            <code className="font-mono">{newWebhookSecret}</code>
          </div>
        )}

        <div className="divide-y divide-[#E2E8F0] text-xs">
          {(webhooks ?? []).map((w: any) => (
            <div key={w.id} className="py-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-mono font-medium text-[#1E293B]">{w.url}</p>
                  <p className="text-[#64748B]">Events: {(w.events ?? []).join(', ')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => testWebhook.mutate(w.id)}
                  className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium hover:bg-[#F3F6FA]"
                >
                  <Play className="h-3 w-3 text-[#2878C8]" /> Send Test
                </button>
              </div>
              {w.deliveries?.length > 0 && (
                <div className="rounded bg-[#F3F6FA] p-2 space-y-1">
                  {w.deliveries.map((d: any) => (
                    <div key={d.id} className="flex justify-between text-[11px]">
                      <span>{d.event} — {d.success ? `HTTP ${d.statusCode}` : d.error || `HTTP ${d.statusCode}`}</span>
                      <span className="text-[#64748B]">{new Date(d.deliveredAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
