import type { AccessUser } from '../src/shared/api/access';
import type { D1Database, Fetcher, R2Bucket } from './cloudflareTypes';

export interface Env {
  DB: D1Database;
  IMAGES_BUCKET: R2Bucket;
  ASSETS?: Fetcher;
  R2_QUOTA_BYTES?: string;
  R2_WARN_REMAINING_BYTES?: string;
  R2_BLOCK_REMAINING_BYTES?: string;
  ADMIN_USERNAME?: string;
  ADMIN_PASSWORD?: string;
  ADMIN_DISPLAY_NAME?: string;
  SAFETY_OFFICER_USERNAME?: string;
  SAFETY_OFFICER_PASSWORD?: string;
  SAFETY_OFFICER_DISPLAY_NAME?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_DRIVE_ROOT_FOLDER_ID?: string;
  GOOGLE_TOKEN_ENCRYPTION_KEY?: string;
}

export interface ProjectRow {
  id: string;
  slug: string | null;
  name: string;
  project_type: string;
  client_visible: number;
  client_featured: number;
  client_settings_json: string;
  state_json: string;
  client_dto_json?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface PublicProjectSummary {
  id: string;
  slug: string;
  projectName: string;
  location: string;
  featured: boolean;
}

export interface AdminUserRow {
  role: AccessUser['role'];
  permissions_json: string;
  is_active: number;
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  created_at: string;
  updated_at: string;
}

export interface AdminSessionUser extends AccessUser {}
