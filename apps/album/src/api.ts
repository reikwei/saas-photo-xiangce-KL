import type {
  PublicGateResponse,
  PublicShopResponse,
  PublicStaffListResponse,
  PublicStatusResponse,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, 'network_error');
  }
  if (!res.ok) {
    let code = 'http_error';
    try {
      const body = (await res.json()) as { error?: unknown };
      if (body && typeof body.error === 'string') code = body.error;
    } catch {
      // non-JSON error body
    }
    throw new ApiError(res.status, code);
  }
  try {
    return (await res.json()) as T;
  } catch {
    throw new ApiError(res.status, 'bad_response');
  }
}

function publicBase(slug: string): string {
  return `/api/public/${encodeURIComponent(slug)}`;
}

export function resolveHost(host: string): Promise<{ slug: string }> {
  return request<{ slug: string }>(`/api/public/resolve?host=${encodeURIComponent(host)}`);
}

export function fetchGate(slug: string): Promise<PublicGateResponse> {
  return request<PublicGateResponse>(`${publicBase(slug)}/gate`);
}

export interface UnlockResult {
  ok: boolean;
  locked?: boolean;
  retry_after?: number;
  error?: string;
  status: number;
}

export async function unlockAlbum(slug: string, password: string): Promise<UnlockResult> {
  let res: Response;
  try {
    res = await fetch(`${publicBase(slug)}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  } catch {
    return { ok: false, error: 'network_error', status: 0 };
  }
  type UnlockBody = { ok?: unknown; locked?: unknown; retry_after?: unknown; error?: unknown };
  let data: UnlockBody | null = null;
  try {
    data = (await res.json()) as UnlockBody;
  } catch {
    data = null;
  }
  return {
    ok: res.ok && data?.ok !== false,
    locked: Boolean(data?.locked),
    retry_after: typeof data?.retry_after === 'number' ? data.retry_after : undefined,
    error: typeof data?.error === 'string' ? data.error : undefined,
    status: res.status,
  };
}

export function fetchShop(slug: string): Promise<PublicShopResponse> {
  return request<PublicShopResponse>(publicBase(slug));
}

export function fetchStaff(
  slug: string,
  opts: { zone?: string | null; outcall?: boolean; page?: number },
): Promise<PublicStaffListResponse> {
  const query = new URLSearchParams();
  if (opts.zone) query.set('zone', opts.zone);
  if (opts.outcall) query.set('outcall', '1');
  query.set('page', String(opts.page ?? 1));
  return request<PublicStaffListResponse>(`${publicBase(slug)}/staff?${query.toString()}`);
}

export function fetchStatus(slug: string): Promise<PublicStatusResponse> {
  return request<PublicStatusResponse>(`${publicBase(slug)}/status`);
}

export function postReport(
  slug: string,
  payload: { reason: string; detail: string; contact: string; staff_id?: string },
): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`${publicBase(slug)}/report`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function postTrack(
  slug: string,
  payload: { event: string; chan?: string },
): Promise<{ ok: boolean }> {
  return request<{ ok: boolean }>(`${publicBase(slug)}/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

const VISIT_PARAM_RE = /^[A-Za-z0-9_.-]{1,64}$/;

function hasStaffMarkerCookie(): boolean {
  try {
    return document.cookie
      .split(';')
      .some((part) => part.trim() === 'kl_staff=1');
  } catch {
    return false;
  }
}

function cleanVisitParam(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return VISIT_PARAM_RE.test(trimmed) ? trimmed : undefined;
}

export function postVisit(
  slug: string,
  payload: {
    event: 'home_view' | 'detail_view';
    staff_id?: string;
    chan?: string | null;
    sid?: string | null;
  },
): void {
  if (hasStaffMarkerCookie()) return;
  const body: Record<string, string> = { event: payload.event };
  if (payload.staff_id) body.staff_id = payload.staff_id;
  const chan = cleanVisitParam(payload.chan);
  const sid = cleanVisitParam(payload.sid);
  if (chan) body.chan = chan;
  if (sid) body.sid = sid;
  const url = `${publicBase(slug)}/visit`;
  const text = JSON.stringify(body);
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([text], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) return;
    }
  } catch {
    // fall through to fetch
  }
  try {
    void fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: text,
      keepalive: true,
    }).catch(() => {
      // visit reporting must never affect the page
    });
  } catch {
    // ignore
  }
}
