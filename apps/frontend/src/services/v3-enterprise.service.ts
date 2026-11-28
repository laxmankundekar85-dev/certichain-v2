import api from './api';

export const v3EnterpriseService = {
  // ── Notifications ─────────────────────────────────────────────────
  listNotifications: async (unreadOnly = false) => {
    const { data } = await api.get('/notifications', { params: { unreadOnly } });
    return data.data as {
      items: Array<{
        id: string;
        title: string;
        message: string;
        category: string;
        link?: string | null;
        readAt?: string | null;
        createdAt: string;
      }>;
      unreadCount: number;
    };
  },
  markNotificationRead: async (id: string) => {
    const { data } = await api.patch(`/notifications/${id}/read`);
    return data.data;
  },
  markAllNotificationsRead: async () => {
    const { data } = await api.post('/notifications/read-all');
    return data.data;
  },

  // ── Student Portal ────────────────────────────────────────────────
  getStudentPortfolio: async () => {
    const { data } = await api.get('/v3/student/portfolio');
    return data.data;
  },
  createPortfolioShare: async (payload: {
    title?: string;
    includeProfile?: boolean;
    includeSkills?: boolean;
    certificateIds: string[];
    expiresInHours?: number;
  }) => {
    const { data } = await api.post('/v3/student/portfolio/share', payload);
    return data.data;
  },
  listPortfolioShares: async () => {
    const { data } = await api.get('/v3/student/portfolio/shares');
    return data.data;
  },
  revokePortfolioShare: async (id: string) => {
    const { data } = await api.post(`/v3/student/portfolio/shares/${id}/revoke`);
    return data.data;
  },
  viewPublicPortfolio: async (token: string) => {
    const { data } = await api.get(`/v3/student/portfolio/public/${token}`);
    return data.data;
  },
  createCorrectionRequest: async (payload: {
    certificateId: string;
    fieldName: string;
    currentValue: string;
    requestedValue: string;
    reason: string;
  }) => {
    const { data } = await api.post('/v3/student/correction-requests', payload);
    return data.data;
  },
  listStudentCorrectionRequests: async () => {
    const { data } = await api.get('/v3/student/correction-requests');
    return data.data;
  },
  getStudentActivity: async () => {
    const { data } = await api.get('/v3/student/activity');
    return data.data;
  },

  // ── Institution Portal ────────────────────────────────────────────
  listInstitutionCorrections: async () => {
    const { data } = await api.get('/v3/institution/correction-requests');
    return data.data;
  },
  reviewCorrection: async (id: string, decision: 'APPROVED' | 'REJECTED', reviewerNotes?: string) => {
    const { data } = await api.post(`/v3/institution/correction-requests/${id}/review`, {
      decision,
      reviewerNotes,
    });
    return data.data;
  },
  listDepartments: async () => {
    const { data } = await api.get('/v3/institution/departments');
    return data.data;
  },
  createDepartment: async (payload: { name: string; code: string; headName?: string }) => {
    const { data } = await api.post('/v3/institution/departments', payload);
    return data.data;
  },
  updateDepartment: async (id: string, payload: Record<string, unknown>) => {
    const { data } = await api.patch(`/v3/institution/departments/${id}`, payload);
    return data.data;
  },
  deleteDepartment: async (id: string) => {
    const { data } = await api.delete(`/v3/institution/departments/${id}`);
    return data.data;
  },
  listPrograms: async () => {
    const { data } = await api.get('/v3/institution/programs');
    return data.data;
  },
  createProgram: async (payload: {
    departmentId: string;
    name: string;
    code: string;
    degreeLevel?: string;
    durationYears?: number;
  }) => {
    const { data } = await api.post('/v3/institution/programs', payload);
    return data.data;
  },
  listAcademicYears: async () => {
    const { data } = await api.get('/v3/institution/academic-years');
    return data.data;
  },
  createAcademicYear: async (payload: {
    label: string;
    startDate: string;
    endDate: string;
    isCurrent?: boolean;
  }) => {
    const { data } = await api.post('/v3/institution/academic-years', payload);
    return data.data;
  },
  listApprovals: async (status?: string) => {
    const { data } = await api.get('/v3/institution/approvals', { params: { status } });
    return data.data;
  },
  createApproval: async (payload: {
    requestType: string;
    targetId?: string;
    title: string;
    payload: Record<string, unknown>;
  }) => {
    const { data } = await api.post('/v3/institution/approvals', payload);
    return data.data;
  },
  coordinatorReviewApproval: async (id: string, decision: 'APPROVE' | 'REJECT', notes?: string) => {
    const { data } = await api.post(`/v3/institution/approvals/${id}/coordinator-review`, {
      decision,
      notes,
    });
    return data.data;
  },
  adminReviewApproval: async (id: string, decision: 'APPROVE' | 'REJECT', notes?: string) => {
    const { data } = await api.post(`/v3/institution/approvals/${id}/admin-review`, {
      decision,
      notes,
    });
    return data.data;
  },
  listApiKeys: async () => {
    const { data } = await api.get('/v3/institution/integrations/api-keys');
    return data.data;
  },
  createApiKey: async (payload: { name: string; scopes?: string[]; rateLimitPerMin?: number }) => {
    const { data } = await api.post('/v3/institution/integrations/api-keys', payload);
    return data.data;
  },
  revokeApiKey: async (id: string) => {
    const { data } = await api.delete(`/v3/institution/integrations/api-keys/${id}`);
    return data.data;
  },
  listWebhooks: async () => {
    const { data } = await api.get('/v3/institution/integrations/webhooks');
    return data.data;
  },
  createWebhook: async (payload: { url: string; events: string[] }) => {
    const { data } = await api.post('/v3/institution/integrations/webhooks', payload);
    return data.data;
  },
  testWebhook: async (id: string) => {
    const { data } = await api.post(`/v3/institution/integrations/webhooks/${id}/test`);
    return data.data;
  },

  // ── Super Admin Portal ────────────────────────────────────────────
  adminCreateInstitution: async (payload: Record<string, unknown>) => {
    const { data } = await api.post('/institutions/admin-create', payload);
    return data.data;
  },
  getInstitutionDetails: async (id: string) => {
    const { data } = await api.get(`/institutions/${id}/details`);
    return data.data;
  },
  acceptInstitutionInvitation: async (token: string, password: string) => {
    const { data } = await api.post('/institutions/invitations/accept', { token, password });
    return data.data;
  },
  approveInstitutionV3OnChain: async (id: string) => {
    const { data } = await api.post(`/v3/blockchain/institutions/${id}/approve`, undefined, {
      timeout: 120000,
    });
    return data.data;
  },
  runFraudScan: async () => {
    const { data } = await api.post('/v3/fraud-alerts/scan');
    return data.data;
  },
  listFraudAlerts: async (status?: string) => {
    const { data } = await api.get('/v3/fraud-alerts', { params: { status } });
    return data.data;
  },
  reviewFraudAlert: async (id: string, status: string, reviewNotes?: string) => {
    const { data } = await api.post(`/v3/fraud-alerts/${id}/review`, { status, reviewNotes });
    return data.data;
  },
  getSystemHealth: async () => {
    const { data } = await api.get('/v3/system-health');
    return data.data;
  },
  getReconciliationReport: async () => {
    const { data } = await api.get('/v3/blockchain/reconciliation/report');
    return data.data;
  },
};
