import { ulid } from '@kl-album/shared';
import type { Env } from '../env';

export interface AuditEntry {
  tenantId?: string | null;
  userId?: string | null;
  action: string;
  target?: string | null;
  detail?: unknown;
}

export async function writeAudit(env: Env, entry: AuditEntry): Promise<void> {
  const id = `au_${ulid()}`;
  const detail =
    entry.detail === undefined || entry.detail === null
      ? null
      : typeof entry.detail === 'string'
        ? entry.detail
        : JSON.stringify(entry.detail);
  // 审计写入失败不应让已成功的业务变更返回 500：记录错误日志即可
  try {
    await env.DB.prepare(
      'INSERT INTO audit_logs (id, tenant_id, user_id, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(id, entry.tenantId ?? null, entry.userId ?? null, entry.action, entry.target ?? null, detail)
      .run();
  } catch (err) {
    console.error(
      '[audit] write failed:',
      entry.action,
      err instanceof Error ? err.message : String(err),
    );
  }
}
