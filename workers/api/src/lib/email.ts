import type { Env } from '../env';
import { albumUrl, appBaseUrl } from './cf';

const DEFAULT_MAIL_FROM = 'KL Album <noreply@welotg.com>';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendWelcomeEmail(
  env: Env,
  opts: { to: string; shopName: string; contactName: string; slug: string },
): Promise<void> {
  const apiKey = (env.RESEND_API_KEY ?? '').trim();
  if (!apiKey) return;

  const from = (env.MAIL_FROM || DEFAULT_MAIL_FROM).trim();
  const adminUrl = `${appBaseUrl(env)}/app/`;
  const album = albumUrl(env, opts.slug);
  const shop = escapeHtml(opts.shopName);
  const contact = escapeHtml(opts.contactName);

  const html = `<!doctype html>
<html lang="zh">
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'PingFang SC','Microsoft YaHei',sans-serif;color:#18181b;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px;">
      <h1 style="margin:0 0 12px;font-size:22px;">欢迎使用 KL Album 相册</h1>
      <p style="margin:0 0 16px;line-height:1.6;">${contact} 你好，<strong>${shop}</strong> 的 14 天免费试用已开通。</p>
      <p style="margin:0 0 8px;line-height:1.6;"><strong>商家后台：</strong><a href="${adminUrl}">${adminUrl}</a></p>
      <p style="margin:0 0 20px;line-height:1.6;"><strong>相册地址：</strong><a href="${album}">${album}</a></p>
      <h2 style="margin:0 0 8px;font-size:16px;">3 步上线</h2>
      <ol style="margin:0 0 20px;padding-left:20px;line-height:1.8;">
        <li>登录商家后台，完善店铺信息（地址、WhatsApp、营业时间）。</li>
        <li>添加分区与技师，上传照片或视频。</li>
        <li>把相册链接发给客人，或在后台生成渠道码链接。</li>
      </ol>
      <p style="margin:0;color:#71717a;font-size:13px;line-height:1.6;">登录邮箱：${escapeHtml(opts.to)}<br/>如需协助，直接回复本邮件即可。</p>
    </div>
  </body>
</html>`;

  const text = `${opts.contactName} 你好，\n\n${opts.shopName} 的 14 天免费试用已开通。\n\n商家后台：${adminUrl}\n相册地址：${album}\n\n3 步上线：\n1. 登录商家后台，完善店铺信息（地址、WhatsApp、营业时间）。\n2. 添加分区与技师，上传照片或视频。\n3. 把相册链接发给客人，或在后台生成渠道码链接。\n\n登录邮箱：${opts.to}\n`;

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [opts.to],
        subject: '欢迎使用 KL Album 相册',
        html,
        text,
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      let body = '';
      try {
        body = (await res.text()).slice(0, 300);
      } catch {
        body = '';
      }
      console.error('[email] resend failed:', res.status, body);
    }
  } catch (err) {
    console.error('[email] resend error:', err instanceof Error ? err.message : String(err));
  }
}
