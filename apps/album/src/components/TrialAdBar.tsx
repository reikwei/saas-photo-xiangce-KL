const AD_URL = 'https://www.welotg.com/';
const AD_TEXT = 'www.welotg.com · 小圈联系 · 邀请码 8888';

export function TrialAdBar() {
  return (
    <a
      class="trial-ad"
      href={AD_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="trial-ad"
    >
      {AD_TEXT}
    </a>
  );
}
