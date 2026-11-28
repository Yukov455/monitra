-- Revoke platform admin from bundled demo accounts.
-- Grant platform admin via ADMIN_EMAILS / VITE_ADMIN_EMAILS instead.

UPDATE users SET is_platform_admin = FALSE
WHERE lower(email) IN ('demo@monitra.local', 'admin@monitra.local');
