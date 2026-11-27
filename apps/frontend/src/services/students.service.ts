import api from './api';
import type { ApiResponse, CreateStudentRequest, Student } from '@certichain/shared-types';

export interface StudentWithCounts extends Student {
  _count?: { certificates: number };
}

export const studentsService = {
  async create(payload: CreateStudentRequest) {
    const { data } = await api.post<ApiResponse<Student>>('/students', payload);
    return data.data;
  },

  async getAll(search?: string) {
    const { data } = await api.get<ApiResponse<StudentWithCounts[]>>('/students', {
      params: search ? { search } : undefined,
    });
    return data.data;
  },

  async getById(id: string) {
    const { data } = await api.get<ApiResponse<Student>>(`/students/${id}`);
    return data.data;
  },

  async update(
    id: string,
    payload: Partial<Pick<CreateStudentRequest, 'name' | 'department' | 'course' | 'yearOfPassing'>>,
  ) {
    const { data } = await api.patch<ApiResponse<Student>>(`/students/${id}`, payload);
    return data.data;
  },

  async remove(id: string) {
    const { data } = await api.delete<ApiResponse<{ message: string }>>(`/students/${id}`);
    return data.data;
  },
};

