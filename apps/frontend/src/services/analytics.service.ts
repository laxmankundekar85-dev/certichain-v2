import api from './api';
import type {
  ApiResponse,
  AuditLogEntry,
  InstitutionAnalytics,
  PaginatedResponse,
  SuperAdminAnalytics,
} from '@certichain/shared-types';

export const analyticsService = {
  async getSuperAdmin() {
    const { data } = await api.get<ApiResponse<SuperAdminAnalytics>>('/analytics/super-admin');
    return data.data;
  },

  async getInstitution() {
    const { data } = await api.get<ApiResponse<InstitutionAnalytics>>('/analytics/institution');
    return data.data;
  },

  async getAuditLogs(page = 1, limit = 20) {
    const { data } = await api.get<PaginatedResponse<AuditLogEntry>>('/audit-logs', {
      params: { page, limit },
    });
    return data;
  },

  async getInstitutionAuditLogs(page = 1, limit = 20) {
    const { data } = await api.get<PaginatedResponse<AuditLogEntry>>('/audit-logs/institution', {
      params: { page, limit },
    });
    return data;
  },
};

