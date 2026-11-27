import api from './api';
import type {
  CredentialBatchItemRecord,
  CredentialBatchSummary,
  IssuerInvitationItem,
  IssuerItem,
} from '@certichain/shared-types';

export const issuersV3Service = {
  list: async () => {
    const res = await api.get<{ data: IssuerItem[] }>('/v3/issuers');
    return res.data.data;
  },
  me: async () => {
    const res = await api.get<{ data: IssuerItem & { walletHistory?: any[] } }>('/v3/issuers/me');
    return res.data.data;
  },
  create: async (payload: {
    officialName: string;
    officialEmail: string;
    password?: string;
    designation?: string;
    department?: string;
    credentialTypeIds?: string[];
  }) => {
    const res = await api.post<{ data: IssuerItem }>('/v3/issuers', payload);
    return res.data.data;
  },
  assignPermissions: async (
    id: string,
    permissions: Array<{ credentialTypeId: string; canIssue: boolean; canRevoke?: boolean }>,
  ) => {
    const res = await api.patch<{ data: IssuerItem }>(`/v3/issuers/${id}/permissions`, { permissions });
    return res.data.data;
  },
  suspend: async (id: string, reason: string) => {
    const res = await api.post(`/v3/issuers/${id}/suspend`, { reason });
    return res.data.data;
  },
  reactivate: async (id: string, reason: string) => {
    const res = await api.post(`/v3/issuers/${id}/reactivate`, { reason });
    return res.data.data;
  },
  revoke: async (id: string, reason: string) => {
    const res = await api.post(`/v3/issuers/${id}/revoke`, { reason });
    return res.data.data;
  },
  history: async (id: string) => {
    const res = await api.get<{ data: any }>(`/v3/issuers/${id}/history`);
    return res.data.data;
  },
  listInvitations: async () => {
    const res = await api.get<{ data: IssuerInvitationItem[] }>('/v3/issuers/invitations/list');
    return res.data.data;
  },
  invite: async (payload: {
    email: string;
    name: string;
    designation?: string;
    department?: string;
    credentialTypeIds?: string[];
  }) => {
    const res = await api.post<{ data: IssuerInvitationItem & { invitationLink: string } }>(
      '/v3/issuers/invitations',
      payload,
    );
    return res.data.data;
  },
  resendInvitation: async (invitationId: string) => {
    const res = await api.post<{ data: IssuerInvitationItem & { invitationLink: string } }>(
      `/v3/issuers/invitations/${invitationId}/resend`,
    );
    return res.data.data;
  },
  revokeInvitation: async (invitationId: string) => {
    const res = await api.post(`/v3/issuers/invitations/${invitationId}/revoke`);
    return res.data.data;
  },
  acceptInvitation: async (payload: { token: string; name?: string; password?: string }) => {
    const res = await api.post('/v3/issuers/invitations/accept', payload);
    return res.data.data;
  },
  requestWalletChallenge: async (issuerId: string, walletAddress: string) => {
    const res = await api.post<{ data: { challenge: string; expiresAt: string; walletAddress: string } }>(
      `/v3/issuers/${issuerId}/wallet/challenge`,
      { walletAddress },
    );
    return res.data.data;
  },
  verifyWallet: async (issuerId: string, walletAddress: string, signature: string) => {
    const res = await api.post(`/v3/issuers/${issuerId}/wallet/verify`, {
      walletAddress,
      signature,
    });
    return res.data.data;
  },
  revokeWallet: async (issuerId: string, reason: string) => {
    const res = await api.post(`/v3/issuers/${issuerId}/wallet/revoke`, { reason });
    return res.data.data;
  },
};

export const batchesV3Service = {
  stats: async () => {
    const res = await api.get<{ data: any }>('/v3/batches/stats');
    return res.data.data;
  },
  list: async (params?: { page?: number; limit?: number; status?: string; search?: string }) => {
    const res = await api.get<{
      data: { items: CredentialBatchSummary[]; total: number; page: number; totalPages: number };
    }>('/v3/batches', { params });
    return res.data.data;
  },
  create: async (payload: {
    name: string;
    credentialTypeId: string;
    templateId: string;
    schemaId?: string;
  }) => {
    const res = await api.post<{ data: CredentialBatchSummary }>('/v3/batches', payload);
    return res.data.data;
  },
  upload: async (batchId: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    const res = await api.post<{
      data: {
        batch: CredentialBatchSummary;
        headers: string[];
        sampleRows: Record<string, string>[];
        totalRows: number;
        schemaFields: any[];
      };
    }>(`/v3/batches/${batchId}/upload`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data;
  },
  validate: async (batchId: string, columnMapping: Record<string, string>) => {
    const res = await api.post<{
      data: { batch: CredentialBatchSummary; items: CredentialBatchItemRecord[] };
    }>(`/v3/batches/${batchId}/validate`, { columnMapping });
    return res.data.data;
  },
  updateItem: async (batchId: string, itemId: string, payload: Record<string, unknown>) => {
    const res = await api.patch<{ data: CredentialBatchItemRecord }>(
      `/v3/batches/${batchId}/items/${itemId}`,
      payload,
    );
    return res.data.data;
  },
  confirm: async (batchId: string) => {
    const res = await api.post(`/v3/batches/${batchId}/confirm`, { confirmed: true });
    return res.data.data;
  },
  detail: async (batchId: string) => {
    const res = await api.get<{
      data: { batch: CredentialBatchSummary; items: CredentialBatchItemRecord[]; attempts: any[] };
    }>(`/v3/batches/${batchId}`);
    return res.data.data;
  },
  progress: async (batchId: string) => {
    const res = await api.get<{ data: CredentialBatchSummary }>(`/v3/batches/${batchId}/progress`);
    return res.data.data;
  },
  retry: async (batchId: string) => {
    const res = await api.post(`/v3/batches/${batchId}/retry`);
    return res.data.data;
  },
  cancel: async (batchId: string) => {
    const res = await api.post(`/v3/batches/${batchId}/cancel`);
    return res.data.data;
  },
  downloadReport: async (batchId: string, format: 'csv' | 'xlsx') => {
    const res = await api.get(`/v3/batches/${batchId}/report`, {
      params: { format },
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const a = document.createElement('a');
    a.href = url;
    a.download = `batch-${batchId}-report.${format}`;
    a.click();
    window.URL.revokeObjectURL(url);
  },
};

