import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiPost } from '@/lib/api';
import { set_auth_cookies } from '@/lib/auth_cookies';
import type { BackendLoginResponse, LoginFormPayload } from '@/types/auth';

export async function POST(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as LoginFormPayload | null;
  if (!body?.username || !body?.password) {
    return NextResponse.json(
      {
        success: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu',
      },
      { status: 400 },
    );
  }

  const result = await apiPost<BackendLoginResponse>('/auth/login', body, {
    skip_auto_refresh: true,
  });

  if (!result.success) {
    return NextResponse.json(result, { status: result.statusCode });
  }

  const cookie_store = await cookies();
  set_auth_cookies(
    cookie_store,
    result.data.access_token,
    result.data.refresh_token,
  );

  // Chỉ trả hồ sơ người dùng về trình duyệt, giữ kín cặp token trong httpOnly Cookie
  return NextResponse.json({
    success: true,
    data: result.data.user,
  });
}
