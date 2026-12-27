import type { Dict } from '../i18n';
import type { PublicStaffItem } from '../types';
import { getDisplayStatus, gradientFor, statusText } from '../status';
import { IconPlay } from '../icons';

interface StaffCardProps {
  item: PublicStaffItem;
  now: number;
  dict: Dict;
  watermark?: string;
  onOpen: (id: string) => void;
}

export function StaffCard({ item, now, dict, watermark, onOpen }: StaffCardProps) {
  const name = item.name?.trim() || item.code;
  const cover = item.media[0];
  const ds = getDisplayStatus(item, now);
  const label = statusText(dict, ds);

  const open = () => onOpen(item.id);

  return (
    <article
      class="card"
      role="button"
      tabIndex={0}
      aria-label={`${item.code} ${name}`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
    >
      <div class="cover">
        {cover ? (
          cover.type === 'video' ? (
            <video
              class="cover-media"
              src={`${cover.url}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              aria-hidden="true"
            />
          ) : (
            <img class="cover-media" src={cover.url} alt={name} loading="lazy" decoding="async" />
          )
        ) : (
          <div class="cover-ph" style={{ background: gradientFor(`${item.code}${name}`) }}>
            <span class="ph-char">{name.charAt(0)}</span>
            <span class="ph-code">{item.code}</span>
          </div>
        )}
        {cover?.type === 'image' && watermark && (
          <span class="wm wm-card" aria-hidden="true">
            {watermark}
          </span>
        )}
        {cover?.type === 'video' && (
          <span class="play-hint" aria-hidden="true">
            <IconPlay size={18} />
          </span>
        )}
        <span class="badge-code">{item.code}</span>
        {item.outcall === 1 && <span class="badge-outcall">{dict.outcall}</span>}
        <span class={`badge-status ${ds.status}`}>
          <i class="dot" />
          {label}
        </span>
      </div>
      <div class="card-body">
        <div class="card-name">{name}</div>
        {item.zone_name && <div class="card-zone">{item.zone_name}</div>}
      </div>
    </article>
  );
}
