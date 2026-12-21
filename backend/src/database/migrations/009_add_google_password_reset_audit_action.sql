-- Allow 'google_password_reset' in admin_audit_log.action.
--
-- The action column carries a CHECK constraint listing every permitted value,
-- so a new action cannot simply be inserted - the constraint has to be dropped
-- and recreated with the value included, or the INSERT fails at runtime.
ALTER TABLE admin_audit_log DROP CONSTRAINT IF EXISTS admin_audit_log_action_check;

ALTER TABLE admin_audit_log ADD CONSTRAINT admin_audit_log_action_check CHECK (action IN (
    'user_created', 'user_deleted', 'role_changed', 'status_changed',
    'user_updated', 'passwords_transferred', 'google_password_reset'
));
