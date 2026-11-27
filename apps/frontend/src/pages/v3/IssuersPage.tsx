import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CheckCircle2, Copy, MailPlus, RefreshCw, Shield, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { issuersV3Service } from '@/services/v3-phase3.service';
import { v3CredentialsService } from '@/services/v3-credentials.service';

export default function IssuersPage() {
  const { user } = useAuth();
  const isInstitutionAdmin = user?.role === 'INSTITUTION_ADMIN';
  const qc = useQueryClient();

  const { data: issuers = [], isLoading } = useQuery({
    queryKey: ['v3-issuers'],
    queryFn: issuersV3Service.list,
  });

  const { data: invitations = [] } = useQuery({
    queryKey: ['v3-issuer-invitations'],
    queryFn: issuersV3Service.listInvitations,
    enabled: isInstitutionAdmin || user?.role === 'SUPER_ADMIN',
  });

  const { data: credTypes = [] } = useQuery({
    queryKey: ['v3-credential-types'],
    queryFn: v3CredentialsService.getTypes,
  });

  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    name: '',
    email: '',
    designation: '',
    department: '',
    credentialTypeIds: [] as string[],
  });
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);

  const [permTarget, setPermTarget] = useState<string | null>(null);
  const [selectedTypeIds, setSelectedTypeIds] = useState<string[]>([]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await issuersV3Service.invite(inviteForm);
      setGeneratedLink(res.invitationLink);
      toast.success('Issuer invitation created & notification logged');
      await qc.invalidateQueries({ queryKey: ['v3-issuer-invitations'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to invite issuer');
    }
  };

  const handleAction = async (id: string, action: 'suspend' | 'reactivate' | 'revoke') => {
    const reason = window.prompt(`Enter reason to ${action} issuer:`);
    if (!reason || reason.trim().length < 3) return;
    try {
      if (action === 'suspend') await issuersV3Service.suspend(id, reason.trim());
      if (action === 'reactivate') await issuersV3Service.reactivate(id, reason.trim());
      if (action === 'revoke') await issuersV3Service.revoke(id, reason.trim());
      toast.success(`Issuer ${action}d`);
      await qc.invalidateQueries({ queryKey: ['v3-issuers'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? `Failed to ${action} issuer`);
    }
  };

  const handleSavePermissions = async () => {
    if (!permTarget) return;
    try {
      await issuersV3Service.assignPermissions(
        permTarget,
        selectedTypeIds.map(credentialTypeId => ({ credentialTypeId, canIssue: true })),
      );
      toast.success('Issuer permissions updated');
      setPermTarget(null);
      await qc.invalidateQueries({ queryKey: ['v3-issuers'] });
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? 'Failed to update permissions');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isInstitutionAdmin ? 'Authorized Issuers' : 'Platform Issuer Overview'}
          </h1>
          <p className="text-sm text-slate-500">
            Manage institution-scoped authorized issuers, invitations, and credential permissions
          </p>
        </div>
        {isInstitutionAdmin && (
          <button
            onClick={() => {
              setGeneratedLink(null);
              setShowInvite(!showInvite);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <MailPlus className="h-4 w-4" /> Invite Issuer
          </button>
        )}
      </div>

      {showInvite && isInstitutionAdmin && (
        <div className="rounded-xl border border-indigo-200 bg-white p-6 shadow-sm space-y-4">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            <UserPlus className="h-4 w-4 text-indigo-600" /> Send Issuer Invitation
          </h2>
          <form onSubmit={handleInvite} className="grid gap-4 md:grid-cols-2">
            <input
              type="text"
              placeholder="Official Name"
              value={inviteForm.name}
              onChange={e => setInviteForm({ ...inviteForm, name: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="email"
              placeholder="Official Email"
              value={inviteForm.email}
              onChange={e => setInviteForm({ ...inviteForm, email: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            <input
              type="text"
              placeholder="Designation (e.g., Registrar)"
              value={inviteForm.designation}
              onChange={e => setInviteForm({ ...inviteForm, designation: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Department"
              value={inviteForm.department}
              onChange={e => setInviteForm({ ...inviteForm, department: e.target.value })}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="md:col-span-2">
              <div className="mb-1 text-xs font-medium text-slate-700">Allowed Credential Types</div>
              <div className="flex flex-wrap gap-2">
                {credTypes.map(ct => {
                  const checked = inviteForm.credentialTypeIds.includes(ct.id);
                  return (
                    <label
                      key={ct.id}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setInviteForm(prev => ({
                            ...prev,
                            credentialTypeIds: checked
                              ? prev.credentialTypeIds.filter(x => x !== ct.id)
                              : [...prev.credentialTypeIds, ct.id],
                          }))
                        }
                      />
                      {ct.name}
                    </label>
                  );
                })}
              </div>
            </div>
            <div className="md:col-span-2 flex gap-2">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Create & Send Invitation
              </button>
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
              >
                Close
              </button>
            </div>
          </form>

          {generatedLink && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs">
              <div className="font-semibold text-emerald-900">Single-Use Invitation Link</div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <code className="break-all text-emerald-800">{generatedLink}</code>
                <button
                  onClick={() => {
                    void navigator.clipboard.writeText(generatedLink);
                    toast.success('Copied link');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-white"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Issuers Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Issuer</th>
              <th className="px-4 py-3">Role / Dept</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Wallet</th>
              <th className="px-4 py-3">Issued</th>
              {isInstitutionAdmin && <th className="px-4 py-3 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading issuers...
                </td>
              </tr>
            )}
            {issuers.map(iss => (
              <tr key={iss.id} className="hover:bg-slate-50">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-900">{iss.officialName}</div>
                  <div className="text-xs text-slate-500">{iss.officialEmail}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {iss.designation || '—'} · {iss.department || '—'}
                </td>
                <td className="px-4 py-3">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-800">
                    {iss.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-xs">
                  <span className="font-mono">{iss.walletAddress ? `${iss.walletAddress.slice(0, 8)}...` : 'Unlinked'}</span>
                  <div className="text-[11px] text-slate-400">{iss.walletStatus}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">
                  {iss._count?.issuedCredentials ?? 0} creds · {iss._count?.batches ?? 0} batches
                </td>
                {isInstitutionAdmin && (
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      onClick={() => {
                        setPermTarget(iss.id);
                        setSelectedTypeIds((iss.permissions ?? []).map(p => p.credentialTypeId));
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-1 text-xs hover:bg-slate-100"
                    >
                      <Shield className="h-3 w-3" /> Perms
                    </button>
                    {iss.status === 'ACTIVE' && (
                      <button
                        onClick={() => handleAction(iss.id, 'suspend')}
                        className="inline-flex items-center gap-1 rounded border border-amber-200 px-2 py-1 text-xs text-amber-700 hover:bg-amber-50"
                      >
                        Suspend
                      </button>
                    )}
                    {iss.status === 'SUSPENDED' && (
                      <button
                        onClick={() => handleAction(iss.id, 'reactivate')}
                        className="inline-flex items-center gap-1 rounded border border-emerald-200 px-2 py-1 text-xs text-emerald-700 hover:bg-emerald-50"
                      >
                        <CheckCircle2 className="h-3 w-3" /> Reactivate
                      </button>
                    )}
                    {iss.status !== 'REVOKED' && (
                      <button
                        onClick={() => handleAction(iss.id, 'revoke')}
                        className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-xs text-rose-700 hover:bg-rose-50"
                      >
                        <Ban className="h-3 w-3" /> Revoke
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {permTarget && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="font-semibold text-slate-900">Edit Credential Type Permissions</h3>
          <div className="flex flex-wrap gap-2">
            {credTypes.map(ct => {
              const checked = selectedTypeIds.includes(ct.id);
              return (
                <label
                  key={ct.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-xs cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setSelectedTypeIds(prev =>
                        checked ? prev.filter(x => x !== ct.id) : [...prev, ct.id],
                      )
                    }
                  />
                  {ct.name}
                </label>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSavePermissions}
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Save Permissions
            </button>
            <button
              onClick={() => setPermTarget(null)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Invitations List */}
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="mb-3 font-semibold text-slate-900">Invitations</h2>
        <div className="space-y-2 text-xs">
          {invitations.map(inv => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2">
              <div>
                <span className="font-medium text-slate-900">{inv.name}</span> ({inv.email})
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium">{inv.status}</span>
                {isInstitutionAdmin && (inv.status === 'PENDING' || inv.status === 'EXPIRED') && (
                  <button
                    onClick={async () => {
                      const res = await issuersV3Service.resendInvitation(inv.id);
                      setGeneratedLink(res.invitationLink);
                      toast.success('Invitation resent');
                      await qc.invalidateQueries({ queryKey: ['v3-issuer-invitations'] });
                    }}
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline"
                  >
                    <RefreshCw className="h-3 w-3" /> Resend
                  </button>
                )}
                {isInstitutionAdmin && inv.status === 'PENDING' && (
                  <button
                    onClick={async () => {
                      await issuersV3Service.revokeInvitation(inv.id);
                      toast.success('Invitation revoked');
                      await qc.invalidateQueries({ queryKey: ['v3-issuer-invitations'] });
                    }}
                    className="text-rose-600 hover:underline"
                  >
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
          {invitations.length === 0 && <p className="text-slate-500">No invitations sent yet.</p>}
        </div>
      </div>
    </div>
  );
}
