import api from './api';

export const vcV3Service = {
  issueVc: async (certificateId: string) => {
    const res = await api.get<{ data: Record<string, unknown> }>(`/v3/vc/${certificateId}`);
    return res.data.data;
  },
  verifyVc: async (credential: Record<string, unknown>) => {
    const res = await api.post<{ data: any }>('/v3/vc/verify', { credential });
    return res.data.data;
  },
  createSdShare: async (payload: {
    certificateId: string;
    disclosedFields: string[];
    expiresInHours?: number;
    recipientEmail?: string;
  }) => {
    const res = await api.post<{
      data: {
        shareId: string;
        shareToken: string;
        shareUrl: string;
        sdJwtPresentation: string;
        disclosedFields: string[];
        expiresAt: string;
      };
    }>('/v3/vc/sd-jwt/share', payload);
    return res.data.data;
  },
  verifySdJwt: async (presentation: string) => {
    const res = await api.post<{ data: any }>('/v3/vc/sd-jwt/verify', { presentation });
    return res.data.data;
  },
  listMyShares: async () => {
    const res = await api.get<{ data: any[] }>('/v3/vc/shares/my');
    return res.data.data;
  },
  revokeShare: async (id: string) => {
    const res = await api.post(`/v3/vc/shares/${id}/revoke`);
    return res.data.data;
  },
  resolveShare: async (token: string) => {
    const res = await api.get<{ data: any }>(`/v3/vc/share/${token}`);
    return res.data.data;
  },
};

export const employerV3Service = {
  requestConsent: async (payload: {
    certificateId: string;
    requestedFields: string[];
    employerOrg?: string;
    reason?: string;
  }) => {
    const res = await api.post('/v3/employer/consent/request', payload);
    return res.data.data;
  },
  listStudentRequests: async () => {
    const res = await api.get<{ data: any[] }>('/v3/employer/consent/student');
    return res.data.data;
  },
  respondConsent: async (
    id: string,
    decision: 'APPROVED' | 'DENIED',
    disclosedFields?: string[],
  ) => {
    const res = await api.post(`/v3/employer/consent/${id}/respond`, {
      decision,
      disclosedFields,
    });
    return res.data.data;
  },
  listEmployerRequests: async () => {
    const res = await api.get<{ data: any[] }>('/v3/employer/consent/requests');
    return res.data.data;
  },
  logHistory: async (payload: {
    certificateId: string;
    verificationMode: 'STANDARD' | 'W3C_VC' | 'SD_JWT' | 'MERKLE';
    result: string;
  }) => {
    const res = await api.post('/v3/employer/history', payload);
    return res.data.data;
  },
  getHistory: async () => {
    const res = await api.get<{ data: any[] }>('/v3/employer/history');
    return res.data.data;
  },
};

export const observabilityV3Service = {
  getSummary: async () => {
    const res = await api.get<{ data: any }>('/v3/observability/summary');
    return res.data.data;
  },
  getIntelligence: async () => {
    const res = await api.get<{ data: any }>('/analytics/v3-intelligence');
    return res.data.data;
  },
};

