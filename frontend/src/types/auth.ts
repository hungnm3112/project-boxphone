export interface RoleInfo {
  _id: string;
  name: string;
  display_name: string;
  permissions: string[];
}

export interface AdminUserProfile {
  _id: string;
  username: string;
  full_name: string;
  last_login_at: string | null;
  role: RoleInfo;
}

export interface BackendLoginResponse {
  access_token: string;
  refresh_token: string;
  user: AdminUserProfile;
}

export interface BackendTokenPair {
  access_token: string;
  refresh_token: string;
}

export interface LoginFormPayload {
  username: string;
  password: string;
}

export interface ChangePasswordPayload {
  old_password: string;
  new_password: string;
}

export interface SystemSettingItem {
  _id: string;
  setting_key: string;
  lan_subnet: string;
  adb_port: number;
  grid_fps: number;
  grid_max_size: number;
  focus_fps: number;
  focus_max_size: number;
  focus_bitrate: number;
  heartbeat_interval_sec: number;
  livestream_guard_enabled?: boolean;
  status: number;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateSystemSettingPayload {
  lan_subnet: string;
  adb_port: number;
  grid_fps: number;
  grid_max_size: number;
  focus_fps: number;
  focus_max_size: number;
  focus_bitrate: number;
  heartbeat_interval_sec: number;
  livestream_guard_enabled?: boolean;
}
