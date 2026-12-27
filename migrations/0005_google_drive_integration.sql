-- Global external storage integration settings (Google Drive OAuth2 refresh token encrypted in AES-GCM)
CREATE TABLE IF NOT EXISTS app_integrations (
  provider TEXT PRIMARY KEY,
  account_email TEXT,
  root_folder_id TEXT,
  root_folder_name TEXT,
  encrypted_refresh_token TEXT,
  updated_at TEXT NOT NULL
);
