export interface UserProfileResponse {
  _id: string;
  username: string;
  full_name: string;
  last_login_at: Date | null;
  role: {
    _id: string;
    name: string;
    display_name: string;
    permissions: string[];
  };
}

export interface TokenPairPayload {
  access_token: string;
  refresh_token: string;
}

export interface LoginResponsePayload extends TokenPairPayload {
  user: UserProfileResponse;
}
