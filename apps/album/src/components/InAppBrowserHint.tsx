import type { Dict } from '../i18n';

const DISMISS_KEY = 'kl_album_inapp_dismissed';

export type InAppBrowser = 'wechat' | 'qq' | null;

export function detectInAppBrowser(ua: string): InAppBrowser {
  if (/MicroMessenger/i.test(ua)) return 'wechat';
  if (/QQ\//i.test(ua) || (/MQQBrowser/i.test(ua) && /QQ/i.test(ua))) return 'qq';
  return null;
}

export function readInAppDismissed(): boolean {
  try {
    return sessionStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export function InAppBrowserHint({
  browser,
  dict,
  onContinue,
}: {
  browser: Exclude<InAppBrowser, null>;
  dict: Dict;
  onContinue: () => void;
}) {
  const dismiss = () => {
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // storage may be unavailable
    }
    onContinue();
  };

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
          d="M14 106 C 30 66, 56 38, 96 18"
          fill="none"
          stroke="currentColor"
          stroke-width="6"
          stroke-linecap="round"
        />
        <path
          d="M72 14 L 100 16 L 98 44"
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
        <button
          type="button"
          class="inapp-continue"
          data-testid="inapp-continue"
          onClick={dismiss}
        >
          {dict.inAppContinue}
        </button>
      </div>
    </div>
  );
}
