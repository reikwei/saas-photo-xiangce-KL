export interface ApiErrorIssue {
  path?: string;
  message?: string;
}

export class ApiError extends Error {
  status: number;
  code: string;
  resource?: string;
  issues?: ApiErrorIssue[];
  fields?: Record<string, string>;
  description?: string;

  constructor(
    status: number,
    code: string,
    resource?: string,
    issues?: ApiErrorIssue[],
    fields?: Record<string, string>,
    description?: string,
  ) {
    super(code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.resource = resource;
    this.issues = issues;
    this.fields = fields;
    this.description = description;
  }
}

type Handler = () => void;

let unauthorizedHandler: Handler | null = null;
let suspendedHandler: Handler | null = null;

export function setApiHandlers(handlers: { onUnauthorized?: Handler; onSuspended?: Handler }): void {
  if (handlers.onUnauthorized !== undefined) unauthorizedHandler = handlers.onUnauthorized;
  if (handlers.onSuspended !== undefined) suspendedHandler = handlers.onSuspended;
}

interface RequestOptions extends RequestInit {
  skipAuthRedirect?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { skipAuthRedirect, ...init } = options;
  let res: Response;
  try {
    res = await fetch(path, { credentials: 'same-origin', ...init });
  } catch {
    throw new ApiError(0, 'network_error');
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as {
      error?: string;
      resource?: string;
      issues?: ApiErrorIssue[];
      fields?: Record<string, string>;
      description?: string;
    };
    const code = body.error || `http_${res.status}`;
    if (res.status === 401 && !skipAuthRedirect) unauthorizedHandler?.();
    if (res.status === 403 && code === 'tenant_suspended') suspendedHandler?.();
    throw new ApiError(res.status, code, body.resource, body.issues, body.fields, body.description);
  }

  return data as T;
}

function jsonInit(method: string, body?: unknown): RequestOptions {
  if (body === undefined) return { method };
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

export const api = {
  get: <T>(path: string) => apiRequest<T>(path),
  post: <T>(path: string, body?: unknown) => apiRequest<T>(path, jsonInit('POST', body)),
  patch: <T>(path: string, body?: unknown) => apiRequest<T>(path, jsonInit('PATCH', body)),
  delete: <T>(path: string) => apiRequest<T>(path, { method: 'DELETE' }),
  upload: <T>(path: string, form: FormData) => apiRequest<T>(path, { method: 'POST', body: form }),
};

export function quotaMessage(resource?: string): string {
  switch (resource) {
    case 'staff':
      return '技师数量已达当前套餐上限，请下架部分技师或升级套餐';
    case 'photo':
      return '照片数量已达当前套餐上限，请先删除部分照片';
    case 'video':
      return '视频数量已达当前套餐上限，请先删除部分视频';
    case 'zone':
      return '分类数量已达当前套餐上限';
    default:
      return '已达到当前套餐配额上限';
  }
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'invalid_credentials':
        return '邮箱或密码错误，请重新输入';
      case 'rate_limited':
        return '尝试次数过多，请 1 分钟后再试';
      case 'account_disabled':
        return '账号已被停用，请联系店长';
      case 'unauthorized':
        return '登录已过期，请重新登录';
      case 'forbidden':
        return '当前账号没有权限执行此操作';
      case 'tenant_suspended':
        return '店铺已停用或已到期，当前为只读模式';
      case 'quota_exceeded':
        return quotaMessage(err.resource);
      case 'not_found':
        return '记录不存在或已被删除';
      case 'code_exists':
        return '技师编号已存在，请换一个编号';
      case 'email_exists':
        return '该邮箱已被使用';
      case 'email_taken':
        return '该邮箱已被使用，请换一个邮箱';
      case 'wrong_password':
        return '当前密码不正确';
      case 'invalid_state':
        return '当前状态不允许此操作，请刷新后重试';
      case 'telegram_send_failed':
        return '发送测试消息失败，请先在 Telegram 里给机器人发送 /start';
      case 'telegram_unavailable':
        return '暂时无法获取机器人信息，请稍后重试';
      case 'slug_taken':
        return '该子域名已被占用，请换一个';
      case 'domain_taken':
        return '该自定义域名已被其他租户使用';
      case 'owner_not_found':
        return '该租户没有可用的店长账号，无法代登录';
      case 'validation_failed':
        return '提交内容有误，请检查后重试';
      case 'invalid_credentials':
        return '邮箱或密码错误，请重新输入';
      case 'account_disabled':
        return '账号已被停用，请联系平台管理员';
      case 'invalid_zone':
        return '所选分类不存在，请刷新后重试';
      case 'invalid_staff':
        return '关联的技师不存在';
      case 'file_too_large':
        return '文件过大：图片需 ≤ 5MB，视频需 ≤ 20MB';
      case 'unsupported_type':
        return '不支持的文件格式：图片支持 JPG/PNG/WebP，视频支持 MP4/WebM/MOV';
      case 'invalid_request':
        return '提交内容有误，请检查后重试';
      case 'csrf_failed':
        return '请求校验失败，请刷新页面后重试';
      case 'internal_error':
        return '服务器开小差了，请稍后重试';
      case 'network_error':
        return '网络异常，请检查网络连接后重试';
      default:
        return `操作失败（${err.code}）`;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return '操作失败，请稍后重试';
}
