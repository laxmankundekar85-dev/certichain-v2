import api from './api';
import type {
  ApiResponse,
  Certificate,
  CertificateStatus,
  IssueCertificateRequest,
} from '@certichain/shared-types';

export interface IssueCertificateResponse {
  id: string;
  certificateId: string;
  certificateHash: string;
  status: CertificateStatus;
  txStatus: string;
  message: string;
}

export const certificatesService = {
  async issue(payload: IssueCertificateRequest) {
    const { data } = await api.post<ApiResponse<IssueCertificateResponse>>(
      '/certificates',
      payload,
    );
    return data.data;
  },

  async getAll(status?: CertificateStatus) {
    const { data } = await api.get<ApiResponse<Certificate[]>>('/certificates', {
      params: status ? { status } : undefined,
    });
    return data.data;
  },

  async getById(id: string) {
    const { data } = await api.get<ApiResponse<Certificate>>(`/certificates/${id}`);
    return data.data;
  },

  async downloadPdf(id: string, filename: string) {
    const response = await api.get<Blob>(`/certificates/${id}/download`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${filename}.pdf`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },

  async revoke(id: string, reason: string) {
    const { data } = await api.post<
      ApiResponse<{ certificateId: string; status: CertificateStatus; txHash: string; reason: string }>
    >(`/certificates/${id}/revoke`, { reason });
    return data.data;
  },
};

