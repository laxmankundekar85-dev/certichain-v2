import api from './api';
import type {
  ApiResponse,
  VerificationLog,
  VerificationMethod,
  VerificationResponse,
} from '@certichain/shared-types';

export const verificationService = {
  async verifyById(certificateId: string, method: VerificationMethod = 'MANUAL_ID') {
    const { data } = await api.get<ApiResponse<VerificationResponse>>(
      `/verify/${encodeURIComponent(certificateId)}`,
      { params: { method } },
    );
    return data.data;
  },

  async verifyByFile(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post<ApiResponse<VerificationResponse>>('/verify/file', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data.data;
  },

  async getHistory(certificateId: string) {
    const { data } = await api.get<ApiResponse<VerificationLog[]>>(
      `/verify/${encodeURIComponent(certificateId)}/history`,
    );
    return data.data;
  },
};

