import api from './api';
import type {
  ApiResponse,
  ApprovalStatus,
  Institution,
  InstitutionRegistrationRequest,
} from '@certichain/shared-types';

export interface InstitutionWithCounts extends Institution {
  adminMapping?: {
    user: { id: string; name: string; email: string; isActive: boolean };
  };
  _count?: { students: number; certificates: number };
}

export const institutionsService = {
  async register(payload: InstitutionRegistrationRequest) {
    const { data } = await api.post<ApiResponse<{ institution: Institution; message: string }>>(
      '/institutions/register',
      payload,
    );
    return data.data;
  },

  async getAll(status?: ApprovalStatus) {
    const { data } = await api.get<ApiResponse<InstitutionWithCounts[]>>('/institutions', {
      params: status ? { status } : undefined,
    });
    return data.data;
  },

  async getById(id: string) {
    const { data } = await api.get<ApiResponse<InstitutionWithCounts>>(`/institutions/${id}`);
    return data.data;
  },

  async update(id: string, payload: Partial<Pick<Institution, 'address' | 'phone' | 'website' | 'walletAddress'>>) {
    const { data } = await api.patch<ApiResponse<Institution>>(`/institutions/${id}`, payload);
    return data.data;
  },

  async approve(id: string) {
    const { data } = await api.patch<
      ApiResponse<{ institution: Institution; blockchainTxHash: string | null; invitationToken?: string | null }>
    >(`/institutions/${id}/approve`, undefined, { timeout: 120000 });
    return data.data;
  },

  async reject(id: string, reason: string) {
    const { data } = await api.patch<ApiResponse<Institution>>(`/institutions/${id}/reject`, {
      reason,
    });
    return data.data;
  },

  async suspend(id: string) {
    const { data } = await api.patch<ApiResponse<{ institution: Institution; blockchainTxHash: string | null }>>(
      `/institutions/${id}/suspend`,
    );
    return data.data;
  },

  async reactivate(id: string) {
    const { data } = await api.patch<ApiResponse<{ institution: Institution; blockchainTxHash: string | null }>>(
      `/institutions/${id}/reactivate`,
    );
    return data.data;
  },
};

