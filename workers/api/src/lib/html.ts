// 统一的 HTML 转义实现（原 og.ts / email.ts / routes/telegram.ts 3 处重复实现合并到这里）

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Telegram Bot API parse_mode=HTML 只支持 &lt; &gt; &amp; 三个实体，其余字符不转义
export function escapeTelegramHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
