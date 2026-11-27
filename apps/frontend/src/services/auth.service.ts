import api from './api';
import type { AuthUser, LoginRequest, LoginResponse } from '@certichain/shared-types';

export const authService = {
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    const { data } = await api.post<{ success: boolean; data: LoginResponse }>('/auth/login', credentials);
    // Store access token
    localStorage.setItem('access_token', data.data.accessToken);
    return data.data;
  },

  async getMe(): Promise<AuthUser> {
    const { data } = await api.get<{ success: boolean; data: AuthUser }>('/auth/me');
    return data.data;
  },

  async logout(): Promise<void> {
    await api.post('/auth/logout');
    localStorage.removeItem('access_token');
  },

  async refresh(): Promise<{ accessToken: string }> {
    const { data } = await api.post<{ success: boolean; data: { accessToken: string } }>('/auth/refresh');
    return data.data;
  },
};

