import type { Dict } from '../i18n';
import type { PublicShop } from '../types';
import { IconClock, IconFlag, IconPin, IconTelegram } from '../icons';

interface FooterProps {
  shop: PublicShop;
  dict: Dict;
  onReport: () => void;
}

export function Footer({ shop, dict, onReport }: FooterProps) {
  const hasAddress = Boolean(shop.address);
  const hasHours = Boolean(shop.hours);
  const telegram = (shop.telegram ?? '').trim().replace(/^@/, '');
  const tgHref = telegram ? `https://t.me/${encodeURIComponent(telegram)}` : '';
  const mapHref =
    shop.map_url && /^https?:\/\//i.test(shop.map_url.trim()) ? shop.map_url.trim() : null;

  return (
    <footer class="footer">
      {hasAddress && (
        <div class="footer-row">
          <IconPin size={16} />
          <div>
            <span class="footer-label">{dict.address}</span>
            {mapHref ? (
              <a class="footer-link" href={mapHref} target="_blank" rel="noopener noreferrer">
                <span>{shop.address}</span>
                <span class="ext">· {dict.viewMap} ↗</span>
              </a>
            ) : (
              <span class="footer-value">{shop.address}</span>
            )}
          </div>
        </div>
      )}
      {hasHours && (
        <div class="footer-row">
          <IconClock size={16} />
          <div>
            <span class="footer-label">{dict.hours}</span>
            <span class="footer-value">{shop.hours}</span>
          </div>
        </div>
      )}
      {tgHref && (
        <div class="footer-row footer-row-tg">
          <IconTelegram size={16} />
          <div>
            <span class="footer-label">Telegram</span>
            <a class="footer-link" href={tgHref} target="_blank" rel="noopener noreferrer">
              <span>@{telegram}</span>
              <span class="ext">· {dict.chatTelegram} ↗</span>
            </a>
          </div>
        </div>
      )}
      {(hasAddress || hasHours || tgHref) && <div class="footer-divider" />}
      <button type="button" class="report-btn" onClick={onReport}>
        <IconFlag size={13} />
        {dict.report}
      </button>
    </footer>
  );
}
