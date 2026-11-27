import api from './api';
import type {
  ApiResponse,
  CredentialRelationshipItem,
  CredentialSchemaItem,
  CredentialStatusHistoryItem,
  CredentialTemplateItem,
  CredentialTemplateVersionItem,
  CredentialTypeItem,
  SchemaFieldDefinition,
  TemplateLayout,
} from '@certichain/shared-types';

export const v3CredentialsService = {
  // ── Credential Types ──────────────────────────────────────────────
  async getTypes() {
    const { data } = await api.get<ApiResponse<CredentialTypeItem[]>>('/v3/credential-types');
    return data.data;
  },

  async createType(payload: { code: string; name: string; description?: string }) {
    const { data } = await api.post<ApiResponse<CredentialTypeItem>>(
      '/v3/credential-types',
      payload,
    );
    return data.data;
  },

  async toggleTypeActive(id: string, isActive: boolean) {
    const { data } = await api.patch<ApiResponse<CredentialTypeItem>>(
      `/v3/credential-types/${id}`,
      { isActive },
    );
    return data.data;
  },

  // ── Schemas ───────────────────────────────────────────────────────
  async getSchemas() {
    const { data } = await api.get<ApiResponse<CredentialSchemaItem[]>>('/v3/schemas');
    return data.data;
  },

  async createSchema(payload: {
    name: string;
    description?: string;
    credentialTypeId: string;
    fields: SchemaFieldDefinition[];
  }) {
    const { data } = await api.post<ApiResponse<CredentialSchemaItem>>('/v3/schemas', payload);
    return data.data;
  },

  // ── Templates ─────────────────────────────────────────────────────
  async getTemplates() {
    const { data } = await api.get<ApiResponse<CredentialTemplateItem[]>>('/v3/templates');
    return data.data;
  },

  async createTemplate(payload: {
    name: string;
    description?: string;
    credentialTypeId: string;
    schemaId?: string;
    layout?: TemplateLayout;
    primaryColor?: string;
    accentColor?: string;
    footerText?: string;
    dynamicFields?: SchemaFieldDefinition[];
  }) {
    const { data } = await api.post<ApiResponse<CredentialTemplateItem>>('/v3/templates', payload);
    return data.data;
  },

  async updateTemplate(
    id: string,
    payload: {
      name?: string;
      description?: string;
      layout?: TemplateLayout;
      primaryColor?: string;
      accentColor?: string;
      footerText?: string;
      dynamicFields?: SchemaFieldDefinition[];
    },
  ) {
    const { data } = await api.patch<ApiResponse<CredentialTemplateItem>>(
      `/v3/templates/${id}`,
      payload,
    );
    return data.data;
  },

  async publishTemplate(id: string) {
    const { data } = await api.post<ApiResponse<CredentialTemplateItem>>(
      `/v3/templates/${id}/publish`,
    );
    return data.data;
  },

  async duplicateTemplate(id: string) {
    const { data } = await api.post<ApiResponse<CredentialTemplateItem>>(
      `/v3/templates/${id}/duplicate`,
    );
    return data.data;
  },

  async deleteOrArchiveTemplate(id: string) {
    const { data } = await api.delete<ApiResponse<{ action: string }>>(`/v3/templates/${id}`);
    return data.data;
  },

  async getTemplateVersions(id: string) {
    const { data } = await api.get<ApiResponse<CredentialTemplateVersionItem[]>>(
      `/v3/templates/${id}/versions`,
    );
    return data.data;
  },

  async uploadTemplateBranding(id: string, kind: 'logo' | 'signature', file: File) {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post<ApiResponse<{ storageKey: string; kind: string }>>(
      `/v3/templates/${id}/branding?kind=${kind}`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
    return data.data;
  },

  async openTemplatePreviewPdf(id: string) {
    const response = await api.post<Blob>(`/v3/templates/${id}/preview`, undefined, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener,noreferrer');
  },

  // ── V3 Issuance & Lifecycle ───────────────────────────────────────
  async issueV3(payload: {
    studentId: string;
    credentialTypeCode: string;
    courseName: string;
    grade?: string;
    issueDate: string;
    expiresAt?: string;
    templateId?: string;
    schemaId?: string;
    customFields?: Record<string, unknown>;
  }) {
    const { data } = await api.post<
      ApiResponse<{ id: string; certificateId: string; status: string; message: string }>
    >('/v3/credentials/issue', payload);
    return data.data;
  },

  async getLifecycle(id: string) {
    const { data } = await api.get<
      ApiResponse<{
        id: string;
        certificateId: string;
        databaseStatus: string;
        expiresAt?: string | null;
        supersededBy: CredentialRelationshipItem['targetCertificate'][];
        supersedes: CredentialRelationshipItem['sourceCertificate'][];
      }>
    >(`/v3/credentials/${id}/lifecycle`);
    return data.data;
  },

  async getHistory(id: string) {
    const { data } = await api.get<ApiResponse<CredentialStatusHistoryItem[]>>(
      `/v3/credentials/${id}/history`,
    );
    return data.data;
  },

  async suspend(id: string, reason: string) {
    const { data } = await api.post(`/v3/credentials/${id}/suspend`, { reason });
    return data.data;
  },

  async reinstate(id: string, reason: string) {
    const { data } = await api.post(`/v3/credentials/${id}/reinstate`, { reason });
    return data.data;
  },

  async supersede(
    id: string,
    payload: {
      studentId: string;
      credentialTypeCode: string;
      courseName: string;
      grade?: string;
      issueDate: string;
      reason: string;
    },
  ) {
    const { data } = await api.post(`/v3/credentials/${id}/supersede`, payload);
    return data.data;
  },
};

