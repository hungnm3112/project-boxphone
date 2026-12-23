import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { apiPut } from '@/lib/api';
import { clear_auth_cookies } from '@/lib/auth_cookies';
import type { ChangePasswordPayload } from '@/types/auth';

export async function PUT(request: Request): Promise<NextResponse> {
  const body = (await request.json().catch(() => null)) as ChangePasswordPayload | null;
  if (!body?.old_password || !body?.new_password) {
    return NextResponse.json(
      {
        success: false,
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới',
      },
      { status: 400 },
    );
  }

  const result = await apiPut<{ _id: string; message: string }>(
    '/auth/password',
    body,
  );

  if (!result.success) {
    return NextResponse.json(result, { status: result.statusCode });
  }

  // Đổi mật khẩu thành công -> xóa cookie phiên hiện tại để đăng nhập lại
  const cookie_store = await cookies();
  clear_auth_cookies(cookie_store);

  return NextResponse.json(result);
}
