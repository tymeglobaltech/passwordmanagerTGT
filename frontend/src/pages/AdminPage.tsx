import React, { useState, useEffect } from 'react';
import { Layout } from '../components/layout/Layout';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Modal } from '../components/common/Modal';
import { ImportUsersModal } from '../components/admin/ImportUsersModal';
import { CopyButton } from '../components/password/CopyButton';
import { api } from '../services/api';
import { User, CreateUserDto, UpdateUserDto, AdminStats, AccessLog, AdminAuditLogEntry, AuthProvider, TransferPreviewItem, Group, GroupMember, GooglePasswordResetResult } from '@passwordpal/shared';
import toast from 'react-hot-toast';

const UsersIcon = () => (
  <svg className="w-7 h-7 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
  </svg>
);

const KeyIcon = () => (
  <svg className="w-7 h-7 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
  </svg>
);

const EyeIcon = () => (
  <svg className="w-7 h-7 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
  </svg>
);

const ChartIcon = () => (
  <svg className="w-7 h-7 text-primary-600 dark:text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const CheckIcon = () => (
  <svg className="w-4 h-4 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
  </svg>
);

const XIcon = () => (
  <svg className="w-4 h-4 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);

// The only domain whose Google Workspace accounts this app is allowed to
// touch. Mirrors the server's ALLOWED_SSO_DOMAIN check (admin.controller.ts /
// googleDirectory.service.ts) so the UI doesn't offer an action the backend
// would just reject - but the server remains the actual authority; this is
// a UX convenience, not the enforcement point.
const TYMEGLOBAL_DOMAIN = 'tymeglobal.com';

const isTymeglobalEmail = (email: string): boolean =>
  email.toLowerCase().endsWith(`@${TYMEGLOBAL_DOMAIN}`);

export const AdminPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'users' | 'groups' | 'logs' | 'activity' | 'stats'>('stats');

  const tabLabels: Record<typeof activeTab, string> = {
    stats: 'Statistics',
    users: 'Users',
    groups: 'Groups',
    logs: 'Password Logs',
    activity: 'Admin Activity',
  };

  return (
    <Layout maxWidthClassName="max-w-[1600px]">
      <div>
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-8">Admin Panel</h1>

        {/* Tabs */}
        <div className="flex space-x-1 bg-gray-100 dark:bg-gray-800 rounded-full p-1 mb-8 max-w-xl overflow-x-auto">
          {(['stats', 'users', 'groups', 'logs', 'activity'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2 px-4 text-sm font-medium rounded-full transition-all duration-200 whitespace-nowrap ${
                activeTab === tab
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'
              }`}
            >
              {tabLabels[tab]}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        {activeTab === 'stats' && <StatsTab />}
        {activeTab === 'users' && <UsersTab />}
        {activeTab === 'groups' && <GroupsTab />}
        {activeTab === 'logs' && <LogsTab />}
        {activeTab === 'activity' && <ActivityTab />}
      </div>
    </Layout>
  );
};

const StatsTab: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const data = await api.getStatistics();
      setStats(data);
    } catch (error) {
      toast.error('Failed to load statistics');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <Card>
        <div className="text-center">
          <div className="flex justify-center mb-3">
            <UsersIcon />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">{stats?.total_users}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Total Users</div>
          <div className="text-xs text-green-600 dark:text-green-400 mt-1">
            {stats?.active_users} active
          </div>
        </div>
      </Card>

      <Card>
        <div className="text-center">
          <div className="flex justify-center mb-3">
            <KeyIcon />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">{stats?.total_passwords}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Total Passwords</div>
          <div className="text-xs text-green-600 dark:text-green-400 mt-1">
            {stats?.active_passwords} active
          </div>
        </div>
      </Card>

      <Card>
        <div className="text-center">
          <div className="flex justify-center mb-3">
            <EyeIcon />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">{stats?.total_accesses}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">Total Accesses</div>
          <div className="text-xs text-primary-600 dark:text-primary-400 mt-1">
            {stats?.accesses_today} today
          </div>
        </div>
      </Card>

      <Card>
        <div className="text-center">
          <div className="flex justify-center mb-3">
            <ChartIcon />
          </div>
          <div className="text-3xl font-bold text-gray-900 dark:text-white">{stats?.accesses_this_week}</div>
          <div className="text-sm text-gray-500 dark:text-gray-400">This Week</div>
          <div className="text-xs text-primary-600 dark:text-primary-400 mt-1">
            {stats?.accesses_this_month} this month
          </div>
        </div>
      </Card>
    </div>
  );
};

const UsersTab: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [createLoading, setCreateLoading] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [editLoading, setEditLoading] = useState(false);
  const [editFormData, setEditFormData] = useState<UpdateUserDto>({});
  const [transferringUser, setTransferringUser] = useState<User | null>(null);
  const [transferTargetId, setTransferTargetId] = useState('');
  const [transferTargetSearch, setTransferTargetSearch] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferPreview, setTransferPreview] = useState<TransferPreviewItem[]>([]);
  const [transferPreviewLoading, setTransferPreviewLoading] = useState(false);
  const [transferSelectedIds, setTransferSelectedIds] = useState<Set<string>>(new Set());
  const [transferGroups, setTransferGroups] = useState<Group[]>([]);
  const [transferGroupId, setTransferGroupId] = useState('');
  const [resettingGoogleUser, setResettingGoogleUser] = useState<User | null>(null);
  const [googleResetConfirmPassword, setGoogleResetConfirmPassword] = useState('');
  const [googleResetLoading, setGoogleResetLoading] = useState(false);
  const [googleResetResult, setGoogleResetResult] = useState<GooglePasswordResetResult | null>(null);
  const [formData, setFormData] = useState<CreateUserDto>({
    username: '',
    full_name: '',
    email: '',
    password: '',
    role: 'user',
    auth_provider: 'google',
  });

  const filteredUsers = searchQuery.trim()
    ? users.filter((u) => {
        const q = searchQuery.toLowerCase();
        return (
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.full_name?.toLowerCase().includes(q) ?? false)
        );
      })
    : users;

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const response = await api.getUsers(1, 1000);
      setUsers(response.data);
    } catch (error) {
      toast.error('Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateLoading(true);

    try {
      const payload = { ...formData };
      if (!payload.password) delete payload.password;
      const createdUser = await api.createUser(payload);
      if (createdUser.warning) {
        toast.error(createdUser.warning);
      } else {
        toast.success('User created successfully');
      }
      setShowCreateModal(false);
      setFormData({ username: '', full_name: '', email: '', password: '', role: 'user', auth_provider: 'local' });
      fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to create user');
    } finally {
      setCreateLoading(false);
    }
  };

  const handleEditUser = (user: User) => {
    setEditingUser(user);
    setEditFormData({ username: user.username, full_name: user.full_name || '', email: user.email, role: user.role, is_active: user.is_active });
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditLoading(true);
    try {
      // An empty string is still "present" (!== undefined), so without this
      // check a blank password field would hash '' and overwrite the user's
      // real password instead of leaving it untouched.
      const payload = { ...editFormData };
      if (!payload.password) delete payload.password;
      await api.updateUser(editingUser.id, payload);
      toast.success('User updated successfully');
      setEditingUser(null);
      fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to update user');
    } finally {
      setEditLoading(false);
    }
  };

  const handleToggleActive = async (user: User) => {
    try {
      await api.updateUser(user.id, { is_active: !user.is_active });
      toast.success(`User ${user.is_active ? 'deactivated' : 'activated'} successfully`);
      fetchUsers();
    } catch (error) {
      toast.error('Failed to update user');
    }
  };

  const handleDeleteUser = async (user: User) => {
    if (
      !confirm(
        `Are you sure you want to delete user "${user.username}"?\n\n` +
          `This permanently deletes every password they own. If they still own passwords you want to keep, ` +
          `use "Transfer Passwords" to move them to another user first.`
      )
    ) {
      return;
    }

    try {
      await api.deleteUser(user.id);
      toast.success('User deleted successfully');
      fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to delete user');
    }
  };

  const handleOpenTransfer = (user: User) => {
    setTransferringUser(user);
    setTransferTargetId('');
    setTransferTargetSearch('');
    setTransferPreview([]);
    setTransferSelectedIds(new Set());
    setTransferGroupId('');
    if (transferGroups.length === 0) {
      api.getGroups().then(setTransferGroups).catch(() => toast.error('Failed to load groups'));
    }
  };

  const handleSelectTransferTarget = async (targetId: string) => {
    setTransferTargetId(targetId);
    setTransferPreview([]);
    setTransferSelectedIds(new Set());
    if (!targetId || !transferringUser) return;

    setTransferPreviewLoading(true);
    try {
      const items = await api.getTransferPreview(transferringUser.id, targetId);
      setTransferPreview(items);
      setTransferSelectedIds(new Set(items.map((i) => i.id)));
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to load passwords for transfer');
    } finally {
      setTransferPreviewLoading(false);
    }
  };

  const toggleTransferSelected = (id: string) => {
    setTransferSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTransferSelectAll = () => {
    setTransferSelectedIds((prev) =>
      prev.size === transferPreview.length ? new Set() : new Set(transferPreview.map((i) => i.id))
    );
  };

  const handleTransferPasswords = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferringUser || !transferTargetId) return;
    setTransferLoading(true);
    try {
      const result = await api.transferPasswords(
        transferringUser.id,
        transferTargetId,
        Array.from(transferSelectedIds),
        transferGroupId || undefined
      );
      const sharedSuffix = result.sharedWithGroup ? ` and shared with "${result.sharedWithGroup}"` : '';
      toast.success(
        result.transferred > 0
          ? `Transferred ${result.transferred} password${result.transferred !== 1 ? 's' : ''} from ${result.fromUser} to ${result.toUser}${sharedSuffix}`
          : `No passwords were transferred from ${result.fromUser}`
      );
      setTransferringUser(null);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to transfer passwords');
    } finally {
      setTransferLoading(false);
    }
  };

  const handleOpenGoogleReset = (user: User) => {
    setResettingGoogleUser(user);
    setGoogleResetConfirmPassword('');
    setGoogleResetResult(null);
  };

  const handleCloseGoogleReset = () => {
    setResettingGoogleUser(null);
    setGoogleResetConfirmPassword('');
    setGoogleResetResult(null);
  };

  const handleConfirmGoogleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingGoogleUser) return;
    setGoogleResetLoading(true);
    try {
      const result = await api.resetGoogleWorkspacePassword(
        resettingGoogleUser.email,
        googleResetConfirmPassword
      );
      setGoogleResetResult(result);
      setGoogleResetConfirmPassword('');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to reset Google password');
    } finally {
      setGoogleResetLoading(false);
    }
  };

  const transferTargetOptions = users
    .filter((u) => u.id !== transferringUser?.id)
    .filter((u) => {
      if (u.id === transferTargetId) return true;
      const q = transferTargetSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        (u.full_name || '').toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => (a.full_name || a.username).localeCompare(b.full_name || b.username));

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
        <Button onClick={() => setShowCreateModal(true)}>
          + Create User
        </Button>
        <Button variant="secondary" onClick={() => setShowImportModal(true)}>
          Import CSV
        </Button>
        <div className="flex-1 relative">
          <input
            type="text"
            placeholder="Search by username, email, or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 pl-9 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm"
          />
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
          </svg>
        </div>
        <span className="text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
          {searchQuery.trim() ? `${filteredUsers.length} of ${users.length}` : `${users.length}`} user{users.length !== 1 ? 's' : ''}
        </span>
      </div>

      <Card padding={false}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase w-40">
                  Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase w-48">
                  Email
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Role
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Auth
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Last Login
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                    No users match your search.
                  </td>
                </tr>
              )}
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
                  <td className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-white w-40">
                    <div className="truncate max-w-[160px]" title={user.full_name || user.username}>{user.full_name || user.username}</div>
                  </td>
                  <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400 w-48">
                    <div className="truncate max-w-[192px]" title={user.email}>{user.email}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        user.role === 'admin'
                          ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300'
                          : user.role === 'external'
                          ? 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300'
                          : 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                      }`}
                    >
                      {user.role}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        user.auth_provider === 'google'
                          ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                          : user.auth_provider === 'both'
                          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {user.auth_provider || 'local'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        user.is_active
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400'
                      }`}
                    >
                      {user.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {user.last_login
                      ? new Date(user.last_login).toLocaleDateString()
                      : 'Never'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm space-x-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleEditUser(user)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleToggleActive(user)}
                    >
                      {user.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenTransfer(user)}
                    >
                      Transfer
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!isTymeglobalEmail(user.email)}
                      title={
                        isTymeglobalEmail(user.email)
                          ? undefined
                          : `Only @${TYMEGLOBAL_DOMAIN} Google Workspace accounts can be reset here`
                      }
                      onClick={() => handleOpenGoogleReset(user)}
                    >
                      Reset Google PW
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => handleDeleteUser(user)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Edit User Modal */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title={`Edit User: ${editingUser?.username}`}
      >
        <form onSubmit={handleUpdateUser} className="space-y-4">
          <Input
            label="Full Name"
            value={editFormData.full_name || ''}
            onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
          />
          <Input
            label="Username"
            value={editFormData.username || ''}
            onChange={(e) => setEditFormData({ ...editFormData, username: e.target.value })}
            required
          />
          <Input
            label="Email"
            type="email"
            value={editFormData.email || ''}
            onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
            required
          />
          <Input
            label="Password"
            type="password"
            value={editFormData.password || ''}
            onChange={(e) => setEditFormData({ ...editFormData, password: e.target.value })}
            placeholder="Leave blank to keep current password"
            helperText="Only needed to change it, or to set one for a Google-SSO-only account -- e.g. to use step-up actions like Reset Google PW, which confirm against a local password."
            autoComplete="new-password"
          />
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Role
            </label>
            <select
              value={editFormData.role || 'user'}
              onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value as any })}
              className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="external">External</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Status
            </label>
            <select
              value={editFormData.is_active ? 'active' : 'inactive'}
              onChange={(e) => setEditFormData({ ...editFormData, is_active: e.target.value === 'active' })}
              className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
          <div className="flex space-x-2">
            <Button type="submit" fullWidth loading={editLoading}>
              Save Changes
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => setEditingUser(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Transfer Passwords Modal */}
      <Modal
        isOpen={!!transferringUser}
        onClose={() => setTransferringUser(null)}
        title={`Transfer Passwords: ${transferringUser?.username}`}
        size="lg"
      >
        <form onSubmit={handleTransferPasswords} className="space-y-4">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Move passwords owned by <strong>{transferringUser?.full_name || transferringUser?.username}</strong>{' '}
            to another user. The passwords will then appear on that user&apos;s dashboard instead. Use this before
            deleting an offboarded user, since deleting a user permanently deletes any passwords they still own.
          </p>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Transfer to
            </label>
            <input
              type="text"
              placeholder="Search users by name, username, or email..."
              value={transferTargetSearch}
              onChange={(e) => setTransferTargetSearch(e.target.value)}
              className="w-full mb-2 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
            />
            <select
              value={transferTargetId}
              onChange={(e) => handleSelectTransferTarget(e.target.value)}
              className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
              required
              size={transferTargetSearch.trim() ? Math.min(6, Math.max(2, transferTargetOptions.length)) : undefined}
            >
              <option value="" disabled>
                Select a user... ({transferTargetOptions.length} match{transferTargetOptions.length !== 1 ? 'es' : ''})
              </option>
              {transferTargetOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name || u.username} ({u.email})
                </option>
              ))}
            </select>
          </div>

          {transferTargetId && (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                  Passwords to transfer
                </label>
                {transferPreview.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleTransferSelectAll}
                    className="text-xs font-medium text-primary-600 dark:text-primary-400 hover:underline"
                  >
                    {transferSelectedIds.size === transferPreview.length ? 'Deselect all' : 'Select all'}
                  </button>
                )}
              </div>

              {transferPreviewLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-6 w-6 border-2 border-primary-600 border-t-transparent"></div>
                </div>
              ) : transferPreview.length === 0 ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 py-2">
                  This user has no passwords to transfer.
                </p>
              ) : (
                <div className="max-h-64 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
                  {transferPreview.some((i) => i.duplicate) && (
                    <div className="px-3 py-2 bg-amber-50 dark:bg-amber-900/20 text-xs text-amber-700 dark:text-amber-300">
                      Items flagged below have the same title and password as another entry. Review them --
                      uncheck any true duplicates you don&apos;t want migrated.
                    </div>
                  )}
                  {transferPreview.map((item) => (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 px-3 py-2 text-sm cursor-pointer ${
                        item.duplicate ? 'bg-amber-50/60 dark:bg-amber-900/10' : ''
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={transferSelectedIds.has(item.id)}
                        onChange={() => toggleTransferSelected(item.id)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="flex-1 min-w-0">
                        <span className="block text-gray-900 dark:text-gray-100 truncate">
                          {item.title || 'Untitled'}
                        </span>
                        {item.duplicate && (
                          <span className="block text-xs text-amber-600 dark:text-amber-400">
                            Possible duplicate --{' '}
                            {item.duplicateReason === 'target'
                              ? 'matches a password the target user already has'
                              : 'matches another password in this transfer'}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {transferTargetId && (
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                Share with group (optional)
              </label>
              <select
                value={transferGroupId}
                onChange={(e) => setTransferGroupId(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
              >
                <option value="">Don&apos;t share -- just transfer ownership</option>
                {transferGroups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                The transferred passwords will be flagged secured and made visible to every member of this group, in
                addition to {transferTargetOptions.find((u) => u.id === transferTargetId)?.username || 'the target user'}.
              </p>
            </div>
          )}

          <div className="flex space-x-2">
            <Button
              type="submit"
              fullWidth
              loading={transferLoading}
              disabled={!transferTargetId || transferPreviewLoading}
            >
              Transfer {transferSelectedIds.size > 0 ? `${transferSelectedIds.size} ` : ''}Password
              {transferSelectedIds.size !== 1 ? 's' : ''}
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => setTransferringUser(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Google Workspace Password Modal */}
      <Modal
        isOpen={!!resettingGoogleUser}
        onClose={handleCloseGoogleReset}
        title={googleResetResult ? 'Google Password Reset' : `Reset Google Password: ${resettingGoogleUser?.username}`}
      >
        {googleResetResult ? (
          <div className="space-y-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              The Google Workspace password for{' '}
              <strong>{googleResetResult.full_name || googleResetResult.email}</strong> ({googleResetResult.email})
              has been reset. They will be required to change it the next time they sign in.
            </p>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                New password
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={googleResetResult.password}
                  onFocus={(e) => e.target.select()}
                  className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 font-mono text-sm"
                />
                <CopyButton text={googleResetResult.password} />
              </div>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
              This password is shown once and is not stored anywhere -- copy it now and hand it to the user
              through a secure channel. It will be replaced automatically the moment they sign in and set their
              own.
            </div>
            <Button fullWidth onClick={handleCloseGoogleReset}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleConfirmGoogleReset} className="space-y-4">
            <p className="text-sm text-gray-500 dark:text-gray-400">
              This generates a new password for{' '}
              <strong>{resettingGoogleUser?.full_name || resettingGoogleUser?.username}</strong>&apos;s Google
              Workspace account (<strong>{resettingGoogleUser?.email}</strong>) and immediately invalidates their
              current one. They will be required to change it at next sign-in. Super administrator accounts cannot
              be reset this way.
            </p>
            <Input
              type="password"
              label="Confirm your own password to continue"
              value={googleResetConfirmPassword}
              onChange={(e) => setGoogleResetConfirmPassword(e.target.value)}
              placeholder="Your account password"
              autoFocus
              required
            />
            <div className="flex space-x-2">
              <Button type="submit" variant="danger" fullWidth loading={googleResetLoading}>
                Reset Password
              </Button>
              <Button type="button" variant="secondary" fullWidth onClick={handleCloseGoogleReset}>
                Cancel
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Create User Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create New User"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          {(() => {
            const isExternal =
              formData.email.length > 0 &&
              !isTymeglobalEmail(formData.email) &&
              formData.auth_provider !== 'google';
            return (
              <>
                <Input
                  label="Full Name"
                  value={formData.full_name || ''}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                />
                <Input
                  label="Username"
                  value={formData.username}
                  onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                  required
                />
                <Input
                  label="Email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                    Auth Method
                  </label>
                  <select
                    value={formData.auth_provider || 'local'}
                    onChange={(e) => setFormData({ ...formData, auth_provider: e.target.value as AuthProvider, password: e.target.value === 'google' ? '' : formData.password })}
                    className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
                  >
                    <option value="local">Local (Username & Password)</option>
                    <option value="google">Google SSO Only</option>
                  </select>
                </div>
                {formData.auth_provider !== 'google' && isExternal && (
                  <div className="flex items-start space-x-2 p-3 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl text-sm text-blue-700 dark:text-blue-300">
                    <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <span>A password setup email will be sent to this user. No password is required now.</span>
                  </div>
                )}
                {formData.auth_provider !== 'google' && !isExternal && (
                  <Input
                    label="Password"
                    type="password"
                    value={formData.password || ''}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    helperText="Min 8 chars, must include uppercase, lowercase, number, and symbol"
                    required
                  />
                )}
              </>
            );
          })()}
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Role
            </label>
            <select
              value={formData.role}
              onChange={(e) => setFormData({ ...formData, role: e.target.value as any })}
              className="w-full px-4 py-2.5 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
            >
              <option value="user">User</option>
              <option value="admin">Admin</option>
              <option value="external">External</option>
            </select>
          </div>
          <div className="flex space-x-2">
            <Button type="submit" fullWidth loading={createLoading}>
              Create User
            </Button>
            <Button
              type="button"
              variant="secondary"
              fullWidth
              onClick={() => setShowCreateModal(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Import Users Modal */}
      <ImportUsersModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImported={fetchUsers}
      />
    </>
  );
};

const GroupsTab: React.FC = () => {
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [newGroupName, setNewGroupName] = useState('');
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [managingGroup, setManagingGroup] = useState<Group | null>(null);

  useEffect(() => {
    fetchGroups();
  }, []);

  const fetchGroups = async () => {
    try {
      const data = await api.getGroups();
      setGroups(data);
    } catch {
      toast.error('Failed to load groups');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName.trim()) return;
    setCreating(true);
    try {
      const group = await api.createGroup(newGroupName.trim());
      setGroups((prev) => [...prev, group].sort((a, b) => a.name.localeCompare(b.name)));
      setNewGroupName('');
      toast.success('Group created');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Failed to create group');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteGroup = async (group: Group) => {
    if (!window.confirm(`Delete "${group.name}"? Any passwords shared only with this group will become visible to its owner only.`)) {
      return;
    }
    setDeletingId(group.id);
    try {
      await api.deleteGroup(group.id);
      setGroups((prev) => prev.filter((g) => g.id !== group.id));
      toast.success('Group deleted');
    } catch {
      toast.error('Failed to delete group');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <>
      <Card>
        <form onSubmit={handleCreateGroup} className="flex items-end space-x-3 mb-6">
          <div className="flex-1">
            <Input
              label="New group name"
              placeholder="e.g., Finance Team"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
            />
          </div>
          <Button type="submit" loading={creating} disabled={!newGroupName.trim()}>
            Create Group
          </Button>
        </form>

        {groups.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400 text-center py-8">
            No groups yet. Create one above to start sharing passwords with a set of users.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Members</th>
                  <th className="py-2 pr-4 font-medium">Created</th>
                  <th className="py-2 pr-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {groups.map((group) => (
                  <tr key={group.id}>
                    <td className="py-3 pr-4 font-medium text-gray-900 dark:text-white">{group.name}</td>
                    <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                      {group.member_count} member{group.member_count !== 1 ? 's' : ''}
                    </td>
                    <td className="py-3 pr-4 text-gray-500 dark:text-gray-400">
                      {new Date(group.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 pr-4 text-right space-x-2">
                      <Button variant="secondary" onClick={() => setManagingGroup(group)}>
                        Manage Members
                      </Button>
                      <Button
                        variant="danger"
                        loading={deletingId === group.id}
                        onClick={() => handleDeleteGroup(group)}
                      >
                        Delete
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {managingGroup && (
        <GroupMembersModal
          group={managingGroup}
          onClose={() => setManagingGroup(null)}
          onMemberCountChanged={(count) =>
            setGroups((prev) => prev.map((g) => (g.id === managingGroup.id ? { ...g, member_count: count } : g)))
          }
        />
      )}
    </>
  );
};

interface GroupMembersModalProps {
  group: Group;
  onClose: () => void;
  onMemberCountChanged: (count: number) => void;
}

const GroupMembersModal: React.FC<GroupMembersModalProps> = ({ group, onClose, onMemberCountChanged }) => {
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getGroupMembers(group.id), api.getUsers(1, 1000)])
      .then(([memberList, usersResponse]) => {
        setMembers(memberList);
        setAllUsers(usersResponse.data);
      })
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoading(false));
  }, [group.id]);

  const memberIds = new Set(members.map((m) => m.id));
  const nonMembers = allUsers.filter((u) => !memberIds.has(u.id)).filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.full_name || '').toLowerCase().includes(q)
    );
  });

  const handleAdd = async (userId: string) => {
    setAddingId(userId);
    try {
      await api.addGroupMember(group.id, userId);
      const user = allUsers.find((u) => u.id === userId);
      if (user) {
        setMembers((prev) => {
          const next = [...prev, user].sort((a, b) => a.username.localeCompare(b.username));
          onMemberCountChanged(next.length);
          return next;
        });
      }
    } catch {
      toast.error('Failed to add member');
    } finally {
      setAddingId(null);
    }
  };

  const handleRemove = async (userId: string) => {
    setRemovingId(userId);
    try {
      await api.removeGroupMember(group.id, userId);
      setMembers((prev) => {
        const next = prev.filter((m) => m.id !== userId);
        onMemberCountChanged(next.length);
        return next;
      });
    } catch {
      toast.error('Failed to remove member');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Modal isOpen onClose={onClose} title={`Members: ${group.name}`} size="lg">
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-600 border-t-transparent"></div>
        </div>
      ) : (
        <div className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Current members ({members.length})
            </label>
            {members.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 py-2">No members yet.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-gray-900 dark:text-gray-100 truncate">
                      {m.full_name || m.username} <span className="text-gray-400 dark:text-gray-500">({m.email})</span>
                    </span>
                    <Button
                      variant="danger"
                      loading={removingId === m.id}
                      onClick={() => handleRemove(m.id)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
              Add existing user
            </label>
            <input
              type="text"
              placeholder="Search users by name, username, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full mb-2 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 text-sm transition-colors"
            />
            {nonMembers.length === 0 ? (
              <p className="text-sm text-gray-500 dark:text-gray-400 py-2">No matching users to add.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto rounded-xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
                {nonMembers.map((u) => (
                  <div key={u.id} className="flex items-center justify-between px-3 py-2 text-sm">
                    <span className="text-gray-900 dark:text-gray-100 truncate">
                      {u.full_name || u.username} <span className="text-gray-400 dark:text-gray-500">({u.email})</span>
                    </span>
                    <Button loading={addingId === u.id} onClick={() => handleAdd(u.id)}>
                      Add
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Button variant="secondary" fullWidth onClick={onClose}>
            Done
          </Button>
        </div>
      )}
    </Modal>
  );
};

const LogsTab: React.FC = () => {
  const [logs, setLogs] = useState<AccessLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    fetchLogs();
  }, [page]);

  const fetchLogs = async () => {
    try {
      const response = await api.getAccessLogs({ page, limit: 50 });
      setLogs(response.data);
      setTotalPages(response.totalPages);
    } catch (error) {
      toast.error('Failed to load access logs');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <>
      <Card padding={false}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Timestamp
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Password
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  IP Address
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {logs.map((log: any) => (
                <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        log.access_type === 'view'
                          ? 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300'
                          : log.access_type === 'create'
                          ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300'
                          : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'
                      }`}
                    >
                      {log.access_type}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {log.username || 'Anonymous'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {log.password_title || 'Untitled'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 font-mono">
                    {log.ip_address}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    {log.success ? <CheckIcon /> : <XIcon />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center space-x-3 mt-6">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
};

const ADMIN_ACTION_LABELS: Record<string, string> = {
  user_created: 'User created',
  user_deleted: 'User deleted',
  role_changed: 'Role changed',
  status_changed: 'Status changed',
  user_updated: 'User updated',
  passwords_transferred: 'Passwords transferred',
};

const ADMIN_ACTION_STYLES: Record<string, string> = {
  user_created: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  user_deleted: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  role_changed: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  status_changed: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  user_updated: 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300',
  passwords_transferred: 'bg-primary-50 text-primary-700 dark:bg-primary-900/30 dark:text-primary-300',
};

const describeAdminAuditDetails = (log: AdminAuditLogEntry): string => {
  const details = log.details || {};
  switch (log.action) {
    case 'role_changed':
      return `${details.oldRole ?? '?'} → ${details.newRole ?? '?'}`;
    case 'status_changed':
      return details.newActive ? 'Activated' : 'Deactivated';
    case 'user_created':
      return `role: ${details.role ?? '?'}${details.via === 'bulk_import' ? ' (bulk import)' : ''}`;
    case 'user_deleted':
      return `role: ${details.role ?? '?'}`;
    case 'user_updated':
      return Array.isArray(details.fields) ? `fields: ${details.fields.join(', ')}` : '';
    case 'passwords_transferred':
      return `${details.transferred ?? 0} password(s) from ${details.fromUser ?? '?'} to ${details.toUser ?? '?'}${
        details.sharedWithGroup ? ` (shared with ${details.sharedWithGroup})` : ''
      }`;
    default:
      return '';
  }
};

const ActivityTab: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  useEffect(() => {
    fetchLogs();
  }, [page]);

  const fetchLogs = async () => {
    try {
      const response = await api.getAdminAuditLog({ page, limit: 50 });
      setLogs(response.data);
      setTotalPages(response.totalPages);
    } catch (error) {
      toast.error('Failed to load admin activity log');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary-600 border-t-transparent"></div>
      </div>
    );
  }

  return (
    <>
      <Card padding={false}>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-gray-900/50 border-b border-gray-200 dark:border-gray-700">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Timestamp
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Action
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Performed By
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Target User
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  Details
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                  IP Address
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-gray-50 dark:hover:bg-gray-900/30 transition-colors">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                    {new Date(log.created_at).toLocaleString()}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        ADMIN_ACTION_STYLES[log.action] || 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                      }`}
                    >
                      {ADMIN_ACTION_LABELS[log.action] || log.action}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {log.actor_username || 'System'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {log.target_username || log.details?.username || '—'}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                    {describeAdminAuditDetails(log)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400 font-mono">
                    {log.ip_address}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center space-x-3 mt-6">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
          >
            Previous
          </Button>
          <span className="text-sm text-gray-500 dark:text-gray-400">
            Page {page} of {totalPages}
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
};
