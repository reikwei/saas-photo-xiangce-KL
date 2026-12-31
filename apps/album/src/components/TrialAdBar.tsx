const AD_URL = 'https://www.welotg.com/';

export function TrialAdBar() {
  return (
    <a
      class="trial-ad"
      href={AD_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="trial-ad"
    >
      <img
        class="trial-ad-logo"
        src="/welologo.png"
        alt=""
        width={40}
        height={40}
        draggable={false}
      />
      <span class="trial-ad-copy">
        <span class="trial-ad-title">WeLo小圈 · 私密华人社交</span>
        <span class="trial-ad-sub">体验版推广展示 · 专业，旗舰版不展示推广。</span>
      </span>
      <span class="trial-ad-cta">
        立即体验 <span aria-hidden="true">›</span>
      </span>
    </a>
  );
}
