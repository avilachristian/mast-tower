-- Extend admin_users.role CHECK constraint to include 'safety_officer'

PRAGMA defer_foreign_keys = ON;

CREATE TABLE _bak_admin_sessions_v4 AS
SELECT token_hash, user_id, expires_at, created_at FROM admin_sessions;

CREATE TABLE _bak_admin_user_projects_v4 AS
SELECT user_id, project_id FROM admin_user_projects;

CREATE TABLE admin_users_v4 (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'staff' CHECK(role IN ('super_admin', 'staff', 'safety_officer')),
  permissions_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
  created_by TEXT
);

INSERT INTO admin_users_v4 (
  id, username, display_name, password_hash, created_at, updated_at, role, permissions_json, is_active, created_by
)
SELECT
  id, username, display_name, password_hash, created_at, updated_at, role, permissions_json, is_active, created_by
FROM admin_users;

DROP TABLE admin_users;
ALTER TABLE admin_users_v4 RENAME TO admin_users;

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_username_unique
  ON admin_users (LOWER(username));

INSERT OR IGNORE INTO admin_sessions (token_hash, user_id, expires_at, created_at)
SELECT token_hash, user_id, expires_at, created_at FROM _bak_admin_sessions_v4;

INSERT OR IGNORE INTO admin_user_projects (user_id, project_id)
SELECT user_id, project_id FROM _bak_admin_user_projects_v4;

DROP TABLE _bak_admin_sessions_v4;
DROP TABLE _bak_admin_user_projects_v4;
