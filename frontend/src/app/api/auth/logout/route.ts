import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiPost } from '@/lib/api';
import {
  clear_auth_cookies,
  REFRESH_TOKEN_COOKIE,
} from '@/lib/auth_cookies';

export async function POST(): Promise<NextResponse> {
  const cookie_store = await cookies();
  const refresh_token = cookie_store.get(REFRESH_TOKEN_COOKIE)?.value;

  if (refresh_token) {
    await apiPost<{ message: string }>(
      '/auth/logout',
      { refresh_token },
      { skip_auto_refresh: true },
    );
  }

  clear_auth_cookies(cookie_store);
  return NextResponse.json({
    success: true,
    data: { message: 'Đăng xuất thành công' },
  });
}
