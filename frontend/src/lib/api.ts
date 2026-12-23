import { cookies } from 'next/headers';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  set_auth_cookies,
} from '@/lib/auth_cookies';
import type {
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  BffResult,
} from '@/types/api';
import type { BackendTokenPair } from '@/types/auth';

const DEFAULT_API_BASE_URL = 'http://localhost:1860/api/v1';

export { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE };

export interface ApiRequestOptions {
  query?: Record<string, string | number | boolean | null | undefined>;
  headers?: Record<string, string>;
  tags?: string[];
  cache?: RequestCache;
  token_override?: string;
  skip_auto_refresh?: boolean;
}

export function build_backend_url(
  endpoint: string,
  query?: ApiRequestOptions['query'],
): string {
  const base_url = (
    process.env.NEXT_PUBLIC_API_URL ?? DEFAULT_API_BASE_URL
  ).replace(/\/+$/, '');

  // Chống lỗi lặp /api/v1/api/v1 khi truyền nhầm tiền tố
  const clean_path = endpoint
    .replace(/^\/?api\/v1(?=\/|$)/, '')
    .replace(/^\/+/, '');

  const url = new URL(`${base_url}/${clean_path}`);
  if (query) {
    for (const [key, val] of Object.entries(query)) {
      if (val !== undefined && val !== null && String(val).length > 0) {
        url.searchParams.set(key, String(val));
      }
    }
  }
  return url.toString();
}

async function try_rotate_tokens_from_cookie(): Promise<string | null> {
  try {
    const cookie_store = await cookies();
    const refresh_token = cookie_store.get(REFRESH_TOKEN_COOKIE)?.value;
    if (!refresh_token) {
      return null;
    }

    const refresh_url = build_backend_url('/auth/refresh-token');
    const res = await fetch(refresh_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token }),
      cache: 'no-store',
    });

    if (!res.ok) {
      return null;
    }

    const json = (await res.json().catch(() => null)) as
      | ApiSuccessEnvelope<BackendTokenPair>
      | null;
    const pair = json?.data;
    if (!pair?.access_token || !pair?.refresh_token) {
      return null;
    }

    // Trong Server Action / Route Handler được phép cập nhật lại cookie mới
    try {
      set_auth_cookies(cookie_store, pair.access_token, pair.refresh_token);
    } catch {
      // Trong Server Component chỉ đọc, proxy.ts đã chịu trách nhiệm xoay vòng trước đó
    }

    return pair.access_token;
  } catch {
    return null;
  }
}

async function resolve_bearer_token(
  token_override?: string,
): Promise<string | null> {
  if (token_override) {
    return token_override;
  }
  try {
    const cookie_store = await cookies();
    return cookie_store.get(ACCESS_TOKEN_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

async function execute_backend_request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  endpoint: string,
  body?: unknown,
  options: ApiRequestOptions = {},
): Promise<BffResult<T>> {
  const target_url = build_backend_url(endpoint, options.query);
  const access_token = await resolve_bearer_token(options.token_override);

  const is_form_data =
    typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    ...(is_form_data ? {} : { 'Content-Type': 'application/json' }),
    ...(access_token ? { Authorization: `Bearer ${access_token}` } : {}),
    ...(options.headers ?? {}),
  };

  try {
    const res = await fetch(target_url, {
      method,
      headers,
      body:
        body === undefined
          ? undefined
          : is_form_data
            ? body
            : JSON.stringify(body),
      cache: options.cache ?? 'no-store',
      ...(options.tags ? { next: { tags: options.tags } } : {}),
    });

    if (
      res.status === 401 &&
      !options.skip_auto_refresh &&
      !options.token_override &&
      !endpoint.startsWith('/auth/')
    ) {
      const fresh_access_token = await try_rotate_tokens_from_cookie();
      if (fresh_access_token) {
        return execute_backend_request<T>(method, endpoint, body, {
          ...options,
          token_override: fresh_access_token,
          skip_auto_refresh: true,
        });
      }
    }

    const parsed_json = (await res.json().catch(() => null)) as
      | ApiSuccessEnvelope<T>
      | ApiErrorEnvelope
      | null;

    if (!res.ok) {
      const err_obj =
        parsed_json && 'error' in parsed_json ? parsed_json.error : undefined;
      return {
        success: false,
        statusCode: res.status,
        code: err_obj?.code ?? 'REQUEST_FAILED',
        message: err_obj?.message ?? 'Yêu cầu tới máy chủ thất bại',
        details: err_obj?.details,
      };
    }

    if (parsed_json && 'data' in parsed_json) {
      return {
        success: true,
        data: parsed_json.data,
      };
    }

    return {
      success: true,
      data: parsed_json as T,
    };
  } catch {
    return {
      success: false,
      statusCode: 502,
      code: 'BACKEND_UNREACHABLE',
      message: 'Không thể kết nối tới máy chủ Backend trong mạng LAN',
    };
  }
}

export async function apiGet<T>(
  endpoint: string,
  options?: ApiRequestOptions,
): Promise<BffResult<T>> {
  return execute_backend_request<T>('GET', endpoint, undefined, options);
}

export async function apiPost<T>(
  endpoint: string,
  body?: unknown,
  options?: ApiRequestOptions,
): Promise<BffResult<T>> {
  return execute_backend_request<T>('POST', endpoint, body, options);
}

export async function apiPut<T>(
  endpoint: string,
  body?: unknown,
  options?: ApiRequestOptions,
): Promise<BffResult<T>> {
  return execute_backend_request<T>('PUT', endpoint, body, options);
}

export async function apiDelete<T>(
  endpoint: string,
  options?: ApiRequestOptions,
): Promise<BffResult<T>> {
  return execute_backend_request<T>('DELETE', endpoint, undefined, options);
}
