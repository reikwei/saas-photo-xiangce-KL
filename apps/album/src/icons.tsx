interface IconProps {
  size?: number;
  class?: string;
}

function strokeProps(size: number, cls?: string) {
  return {
    class: cls,
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  } as const;
}

export function IconClose({ size = 20, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export function IconChevronLeft({ size = 20, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="m15 18-6-6 6-6" />
    </svg>
  );
}

export function IconChevronRight({ size = 20, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function IconPin({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function IconClock({ size = 16, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

export function IconFlag({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M5 21V4m0 0h11l-2 4 2 4H5" />
    </svg>
  );
}

export function IconOutcall({ size = 14, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M7 17 17 7M9 7h8v8" />
    </svg>
  );
}

export function IconPlay({ size = 18, class: cls }: IconProps) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.52.85l10.2-6.5a1 1 0 0 0 0-1.7L9.52 4.65A1 1 0 0 0 8 5.5Z" />
    </svg>
  );
}

export function IconCheck({ size = 28, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function IconPause({ size = 30, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <rect x="7" y="5" width="3.5" height="14" rx="1" />
      <rect x="13.5" y="5" width="3.5" height="14" rx="1" />
    </svg>
  );
}

export function IconSearch({ size = 30, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export function IconAlert({ size = 30, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M12 3 2.5 20h19L12 3Z" />
      <path d="M12 9v5M12 17.5v.01" />
    </svg>
  );
}

export function IconInbox({ size = 28, class: cls }: IconProps) {
  return (
    <svg {...strokeProps(size, cls)}>
      <path d="M4 13h4l1.5 3h5L16 13h4" />
      <path d="M5.5 5h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5l2.5-8Z" />
    </svg>
  );
}

export function IconTelegram({ size = 16, class: cls }: IconProps) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.7 3.3a1 1 0 0 0-1.05-.16L2.9 10.6a1 1 0 0 0 .05 1.87l4.4 1.5 1.66 5.3a1 1 0 0 0 1.7.36l2.44-2.6 4.3 3.16a1 1 0 0 0 1.58-.6l3.1-15.1a1 1 0 0 0-.43-1.19ZM9.9 14.2l-.5 3.1-1.1-3.5 9.2-6.6-7.6 7Z" />
    </svg>
  );
}

export function IconWhatsApp({ size = 20, class: cls }: IconProps) {
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}
