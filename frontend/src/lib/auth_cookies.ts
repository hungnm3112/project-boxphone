import type { ResponseCookies } from 'next/dist/compiled/@edge-runtime/cookies';

export const ACCESS_TOKEN_COOKIE = 'access_token';
export const REFRESH_TOKEN_COOKIE = 'refresh_token';

export const ACCESS_TOKEN_MAX_AGE_SEC = 15 * 60; // 15 phút
export const REFRESH_TOKEN_MAX_AGE_SEC = 7 * 24 * 60 * 60; // 7 ngày

interface CookieSetterStore {
  set: ResponseCookies['set'];
  delete: ResponseCookies['delete'];
}

/**
 * On-Premise LAN deployments frequently run over plain HTTP (`http://192.168.1.x:1300`)
 * even in `NODE_ENV=production`. Only set the `Secure` attribute when `COOKIE_SECURE=true`.
 */
export function is_cookie_secure(): boolean {
  return process.env.COOKIE_SECURE === 'true';
}

/**
 * Set both Access & Refresh tokens into `httpOnly` cookies (never exposed to browser JS).
 */
export function set_auth_cookies(
  cookie_store: CookieSetterStore,
  access_token: string,
  refresh_token: string,
): void {
  const is_secure = is_cookie_secure();

  cookie_store.set(ACCESS_TOKEN_COOKIE, access_token, {
    httpOnly: true,
    secure: is_secure,
    sameSite: 'lax',
    path: '/',
    maxAge: ACCESS_TOKEN_MAX_AGE_SEC,
  });

  cookie_store.set(REFRESH_TOKEN_COOKIE, refresh_token, {
    httpOnly: true,
    secure: is_secure,
    sameSite: 'lax',
    path: '/',
    maxAge: REFRESH_TOKEN_MAX_AGE_SEC,
  });
}

/**
 * Clear authentication `httpOnly` cookies upon logout or password change.
 */
export function clear_auth_cookies(cookie_store: CookieSetterStore): void {
  cookie_store.delete(ACCESS_TOKEN_COOKIE);
  cookie_store.delete(REFRESH_TOKEN_COOKIE);
}
