import { NextResponse, type NextRequest } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE_SEC,
  is_cookie_secure,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE_SEC,
} from '@/lib/auth_cookies';
import { build_backend_url } from '@/lib/api';
import type { ApiSuccessEnvelope } from '@/types/api';
import type { BackendTokenPair } from '@/types/auth';

const PROTECTED_PREFIXES = [
  '/screen-wall',
  '/devices',
  '/device-groups',
  '/apk-packages',
  '/scripts',
  '/execution-jobs',
  '/execution-logs',
  '/settings',
];

function is_protected_path(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

/**
 * Next.js 16 Proxy guarding admin routes and performing silent Refresh Token Rotation.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname } = request.nextUrl;
  const access_token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refresh_token = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;

  if (pathname === '/login') {
    if (access_token) {
      return NextResponse.redirect(new URL('/screen-wall', request.url));
    }
    return NextResponse.next();
  }

  if (!is_protected_path(pathname)) {
    return NextResponse.next();
  }

  if (access_token) {
    return NextResponse.next();
  }

  // Nếu access_token hết hạn nhưng còn refresh_token -> tự động xoay vòng cấp cặp mới
  if (refresh_token) {
    try {
      const refresh_res = await fetch(build_backend_url('/auth/refresh-token'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token }),
        cache: 'no-store',
      });

      if (refresh_res.ok) {
        const parsed = (await refresh_res.json().catch(() => null)) as
          | ApiSuccessEnvelope<BackendTokenPair>
          | null;
        const pair = parsed?.data;

        if (pair?.access_token && pair?.refresh_token) {
          const request_headers = new Headers(request.headers);
          request.cookies.set(ACCESS_TOKEN_COOKIE, pair.access_token);
          request.cookies.set(REFRESH_TOKEN_COOKIE, pair.refresh_token);
          request_headers.set('cookie', request.cookies.toString());

          const response = NextResponse.next({
            request: { headers: request_headers },
          });
          const is_secure = is_cookie_secure();

          response.cookies.set(ACCESS_TOKEN_COOKIE, pair.access_token, {
            httpOnly: true,
            secure: is_secure,
            sameSite: 'lax',
            path: '/',
            maxAge: ACCESS_TOKEN_MAX_AGE_SEC,
          });
          response.cookies.set(REFRESH_TOKEN_COOKIE, pair.refresh_token, {
            httpOnly: true,
            secure: is_secure,
            sameSite: 'lax',
            path: '/',
            maxAge: REFRESH_TOKEN_MAX_AGE_SEC,
          });
          return response;
        }
      }
    } catch {
      // Nếu kết nối Backend lỗi thì rơi xuống redirect về /login kèm xóa cookie hỏng
    }
  }

  const login_redirect = NextResponse.redirect(new URL('/login', request.url));
  login_redirect.cookies.delete(ACCESS_TOKEN_COOKIE);
  login_redirect.cookies.delete(REFRESH_TOKEN_COOKIE);
  return login_redirect;
}

export const config = {
  matcher: [
    '/login',
    '/screen-wall/:path*',
    '/devices/:path*',
    '/device-groups/:path*',
    '/apk-packages/:path*',
    '/scripts/:path*',
    '/execution-jobs/:path*',
    '/execution-logs/:path*',
    '/settings/:path*',
  ],
};
