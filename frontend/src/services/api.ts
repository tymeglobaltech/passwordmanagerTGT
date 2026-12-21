import axios, { AxiosInstance, AxiosError } from 'axios';
import {
  LoginDto,
  AuthResponse,
  User,
  CreatePasswordDto,
  UpdatePasswordDto,
  PasswordListItem,
  RetrievePasswordResponse,
  PaginatedResponse,
  CreateUserDto,
  UpdateUserDto,
  BulkCreateUserRow,
  BulkCreateUserResult,
  TransferPasswordsResult,
  TransferPreviewItem,
  AdminStats,
  AccessLog,
  AdminAuditLogEntry,
  PasswordGeneratorOptions,
  PasswordGenerationResult,
  Group,
  GroupMember,
  GooglePasswordResetResult,
} from '@passwordpal/shared';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

class ApiService {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor to handle errors
    this.client.interceptors.response.use(
      (response) => response,
      (error: AxiosError) => {
        if (error.response?.status === 401) {
          // Token expired or invalid
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
    );
  }

  // Authentication
  async login(credentials: LoginDto): Promise<AuthResponse> {
    const response = await this.client.post<{ data: AuthResponse }>('/auth/login', credentials);
    return response.data.data;
  }

  async googleLogin(idToken: string): Promise<AuthResponse> {
    const response = await this.client.post<{ data: AuthResponse }>('/auth/google', { idToken });
    return response.data.data;
  }

  async changeExpiredPassword(email: string, currentPassword: string, newPassword: string): Promise<AuthResponse> {
    const response = await this.client.post<{ data: AuthResponse }>('/auth/change-expired-password', {
      email,
      currentPassword,
      newPassword,
    });
    return response.data.data;
  }

  async getCurrentUser(): Promise<User> {
    const response = await this.client.get<{ data: User }>('/auth/me');
    return response.data.data;
  }

  async logout(): Promise<void> {
    await this.client.post('/auth/logout');
  }

  async setPassword(token: string, password: string): Promise<void> {
    await this.client.post('/auth/set-password', { token, password });
  }

  // Password Management
  async generatePassword(options: PasswordGeneratorOptions): Promise<PasswordGenerationResult> {
    const response = await this.client.post<{ data: PasswordGenerationResult }>(
      '/passwords/generate',
      options
    );
    return response.data.data;
  }

  async savePassword(data: CreatePasswordDto): Promise<PasswordListItem> {
    const response = await this.client.post<{ data: PasswordListItem }>('/passwords', data);
    return response.data.data;
  }

  async getAvailableUsers(): Promise<{ id: string; username: string; email: string; full_name?: string }[]> {
    const response = await this.client.get<{ data: { id: string; username: string; email: string; full_name?: string }[] }>('/passwords/available-users');
    return response.data.data;
  }

  async getPasswordViewers(guid: string): Promise<{ users: { id: string; username: string; email: string; full_name?: string }[]; groups: { id: string; name: string }[] }> {
    const response = await this.client.get<{ data: { users: { id: string; username: string; email: string; full_name?: string }[]; groups: { id: string; name: string }[] } }>(`/passwords/${guid}/viewers`);
    return response.data.data;
  }

  async getAvailableGroups(): Promise<{ id: string; name: string }[]> {
    const response = await this.client.get<{ data: { id: string; name: string }[] }>('/passwords/available-groups');
    return response.data.data;
  }

  async retrievePassword(guid: string): Promise<RetrievePasswordResponse> {
    const response = await this.client.get<{ data: RetrievePasswordResponse }>(
      `/passwords/${guid}`
    );
    return response.data.data;
  }

  async listPasswords(page = 1, limit = 20, search = ''): Promise<PaginatedResponse<PasswordListItem>> {
    const response = await this.client.get<{ data: PaginatedResponse<PasswordListItem> }>(
      '/passwords',
      { params: { page, limit, ...(search ? { search } : {}) } }
    );
    return response.data.data;
  }

  async updatePassword(guid: string, data: UpdatePasswordDto): Promise<PasswordListItem> {
    const response = await this.client.put<{ data: PasswordListItem }>(`/passwords/${guid}`, data);
    return response.data.data;
  }

  async deletePassword(guid: string): Promise<void> {
    await this.client.delete(`/passwords/${guid}`);
  }

  async bulkSavePasswords(entries: { title: string; password: string }[]): Promise<{ results: { index: number; title: string; success: boolean; shareable_link?: string; error?: string }[] }> {
    const response = await this.client.post<{ data: { results: any[] } }>('/passwords/bulk', { entries });
    return response.data.data;
  }

  // Admin - User Management
  async getUsers(page = 1, limit = 50): Promise<PaginatedResponse<User>> {
    const response = await this.client.get<{ data: PaginatedResponse<User> }>(
      '/admin/users',
      { params: { page, limit } }
    );
    return response.data.data;
  }

  async createUser(data: CreateUserDto): Promise<User & { warning?: string }> {
    const response = await this.client.post<{ data: User; warning?: string }>('/admin/users', data);
    return { ...response.data.data, warning: response.data.warning };
  }

  async updateUser(id: string, data: UpdateUserDto): Promise<User> {
    const response = await this.client.put<{ data: User }>(`/admin/users/${id}`, data);
    return response.data.data;
  }

  async deleteUser(id: string): Promise<void> {
    await this.client.delete(`/admin/users/${id}`);
  }

  async getTransferPreview(id: string, targetUserId: string): Promise<TransferPreviewItem[]> {
    const response = await this.client.get<{ data: { items: TransferPreviewItem[] } }>(
      `/admin/users/${id}/transfer-preview`,
      { params: { targetUserId } }
    );
    return response.data.data.items;
  }

  async transferPasswords(id: string, targetUserId: string, passwordIds?: string[], groupId?: string): Promise<TransferPasswordsResult> {
    const response = await this.client.put<{ data: TransferPasswordsResult }>(
      `/admin/users/${id}/transfer-passwords`,
      { targetUserId, passwordIds, groupId }
    );
    return response.data.data;
  }

  async bulkCreateUsers(entries: BulkCreateUserRow[]): Promise<{ results: BulkCreateUserResult[] }> {
    const response = await this.client.post<{ data: { results: BulkCreateUserResult[] } }>('/admin/users/bulk', { entries });
    return response.data.data;
  }

  async resetGoogleWorkspacePassword(email: string, currentPassword: string): Promise<GooglePasswordResetResult> {
    const response = await this.client.post<{ data: GooglePasswordResetResult }>(
      '/admin/google/reset-password',
      { email, currentPassword }
    );
    return response.data.data;
  }

  // Admin - Group Management
  async getGroups(): Promise<Group[]> {
    const response = await this.client.get<{ data: Group[] }>('/admin/groups');
    return response.data.data;
  }

  async createGroup(name: string): Promise<Group> {
    const response = await this.client.post<{ data: Group }>('/admin/groups', { name });
    return response.data.data;
  }

  async deleteGroup(id: string): Promise<void> {
    await this.client.delete(`/admin/groups/${id}`);
  }

  async getGroupMembers(id: string): Promise<GroupMember[]> {
    const response = await this.client.get<{ data: GroupMember[] }>(`/admin/groups/${id}/members`);
    return response.data.data;
  }

  async addGroupMember(id: string, userId: string): Promise<void> {
    await this.client.post(`/admin/groups/${id}/members`, { userId });
  }

  async removeGroupMember(id: string, userId: string): Promise<void> {
    await this.client.delete(`/admin/groups/${id}/members/${userId}`);
  }

  // Admin - Logs and Stats
  async getAccessLogs(params?: {
    page?: number;
    limit?: number;
    passwordId?: string;
    userId?: string;
  }): Promise<PaginatedResponse<AccessLog>> {
    const response = await this.client.get<{ data: PaginatedResponse<AccessLog> }>(
      '/admin/logs',
      { params }
    );
    return response.data.data;
  }

  async getStatistics(): Promise<AdminStats> {
    const response = await this.client.get<{ data: AdminStats }>('/admin/stats');
    return response.data.data;
  }

  async getAdminAuditLog(params?: {
    page?: number;
    limit?: number;
    actorId?: string;
    targetUserId?: string;
    action?: string;
  }): Promise<PaginatedResponse<AdminAuditLogEntry>> {
    const response = await this.client.get<{ data: PaginatedResponse<AdminAuditLogEntry> }>(
      '/admin/audit-log',
      { params }
    );
    return response.data.data;
  }
}

export const api = new ApiService();
