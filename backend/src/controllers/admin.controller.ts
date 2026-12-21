import { Response } from 'express';
import bcrypt from 'bcrypt';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { query, getClient } from '../database/db';
import { AuditService } from '../services/audit.service';
import { GoogleDirectoryService } from '../services/googleDirectory.service';
import { EmailService } from '../services/email.service';
import { EncryptionService } from '../services/encryption.service';
import { AuthRequest } from '../middleware/auth.middleware';
import { AppError } from '../middleware/errorHandler.middleware';

export class AdminController {
  /**
   * Get all users (admin only)
   */
  static async getUsers(req: AuthRequest, res: Response) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = (page - 1) * limit;

      // Get total count
      const countResult = await query('SELECT COUNT(*) FROM users');
      const total = parseInt(countResult.rows[0].count);

      // Get users
      const result = await query(
        `SELECT id, username, full_name, email, role, auth_provider, is_active, created_by, created_at, updated_at, last_login
         FROM users
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      );

      res.json({
        success: true,
        data: {
          data: result.rows,
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      throw new AppError('Failed to get users', 500);
    }
  }

  /**
   * Create a new user (admin only)
   */
  static async createUser(req: AuthRequest, res: Response) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const { username, full_name, email, password, role, auth_provider } = req.body;
      const provider = auth_provider || 'local';

      // Validate role
      if (!['admin', 'user', 'external'].includes(role)) {
        throw new AppError('Invalid role', 400);
      }

      // Validate auth_provider
      if (!['local', 'google', 'both'].includes(provider)) {
        throw new AppError('Invalid auth provider', 400);
      }

      // Determine if this is an external user (non-tymeglobal.com, local/both auth)
      const emailDomain = email.split('@')[1]?.toLowerCase();
      const internalDomain = (process.env.ALLOWED_SSO_DOMAIN || 'tymeglobal.com').toLowerCase();
      const isExternalUser = emailDomain !== internalDomain && provider !== 'google';

      // Internal/Google users don't need a password; external users get a setup email
      if (!isExternalUser && provider !== 'google' && !password) {
        throw new AppError('Password is required for local authentication', 400);
      }

      // Check if username or email already exists
      const existingUser = await query(
        'SELECT id FROM users WHERE username = $1 OR email = $2',
        [username, email]
      );

      if (existingUser.rows.length > 0) {
        throw new AppError('Username or email already exists', 400);
      }

      // Hash password if provided (not set for external users)
      const passwordHash = password ? await bcrypt.hash(password, 12) : null;

      // Generate setup token for external users
      const setupToken = isExternalUser ? uuidv4() : null;
      const setupExpires = isExternalUser
        ? new Date(Date.now() + 24 * 60 * 60 * 1000)
        : null;

      // Create user
      const result = await query(
        `INSERT INTO users (username, full_name, email, password_hash, role, auth_provider, created_by, password_setup_token, password_setup_expires, password_changed_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, username, full_name, email, role, auth_provider, is_active, created_by, created_at, updated_at`,
        [username, full_name || null, email, passwordHash, role, provider, req.user.userId, setupToken, setupExpires, passwordHash ? new Date() : null]
      );

      await AuditService.logAdminAction({
        actorId: req.user.userId,
        action: 'user_created',
        targetUserId: result.rows[0].id,
        details: { username, email, role, auth_provider: provider },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      // Send setup email to external users. The user row above is already
      // committed, so an email failure here must not surface as a hard
      // failure -- otherwise the admin sees "failed" but retrying then hits
      // the existing-user check above for a row that was actually created.
      let emailFailed = false;
      if (isExternalUser && setupToken) {
        try {
          const displayName = full_name || username;
          await EmailService.sendPasswordSetupEmail(email, displayName, setupToken);
        } catch (emailError) {
          console.error('Failed to send setup email:', emailError);
          emailFailed = true;
        }
      }

      res.status(201).json({
        success: true,
        data: result.rows[0],
        ...(emailFailed && {
          warning: 'User created, but the setup email failed to send. Share the password setup link with them manually or contact IT about SMTP.',
        }),
      });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Create user error:', error);
      throw new AppError('Failed to create user', 500);
    }
  }

  /**
   * Bulk create users from an imported list (admin only)
   */
  static async bulkCreateUsers(req: AuthRequest, res: Response) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const { entries } = req.body;

      if (!Array.isArray(entries) || entries.length === 0) {
        throw new AppError('entries must be a non-empty array', 400);
      }

      if (entries.length > 500) {
        throw new AppError('Maximum 500 entries per import', 400);
      }

      const internalDomain = (process.env.ALLOWED_SSO_DOMAIN || 'tymeglobal.com').toLowerCase();
      const results: Array<{ index: number; username: string; email: string; success: boolean; id?: string; error?: string }> = [];

      // Processed sequentially (not Promise.all) so duplicate username/email checks
      // stay correct even when the same value appears twice within one CSV.
      for (let index = 0; index < entries.length; index++) {
        const entry = entries[index] || {};
        const username = String(entry.username || '').trim();
        const email = String(entry.email || '').trim();
        const full_name = entry.full_name ? String(entry.full_name).trim() : null;
        const role = ['admin', 'user', 'external'].includes(entry.role) ? entry.role : 'user';
        const provider = ['local', 'google', 'both'].includes(entry.auth_provider) ? entry.auth_provider : 'local';
        const password = entry.password ? String(entry.password) : undefined;

        if (!username || !email) {
          results.push({ index, username, email, success: false, error: 'Username and email are required' });
          continue;
        }

        try {
          const emailDomain = email.split('@')[1]?.toLowerCase();
          const isExternalUser = emailDomain !== internalDomain && provider !== 'google';

          if (!isExternalUser && provider !== 'google' && !password) {
            results.push({ index, username, email, success: false, error: 'Password is required for local authentication' });
            continue;
          }

          const existingUser = await query(
            'SELECT id FROM users WHERE username = $1 OR email = $2',
            [username, email]
          );

          if (existingUser.rows.length > 0) {
            results.push({ index, username, email, success: false, error: 'Username or email already exists' });
            continue;
          }

          const passwordHash = password ? await bcrypt.hash(password, 12) : null;
          const setupToken = isExternalUser ? uuidv4() : null;
          const setupExpires = isExternalUser
            ? new Date(Date.now() + 24 * 60 * 60 * 1000)
            : null;

          const inserted = await query(
            `INSERT INTO users (username, full_name, email, password_hash, role, auth_provider, created_by, password_setup_token, password_setup_expires, password_changed_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
             RETURNING id`,
            [username, full_name, email, passwordHash, role, provider, req.user.userId, setupToken, setupExpires, passwordHash ? new Date() : null]
          );

          if (isExternalUser && setupToken) {
            try {
              await EmailService.sendPasswordSetupEmail(email, full_name || username, setupToken);
            } catch (emailError) {
              console.error('Failed to send setup email during bulk import:', emailError);
            }
          }

          await AuditService.logAdminAction({
            actorId: req.user.userId,
            action: 'user_created',
            targetUserId: inserted.rows[0].id,
            details: { username, email, role, auth_provider: provider, via: 'bulk_import' },
            ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
            userAgent: req.headers['user-agent'] || 'unknown',
          });

          results.push({ index, username, email, success: true, id: inserted.rows[0].id });
        } catch (rowError) {
          console.error('Bulk create user row error:', rowError);
          results.push({ index, username, email, success: false, error: 'Failed to create user' });
        }
      }

      res.status(201).json({ success: true, data: { results } });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Bulk create users error:', error);
      throw new AppError('Failed to bulk create users', 500);
    }
  }

  /**
   * Update a user (admin only)
   */
  static async updateUser(req: AuthRequest, res: Response) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const { id } = req.params;
      const { username, full_name, email, password, role, is_active } = req.body;

      const existingResult = await query(
        'SELECT username, email, role, is_active FROM users WHERE id = $1',
        [id]
      );
      if (existingResult.rows.length === 0) {
        throw new AppError('User not found', 404);
      }
      const existing = existingResult.rows[0];

      // Build update query dynamically
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (username !== undefined) {
        updates.push(`username = $${paramIndex++}`);
        values.push(username);
      }

      if (full_name !== undefined) {
        updates.push(`full_name = $${paramIndex++}`);
        values.push(full_name);
      }

      if (email !== undefined) {
        updates.push(`email = $${paramIndex++}`);
        values.push(email);
      }

      if (password !== undefined) {
        const passwordHash = await bcrypt.hash(password, 12);
        updates.push(`password_hash = $${paramIndex++}`);
        values.push(passwordHash);
        updates.push('password_changed_at = CURRENT_TIMESTAMP');
      }

      if (role !== undefined) {
        if (!['admin', 'user', 'external'].includes(role)) {
          throw new AppError('Invalid role', 400);
        }
        updates.push(`role = $${paramIndex++}`);
        values.push(role);
      }

      if (is_active !== undefined) {
        updates.push(`is_active = $${paramIndex++}`);
        values.push(is_active);
      }

      if (updates.length === 0) {
        throw new AppError('No fields to update', 400);
      }

      values.push(id);

      const result = await query(
        `UPDATE users
         SET ${updates.join(', ')}
         WHERE id = $${paramIndex}
         RETURNING id, username, full_name, email, role, auth_provider, is_active, created_by, created_at, updated_at`,
        values
      );

      if (result.rows.length === 0) {
        throw new AppError('User not found', 404);
      }

      const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
      const userAgent = (req.headers['user-agent'] as string) || 'unknown';

      if (role !== undefined && role !== existing.role) {
        await AuditService.logAdminAction({
          actorId: req.user.userId,
          action: 'role_changed',
          targetUserId: id,
          details: { username: existing.username, oldRole: existing.role, newRole: role },
          ipAddress,
          userAgent,
        });
      }

      if (is_active !== undefined && is_active !== existing.is_active) {
        await AuditService.logAdminAction({
          actorId: req.user.userId,
          action: 'status_changed',
          targetUserId: id,
          details: { username: existing.username, oldActive: existing.is_active, newActive: is_active },
          ipAddress,
          userAgent,
        });
      }

      const otherFieldsChanged = [
        username !== undefined && username !== existing.username ? 'username' : null,
        email !== undefined && email !== existing.email ? 'email' : null,
        full_name !== undefined ? 'full_name' : null,
        password !== undefined ? 'password' : null,
      ].filter((field): field is string => field !== null);

      if (otherFieldsChanged.length > 0) {
        await AuditService.logAdminAction({
          actorId: req.user.userId,
          action: 'user_updated',
          targetUserId: id,
          details: { username: existing.username, fields: otherFieldsChanged },
          ipAddress,
          userAgent,
        });
      }

      res.json({
        success: true,
        data: result.rows[0],
      });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Update user error:', error);
      throw new AppError('Failed to update user', 500);
    }
  }

  /**
   * Preview the passwords a transfer would move, flagging ones that look like
   * duplicates (same title + same decrypted password) either against another
   * password the source user already owns, or against one the target user
   * already owns. Only active passwords are shown -- soft-deleted ones are
   * always carried along by transferPasswords regardless of selection, since
   * the admin has no way to review something they can't see.
   */
  static async getTransferPreview(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const targetUserId = req.query.targetUserId as string;

      if (id === targetUserId) {
        throw new AppError('Source and target user must be different', 400);
      }

      const [sourceResult, targetResult] = await Promise.all([
        query(
          `SELECT id, guid, title, encrypted_password, encryption_iv, updated_at
           FROM passwords WHERE created_by = $1 AND is_active = true ORDER BY title`,
          [id]
        ),
        query(
          `SELECT title, encrypted_password, encryption_iv
           FROM passwords WHERE created_by = $1 AND is_active = true`,
          [targetUserId]
        ),
      ]);

      const decrypt = (encrypted: string, iv: string): string | null => {
        try {
          return EncryptionService.decrypt(encrypted, iv);
        } catch {
          return null;
        }
      };
      const normalizeTitle = (title: string | null) => (title || '').trim().toLowerCase();

      const sourceDecrypted = sourceResult.rows.map((row) => ({
        ...row,
        titleNorm: normalizeTitle(row.title),
        plainPassword: decrypt(row.encrypted_password, row.encryption_iv),
      }));

      const targetDecrypted = targetResult.rows.map((row) => ({
        titleNorm: normalizeTitle(row.title),
        plainPassword: decrypt(row.encrypted_password, row.encryption_iv),
      }));

      const items = sourceDecrypted.map((row, index) => {
        const matchesTarget = targetDecrypted.some(
          (t) => t.plainPassword !== null && t.plainPassword === row.plainPassword && t.titleNorm === row.titleNorm
        );
        const matchesSource = sourceDecrypted.some(
          (other, otherIndex) =>
            otherIndex !== index &&
            other.plainPassword !== null &&
            other.plainPassword === row.plainPassword &&
            other.titleNorm === row.titleNorm
        );

        return {
          id: row.id,
          guid: row.guid,
          title: row.title,
          updated_at: row.updated_at,
          duplicate: matchesTarget || matchesSource,
          duplicateReason: matchesTarget ? 'target' : matchesSource ? 'source' : undefined,
        };
      });

      res.json({ success: true, data: { items } });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Transfer preview error:', error);
      throw new AppError('Failed to load transfer preview', 500);
    }
  }

  /**
   * Transfer passwords owned by one user to another user (admin only).
   * Intended for offboarding: deleting a user hard-deletes their passwords
   * (passwords.created_by has ON DELETE CASCADE), so ownership must be
   * reassigned first to preserve them.
   *
   * If passwordIds is provided, only those (plus any already-inactive
   * passwords, which aren't shown in the review UI) are moved -- this lets an
   * admin exclude entries flagged as duplicates. If omitted, every password
   * owned by the source user is transferred.
   *
   * If groupId is also provided, the exact set of passwords just moved
   * (not re-derived from the target's created_by, which could also pick up
   * passwords the target already owned) is marked secured and shared with
   * that group, in the same transaction as the ownership change.
   */
  static async transferPasswords(req: AuthRequest, res: Response) {
    const client = await getClient();
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const { id } = req.params;
      const { targetUserId, passwordIds, groupId } = req.body;

      if (id === targetUserId) {
        throw new AppError('Source and target user must be different', 400);
      }

      if (passwordIds !== undefined && !Array.isArray(passwordIds)) {
        throw new AppError('passwordIds must be an array', 400);
      }

      const usersResult = await client.query(
        'SELECT id, username FROM users WHERE id IN ($1, $2)',
        [id, targetUserId]
      );

      const sourceUser = usersResult.rows.find((u) => u.id === id);
      const targetUser = usersResult.rows.find((u) => u.id === targetUserId);

      if (!sourceUser) {
        throw new AppError('Source user not found', 404);
      }
      if (!targetUser) {
        throw new AppError('Target user not found', 404);
      }

      let groupName: string | undefined;
      if (groupId) {
        const groupResult = await client.query('SELECT name FROM groups WHERE id = $1', [groupId]);
        if (groupResult.rows.length === 0) {
          throw new AppError('Group not found', 404);
        }
        groupName = groupResult.rows[0].name;
      }

      await client.query('BEGIN');

      const result = Array.isArray(passwordIds)
        ? await client.query(
            `UPDATE passwords
             SET created_by = $1, updated_at = CURRENT_TIMESTAMP
             WHERE created_by = $2 AND (is_active = false OR id = ANY($3::uuid[]))
             RETURNING id`,
            [targetUserId, id, passwordIds]
          )
        : await client.query(
            `UPDATE passwords
             SET created_by = $1, updated_at = CURRENT_TIMESTAMP
             WHERE created_by = $2
             RETURNING id`,
            [targetUserId, id]
          );

      const movedIds = result.rows.map((r) => r.id);

      if (groupId && movedIds.length > 0) {
        await client.query(
          `UPDATE passwords SET is_secured = true WHERE id = ANY($1::uuid[])`,
          [movedIds]
        );
        await client.query(
          `INSERT INTO password_group_access (password_id, group_id)
           SELECT id, $2 FROM UNNEST($1::uuid[]) AS id
           ON CONFLICT DO NOTHING`,
          [movedIds, groupId]
        );
      }

      await client.query('COMMIT');

      await AuditService.logAdminAction({
        actorId: req.user.userId,
        action: 'passwords_transferred',
        targetUserId: targetUserId,
        details: {
          fromUser: sourceUser.username,
          toUser: targetUser.username,
          transferred: movedIds.length,
          ...(groupName && { sharedWithGroup: groupName }),
        },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      res.json({
        success: true,
        data: {
          transferred: movedIds.length,
          fromUser: sourceUser.username,
          toUser: targetUser.username,
          ...(groupName && { sharedWithGroup: groupName }),
        },
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Transfer passwords error:', error);
      throw new AppError('Failed to transfer passwords', 500);
    } finally {
      client.release();
    }
  }

  /**
   * List all groups with member counts (admin only)
   */
  static async getGroups(req: AuthRequest, res: Response) {
    try {
      const result = await query(
        `SELECT g.id, g.name, g.created_by, g.created_at, g.updated_at,
                COUNT(gm.user_id) AS member_count
         FROM groups g
         LEFT JOIN group_members gm ON gm.group_id = g.id
         GROUP BY g.id
         ORDER BY g.name ASC`
      );

      res.json({
        success: true,
        data: result.rows.map((r) => ({ ...r, member_count: parseInt(r.member_count, 10) })),
      });
    } catch (error) {
      console.error('Get groups error:', error);
      throw new AppError('Failed to get groups', 500);
    }
  }

  /**
   * Create a group (admin only)
   */
  static async createGroup(req: AuthRequest, res: Response) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const name = String(req.body.name || '').trim();
      if (!name) {
        throw new AppError('Group name is required', 400);
      }

      const existing = await query('SELECT id FROM groups WHERE name = $1', [name]);
      if (existing.rows.length > 0) {
        throw new AppError('A group with that name already exists', 400);
      }

      const result = await query(
        `INSERT INTO groups (name, created_by) VALUES ($1, $2)
         RETURNING id, name, created_by, created_at, updated_at`,
        [name, req.user.userId]
      );

      res.status(201).json({ success: true, data: { ...result.rows[0], member_count: 0 } });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Create group error:', error);
      throw new AppError('Failed to create group', 500);
    }
  }

  /**
   * Delete a group (admin only). Cascades to group_members and
   * password_group_access, so any password shared only via this group
   * reverts to its owner-only visibility.
   */
  static async deleteGroup(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const result = await query('DELETE FROM groups WHERE id = $1 RETURNING id', [id]);

      if (result.rows.length === 0) {
        throw new AppError('Group not found', 404);
      }

      res.json({ success: true, message: 'Group deleted successfully' });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Delete group error:', error);
      throw new AppError('Failed to delete group', 500);
    }
  }

  /**
   * List a group's members (admin only)
   */
  static async getGroupMembers(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;

      const groupResult = await query('SELECT id FROM groups WHERE id = $1', [id]);
      if (groupResult.rows.length === 0) {
        throw new AppError('Group not found', 404);
      }

      const members = await query(
        `SELECT u.id, u.username, u.email, u.full_name
         FROM group_members gm
         JOIN users u ON u.id = gm.user_id
         WHERE gm.group_id = $1
         ORDER BY u.username ASC`,
        [id]
      );

      res.json({ success: true, data: members.rows });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Get group members error:', error);
      throw new AppError('Failed to get group members', 500);
    }
  }

  /**
   * Add an existing user to a group (admin only)
   */
  static async addGroupMember(req: AuthRequest, res: Response) {
    try {
      const { id } = req.params;
      const { userId } = req.body;

      const [groupResult, userResult] = await Promise.all([
        query('SELECT id FROM groups WHERE id = $1', [id]),
        query('SELECT id FROM users WHERE id = $1', [userId]),
      ]);

      if (groupResult.rows.length === 0) {
        throw new AppError('Group not found', 404);
      }
      if (userResult.rows.length === 0) {
        throw new AppError('User not found', 404);
      }

      await query(
        'INSERT INTO group_members (group_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [id, userId]
      );

      res.status(201).json({ success: true, message: 'User added to group' });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Add group member error:', error);
      throw new AppError('Failed to add group member', 500);
    }
  }

  /**
   * Remove a user from a group (admin only). This alone revokes their
   * access to every password shared with the group -- no password rows
   * need to change, since access is checked live against group_members.
   */
  static async removeGroupMember(req: AuthRequest, res: Response) {
    try {
      const { id, userId } = req.params;

      const result = await query(
        'DELETE FROM group_members WHERE group_id = $1 AND user_id = $2 RETURNING id',
        [id, userId]
      );

      if (result.rows.length === 0) {
        throw new AppError('User is not a member of this group', 404);
      }

      res.json({ success: true, message: 'User removed from group' });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Remove group member error:', error);
      throw new AppError('Failed to remove group member', 500);
    }
  }

  /**
   * Delete a user (admin only)
   */
  static async deleteUser(req: AuthRequest, res: Response) {
    try {
      if (!req.user) {
        throw new AppError('Authentication required', 401);
      }

      const { id } = req.params;

      // Don't allow deleting self
      if (req.user.userId === id) {
        throw new AppError('Cannot delete your own account', 400);
      }

      const result = await query(
        'DELETE FROM users WHERE id = $1 RETURNING id, username, email, role',
        [id]
      );

      if (result.rows.length === 0) {
        throw new AppError('User not found', 404);
      }

      // target_user_id is captured for the FK, but ON DELETE SET NULL will
      // immediately null it out since the user row is already gone -- the
      // details snapshot below is what keeps this entry meaningful.
      await AuditService.logAdminAction({
        actorId: req.user.userId,
        action: 'user_deleted',
        targetUserId: id,
        details: { username: result.rows[0].username, email: result.rows[0].email, role: result.rows[0].role },
        ipAddress: req.ip || req.socket.remoteAddress || 'unknown',
        userAgent: req.headers['user-agent'] || 'unknown',
      });

      res.json({
        success: true,
        message: 'User deleted successfully',
      });
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      console.error('Delete user error:', error);
      throw new AppError('Failed to delete user', 500);
    }
  }

  /**
   * Get access logs (admin only)
   */
  static async getAccessLogs(req: AuthRequest, res: Response) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const passwordId = req.query.passwordId as string;
      const userId = req.query.userId as string;
      const accessType = req.query.accessType as any;

      const logs = await AuditService.getAccessLogs({
        page,
        limit,
        passwordId,
        userId,
        accessType,
      });

      res.json({
        success: true,
        data: logs,
      });
    } catch (error) {
      throw new AppError('Failed to get access logs', 500);
    }
  }

  /**
   * Get admin audit log (role changes, user create/delete, activation, etc.) (admin only)
   */
  static async getAdminAuditLog(req: AuthRequest, res: Response) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const actorId = req.query.actorId as string;
      const targetUserId = req.query.targetUserId as string;
      const action = req.query.action as any;

      const logs = await AuditService.getAdminAuditLog({
        page,
        limit,
        actorId,
        targetUserId,
        action,
      });

      res.json({
        success: true,
        data: logs,
      });
    } catch (error) {
      throw new AppError('Failed to get admin audit log', 500);
    }
  }

  /**
   * Get statistics (admin only)
   */
  static async getStatistics(req: AuthRequest, res: Response) {
    try {
      const stats = await AuditService.getStatistics();

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      throw new AppError('Failed to get statistics', 500);
    }
  }

  /**
   * Generate a strong random password for a Google Workspace account.
   *
   * Uses rejection sampling rather than a plain modulo so every character is
   * uniformly distributed, and guarantees at least one character from each
   * class so the result always satisfies a strict Workspace password policy.
   */
  private static generateGooglePassword(length = 20): string {
    const classes = [
      'abcdefghijklmnopqrstuvwxyz',
      'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
      '0123456789',
      '!@#$%^&*()_+-=[]{}|;:.<>?',
    ];
    const charset = classes.join('');

    const pick = (set: string): string => {
      // Reject values in the final partial block so modulo stays unbiased.
      const limit = 256 - (256 % set.length);
      for (;;) {
        const byte = crypto.randomBytes(1)[0];
        if (byte < limit) return set[byte % set.length];
      }
    };

    const chars = classes.map((set) => pick(set));
    while (chars.length < length) {
      chars.push(pick(charset));
    }

    // Fisher-Yates, so the guaranteed characters are not pinned to the front.
    for (let i = chars.length - 1; i > 0; i--) {
      const limit = 256 - (256 % (i + 1));
      let byte: number;
      do {
        byte = crypto.randomBytes(1)[0];
      } while (byte >= limit);
      const j = byte % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }

    return chars.join('');
  }

  /**
   * Reset a tymeglobal.com user's Google Workspace password (admin only).
   *
   * The generated password is returned exactly once in this response and is
   * never stored, logged, or written to the audit trail. The target account is
   * forced to change it at next sign-in, making it effectively single-use.
   *
   * Guardrails, in the order they are applied:
   *  - caller must be an admin (route middleware) and re-confirm their own
   *    vault password, so a stolen JWT alone is not sufficient;
   *  - the target domain comes from server configuration, never the request;
   *  - super administrators cannot be reset through this path.
   */
  static async resetGooglePassword(req: AuthRequest, res: Response) {
    if (!req.user) {
      throw new AppError('Authentication required', 401);
    }

    if (!GoogleDirectoryService.isConfigured()) {
      throw new AppError('Google Admin SDK is not configured on this server', 503);
    }

    const { email, currentPassword } = req.body as {
      email: string;
      currentPassword: string;
    };

    // Step-up auth: confirm the acting admin's own vault password.
    const actorResult = await query(
      'SELECT password_hash, auth_provider FROM users WHERE id = $1 AND is_active = true',
      [req.user.userId]
    );
    const actor = actorResult.rows[0];
    if (!actor) {
      throw new AppError('Authentication required', 401);
    }

    // A Google-only admin has no local hash, so there is nothing to confirm
    // against. Say so plainly rather than returning a generic rejection they
    // cannot act on - they need a local password set before using this.
    if (!actor.password_hash) {
      throw new AppError(
        'This action requires a local account password to confirm. Set one on your account first.',
        403
      );
    }

    if (!(await bcrypt.compare(currentPassword, actor.password_hash))) {
      throw new AppError('Password confirmation failed', 401);
    }

    const targetEmail = email.trim().toLowerCase();
    if (!GoogleDirectoryService.isDomainEmail(targetEmail)) {
      throw new AppError(
        `Only @${GoogleDirectoryService.allowedDomain()} accounts can be reset`,
        400
      );
    }

    const ipAddress = req.ip || req.socket.remoteAddress || 'unknown';
    const userAgent = (req.headers['user-agent'] as string) || 'unknown';

    let directoryUser;
    try {
      directoryUser = await GoogleDirectoryService.getUser(targetEmail);
    } catch (error) {
      console.error('Google directory lookup failed:', error);
      throw new AppError('Failed to reach Google Workspace', 502);
    }

    if (!directoryUser) {
      throw new AppError('No such Google Workspace user', 404);
    }

    if (directoryUser.isSuperAdmin) {
      await AuditService.logAdminAction({
        actorId: req.user.userId,
        action: 'google_password_reset',
        details: { email: targetEmail, outcome: 'denied_super_admin' },
        ipAddress,
        userAgent,
      });
      throw new AppError(
        'Super administrator passwords must be reset from the Google Admin Console',
        403
      );
    }

    const newPassword = AdminController.generateGooglePassword();

    try {
      await GoogleDirectoryService.setPassword(targetEmail, newPassword, true);
    } catch (error) {
      // Log the failure, but never the password - and do not pass Google's
      // error text through, since the request body it echoes contains it.
      console.error('Google password reset failed for', targetEmail);
      throw new AppError('Failed to reset the Google password', 502);
    }

    // Link the audit entry to the local account when the address matches one,
    // so the admin audit view can resolve a username; the target is otherwise
    // identified by email alone, since Workspace users need not exist locally.
    const localResult = await query('SELECT id FROM users WHERE LOWER(email) = $1', [
      targetEmail,
    ]);
    const targetUserId = localResult.rows[0]?.id;

    await AuditService.logAdminAction({
      actorId: req.user.userId,
      action: 'google_password_reset',
      targetUserId,
      details: {
        email: targetEmail,
        outcome: 'success',
        changePasswordAtNextLogin: true,
      },
      ipAddress,
      userAgent,
    });

    res.json({
      success: true,
      data: {
        email: targetEmail,
        full_name: directoryUser.fullName,
        // Shown once. The server retains no copy.
        password: newPassword,
        change_password_at_next_login: true,
      },
    });
  }
}
