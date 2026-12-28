import type { Dict } from '../i18n';

export type InAppBrowser = 'wechat' | 'qq' | null;

export function detectInAppBrowser(ua: string): InAppBrowser {
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/QQ\//i.test(ua) || (/MQQBrowser/i.test(ua) && /QQ/i.test(ua))) return 'qq';
  return null;
}

export function InAppBrowserHint({
  browser,
  dict,
}: {
  browser: Exclude<InAppBrowser, null>;
  dict: Dict;
}) {
  return (
    <div
      class="inapp-overlay"
      data-testid="inapp-hint"
      data-browser={browser}
      role="dialog"
      aria-modal="true"
      aria-label={dict.inAppTitle}
    >
      <svg class="inapp-arrow" viewBox="0 0 120 120" aria-hidden="true">
        <path
          d="M14 106 C 34 88, 66 70, 102 56"
          fill="none"
          stroke="currentColor"
          stroke-width="6"
          stroke-linecap="round"
        />
        <path
          d="M80 44 L 106 56 L 94 82"
          fill="none"
          stroke="currentColor"
          stroke-width="6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <div class="inapp-card">
        <div class="inapp-title">{dict.inAppTitle}</div>
        <p class="inapp-desc">{dict.inAppDesc}</p>
      </div>
    </div>
  );
}
