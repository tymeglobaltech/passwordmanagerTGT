// User Types
export type UserRole = 'admin' | 'user' | 'external';
export type AuthProvider = 'local' | 'google' | 'both';

export interface User {
  id: string;
  username: string;
  full_name?: string;
  email: string;
  role: UserRole;
  auth_provider: AuthProvider;
  is_active: boolean;
  created_by?: string;
  created_at: Date;
  updated_at: Date;
  last_login?: Date;
}

export interface CreateUserDto {
  username: string;
  full_name?: string;
  email: string;
  password?: string;
  role: UserRole;
  auth_provider?: AuthProvider;
}

export interface UpdateUserDto {
  username?: string;
  full_name?: string;
  email?: string;
  password?: string;
  role?: UserRole;
  is_active?: boolean;
}

export interface BulkCreateUserRow {
  username: string;
  full_name?: string;
  email: string;
  password?: string;
  role?: UserRole;
  auth_provider?: AuthProvider;
}

export interface BulkCreateUserResult {
  index: number;
  username: string;
  email: string;
  success: boolean;
  id?: string;
  error?: string;
}

export interface TransferPasswordsResult {
  transferred: number;
  fromUser: string;
  toUser: string;
  sharedWithGroup?: string;
}

// Group Types
export interface Group {
  id: string;
  name: string;
  created_by?: string;
  created_at: Date;
  updated_at: Date;
  member_count?: number;
}

export interface CreateGroupDto {
  name: string;
}

export interface GroupMember {
  id: string;
  username: string;
  email: string;
  full_name?: string;
}

export interface TransferPreviewItem {
  id: string;
  guid: string;
  title?: string;
  updated_at: Date;
  duplicate: boolean;
  duplicateReason?: 'target' | 'source';
}

export interface LoginDto {
  email: string;
  password: string;
}

export interface GoogleLoginDto {
  idToken: string;
}

export interface AuthResponse {
  token: string;
  user: Omit<User, 'password_hash'>;
}

// Password Types
export interface Password {
  id: string;
  guid: string;
  title?: string;
  created_by: string;
  expires_at?: Date;
  max_access_count?: number;
  current_access_count: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface CreatePasswordDto {
  password: string;
  title?: string;
  expires_at?: Date;
  max_access_count?: number;
  is_secured?: boolean;
  secured_user_ids?: string[];
  group_ids?: string[];
}

export interface RetrievePasswordResponse {
  password: string;
  title?: string;
  created_at: Date;
  expires_at?: Date;
  max_access_count?: number;
  current_access_count: number;
  remaining_accesses?: number;
}

export interface PasswordListItem {
  id: string;
  guid: string;
  title?: string;
  created_at: Date;
  updated_at: Date;
  expires_at?: Date;
  max_access_count?: number;
  current_access_count: number;
  is_active: boolean;
  is_secured: boolean;
  created_by: string;
  shareable_link: string;
}

export interface UpdatePasswordDto {
  title?: string;
  password?: string;
  is_secured?: boolean;
  secured_user_ids?: string[];
  group_ids?: string[];
}

// Access Log Types
export type AccessType = 'view' | 'create' | 'delete' | 'update';

export interface AccessLog {
  id: string;
  password_id: string;
  accessed_by?: string;
  ip_address: string;
  user_agent: string;
  access_type: AccessType;
  success: boolean;
  created_at: Date;
}

// Admin Audit Log Types (account-management actions, distinct from password access)
export type AdminAuditAction =
  | 'user_created'
  | 'user_deleted'
  | 'role_changed'
  | 'status_changed'
  | 'user_updated'
  | 'passwords_transferred'
  | 'google_password_reset';

// Google Workspace password reset result. The password is present exactly
// once - this response - and the server retains no copy of it.
export interface GooglePasswordResetResult {
  email: string;
  full_name: string;
  password: string;
  change_password_at_next_login: boolean;
}

export interface AdminAuditLogEntry {
  id: string;
  actor_id?: string;
  actor_username?: string;
  action: AdminAuditAction;
  target_user_id?: string;
  target_username?: string;
  details: Record<string, any> | null;
  ip_address: string;
  user_agent: string;
  created_at: Date;
}

// Password Generation Types
export interface PasswordGeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export type PasswordStrength = 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordGenerationResult {
  password: string;
  strength: PasswordStrength;
}

// Admin Statistics Types
export interface AdminStats {
  total_users: number;
  active_users: number;
  total_passwords: number;
  active_passwords: number;
  total_accesses: number;
  accesses_today: number;
  accesses_this_week: number;
  accesses_this_month: number;
}

// API Response Types
export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
