import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  ACCESS_TOKEN_COOKIE,
  build_backend_url,
  REFRESH_TOKEN_COOKIE,
} from '@/lib/api';
import { set_auth_cookies } from '@/lib/auth_cookies';
import type { ApiSuccessEnvelope } from '@/types/api';
import type { BackendTokenPair } from '@/types/auth';

interface DuplexRequestInit extends RequestInit {
  duplex?: 'half';
}

async function resolve_fresh_access_token(): Promise<string | null> {
  const cookie_store = await cookies();
  const existing = cookie_store.get(ACCESS_TOKEN_COOKIE)?.value;
  if (existing) return existing;

  const refresh_token = cookie_store.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refresh_token) return null;

  const res = await fetch(build_backend_url('/auth/refresh-token'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token }),
    cache: 'no-store',
  });
  if (!res.ok) return null;

  const json = (await res.json().catch(() => null)) as
    | ApiSuccessEnvelope<BackendTokenPair>
    | null;
  if (!json?.data?.access_token || !json.data.refresh_token) return null;

  set_auth_cookies(
    cookie_store,
    json.data.access_token,
    json.data.refresh_token,
  );
  return json.data.access_token;
}

/**
 * Streaming BFF Multipart Upload Proxy -> Backend `POST /api/v1/apk-packages` (#28).
 * Forwards the raw `ReadableStream` directly (`duplex: 'half'`) so `.apk` files up to 300MB
 * stream straight to Backend disk without hitting Next.js Server Action body limits.
 */
export async function POST(req: Request): Promise<NextResponse> {
  const content_type = req.headers.get('content-type') ?? '';
  if (!content_type.toLowerCase().includes('multipart/form-data') || !req.body) {
    return NextResponse.json(
      {
        error: {
          code: 'INVALID_APK_FILE',
          message: 'Yêu cầu tải lên phải có định dạng multipart/form-data',
        },
      },
      { status: 400 },
    );
  }

  const access_token = await resolve_fresh_access_token();
  if (!access_token) {
    return NextResponse.json(
      {
        error: {
          code: 'UNAUTHORIZED',
          message: 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại',
        },
      },
      { status: 401 },
    );
  }

  const content_length = req.headers.get('content-length');
  const forward_init: DuplexRequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': content_type,
      Authorization: `Bearer ${access_token}`,
      ...(content_length ? { 'Content-Length': content_length } : {}),
    },
    body: req.body,
    duplex: 'half',
    cache: 'no-store',
  };

  try {
    const upstream = await fetch(build_backend_url('/apk-packages'), forward_init);
    const payload: unknown = await upstream.json().catch(() => ({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Phản hồi từ máy chủ lưu trữ APK không hợp lệ',
      },
    }));

    if (upstream.ok) {
      revalidatePath('/apk-packages');
      revalidatePath('/scripts');
    }

    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: 'BACKEND_UNREACHABLE',
          message: 'Không thể kết nối tới máy chủ Backend khi tải lên tệp .apk',
        },
      },
      { status: 502 },
    );
  }
}
