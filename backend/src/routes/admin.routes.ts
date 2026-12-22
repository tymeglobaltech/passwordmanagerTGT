import { Router } from 'express';
import { body, param, query as queryValidator } from 'express-validator';
import { AdminController } from '../controllers/admin.controller';
import { authenticate, requireAdmin } from '../middleware/auth.middleware';
import { googlePasswordResetLimiter } from '../middleware/rateLimiter.middleware';
import { runValidations, validate } from '../middleware/validation.middleware';

const router = Router();

// All admin routes require authentication and admin role
router.use(authenticate, requireAdmin);

// Get all users
router.get('/users', (req, res, next) => {
  AdminController.getUsers(req, res).catch(next);
});

// Create user
router.post(
  '/users',
  runValidations([
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('full_name').optional().trim(),
    body('email').isEmail().withMessage('Invalid email address'),
    body('password')
      .optional({ values: 'falsy' })
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters')
      .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/)
      .withMessage('Password must contain uppercase, lowercase, number, and special character'),
    body('role').isIn(['admin', 'user', 'external']).withMessage('Role must be admin, user, or external'),
    body('auth_provider').optional().isIn(['local', 'google', 'both']).withMessage('Invalid auth provider'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.createUser(req, res).catch(next);
  }
);

// Bulk create users
router.post(
  '/users/bulk',
  runValidations([
    body('entries').isArray({ min: 1, max: 500 }).withMessage('entries must be an array of 1 to 500 items'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.bulkCreateUsers(req, res).catch(next);
  }
);

// Update user
router.put(
  '/users/:id',
  runValidations([
    param('id').isUUID().withMessage('Invalid user ID'),
    body('username').optional().trim().notEmpty(),
    body('full_name').optional().trim(),
    body('email').optional().isEmail(),
    body('password')
      .optional()
      .isLength({ min: 8 })
      .withMessage('Password must be at least 8 characters'),
    body('role').optional().isIn(['admin', 'user', 'external']),
    body('is_active').optional().isBoolean(),
  ]),
  validate,
  (req, res, next) => {
    AdminController.updateUser(req, res).catch(next);
  }
);

// Preview a password transfer, flagging likely duplicates
router.get(
  '/users/:id/transfer-preview',
  runValidations([
    param('id').isUUID().withMessage('Invalid user ID'),
    queryValidator('targetUserId').isUUID().withMessage('Invalid target user ID'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.getTransferPreview(req, res).catch(next);
  }
);

// Transfer all passwords owned by one user to another
router.put(
  '/users/:id/transfer-passwords',
  runValidations([
    param('id').isUUID().withMessage('Invalid user ID'),
    body('targetUserId').isUUID().withMessage('Invalid target user ID'),
    body('passwordIds').optional().isArray().withMessage('passwordIds must be an array'),
    body('passwordIds.*').isUUID().withMessage('Invalid password ID'),
    body('groupId').optional().isUUID().withMessage('Invalid group ID'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.transferPasswords(req, res).catch(next);
  }
);

// Reset a Google Workspace password for a domain user.
// Rate limited per acting admin, because a single successful call hands over
// a domain account; there is no step-up re-authentication beyond the admin
// JWT itself (deliberate choice: this org is Google-SSO-only, so a second
// local-password secret would be a weaker credential to defend, not a
// stronger check).
router.post(
  '/google/reset-password',
  googlePasswordResetLimiter,
  runValidations([
    body('email').isEmail().withMessage('Invalid email address'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.resetGooglePassword(req, res).catch(next);
  }
);

// Get admin audit log (user management actions)
router.get('/audit-log', (req, res, next) => {
  AdminController.getAdminAuditLog(req, res).catch(next);
});

// Get all groups
router.get('/groups', (req, res, next) => {
  AdminController.getGroups(req, res).catch(next);
});

// Create a group
router.post(
  '/groups',
  runValidations([
    body('name').trim().notEmpty().withMessage('Group name is required'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.createGroup(req, res).catch(next);
  }
);

// Delete a group
router.delete(
  '/groups/:id',
  runValidations([param('id').isUUID().withMessage('Invalid group ID')]),
  validate,
  (req, res, next) => {
    AdminController.deleteGroup(req, res).catch(next);
  }
);

// List a group's members
router.get(
  '/groups/:id/members',
  runValidations([param('id').isUUID().withMessage('Invalid group ID')]),
  validate,
  (req, res, next) => {
    AdminController.getGroupMembers(req, res).catch(next);
  }
);

// Add an existing user to a group
router.post(
  '/groups/:id/members',
  runValidations([
    param('id').isUUID().withMessage('Invalid group ID'),
    body('userId').isUUID().withMessage('Invalid user ID'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.addGroupMember(req, res).catch(next);
  }
);

// Remove a user from a group
router.delete(
  '/groups/:id/members/:userId',
  runValidations([
    param('id').isUUID().withMessage('Invalid group ID'),
    param('userId').isUUID().withMessage('Invalid user ID'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.removeGroupMember(req, res).catch(next);
  }
);

// Delete user
router.delete(
  '/users/:id',
  runValidations([
    param('id').isUUID().withMessage('Invalid user ID'),
  ]),
  validate,
  (req, res, next) => {
    AdminController.deleteUser(req, res).catch(next);
  }
);

// Get access logs
router.get('/logs', (req, res, next) => {
  AdminController.getAccessLogs(req, res).catch(next);
});

// Get statistics
router.get('/stats', (req, res, next) => {
  AdminController.getStatistics(req, res).catch(next);
});

export default router;
