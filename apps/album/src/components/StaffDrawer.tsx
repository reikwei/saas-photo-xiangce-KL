import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { buildWaMessage, type Dict } from '../i18n';
import type { Lang, PublicShop, PublicStaffItem } from '../types';
import { getDisplayStatus, gradientFor, statusText } from '../status';
import {
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconPlay,
  IconQQ,
  IconTelegram,
  IconWeChat,
  IconWhatsApp,
} from '../icons';

interface StaffDrawerProps {
  item: PublicStaffItem;
  shop: PublicShop;
  watermark?: string;
  lang: Lang;
  dict: Dict;
  now: number;
  onClose: () => void;
  onWhatsAppClick: () => void;
  onNotify: (message: string) => void;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-9999px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    area.setSelectionRange(0, area.value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function StaffDrawer({
  item,
  shop,
  watermark,
  lang,
  dict,
  now,
  onClose,
  onWhatsAppClick,
  onNotify,
}: StaffDrawerProps) {
  const [index, setIndex] = useState(0);
  const [ratio, setRatio] = useState<{ id: string; value: string } | null>(null);
  const [ended, setEnded] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [mutedHint, setMutedHint] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mutedHintTimer = useRef<number | null>(null);
  const media = item.media;
  const count = media.length;
  const safeIndex = count > 0 ? Math.min(index, count - 1) : 0;
  const current = count > 0 ? media[safeIndex] : null;
  const name = item.name?.trim() || item.code;
  const ds = getDisplayStatus(item, now);
  const label = statusText(dict, ds);
  const isPortraitVideo =
    current?.type === 'video' &&
    ratio?.id === current.id &&
    (() => {
      const [w, h] = ratio.value.split('/').map((part) => Number(part.trim()));
      return w > 0 && h > w;
    })();

  useEffect(() => {
    setIndex(0);
  }, [item.id]);

  useLayoutEffect(() => {
    setEnded(false);
    setBlocked(false);
    setMutedHint(false);
    if (mutedHintTimer.current != null) {
      window.clearTimeout(mutedHintTimer.current);
      mutedHintTimer.current = null;
    }
    if (!current || current.type !== 'video') return;
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    const start = async () => {
      try {
        video.muted = false;
        await video.play();
      } catch (error) {
        if (cancelled) return;
        if ((error as DOMException | undefined)?.name === 'AbortError') return;
        try {
          video.defaultMuted = true;
          video.muted = true;
          video.setAttribute('muted', '');
          await video.play();
          if (cancelled) return;
          setMutedHint(true);
          mutedHintTimer.current = window.setTimeout(() => {
            setMutedHint(false);
            mutedHintTimer.current = null;
          }, 3500);
        } catch (fallbackError) {
          if (cancelled) return;
          if ((fallbackError as DOMException | undefined)?.name === 'AbortError') return;
          setBlocked(true);
        }
      }
    };
    void start();
    return () => {
      cancelled = true;
      if (mutedHintTimer.current != null) {
        window.clearTimeout(mutedHintTimer.current);
        mutedHintTimer.current = null;
      }
    };
  }, [current?.id, current?.type]);

  const replay = () => {
    const video = videoRef.current;
    if (!video) return;
    setEnded(false);
    video.currentTime = 0;
    void video.play().catch(() => setEnded(true));
  };

  const playBlocked = () => {
    const video = videoRef.current;
    if (!video) return;
    setBlocked(false);
    video.defaultMuted = false;
    video.muted = false;
    video.removeAttribute('muted');
    void video.play().catch(() => setBlocked(true));
  };

  const go = (delta: number) => {
    if (count <= 1) return;
    setIndex((prev) => (prev + delta + count) % count);
  };

  const whatsapp = shop.whatsapp?.replace(/\D/g, '') ?? '';
  const waHref = whatsapp
    ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(buildWaMessage(lang, item.code, item.name))}`
    : '';
  const telegram = (shop.telegram ?? '').trim().replace(/^@/, '');
  const tgHref = telegram
    ? `https://t.me/${encodeURIComponent(telegram)}?text=${encodeURIComponent(buildWaMessage(lang, item.code, item.name))}`
    : '';
  const wechat = (shop.wechat ?? '').trim();
  const qq = (shop.qq ?? '').trim();
  const hasContact = Boolean(waHref || tgHref || wechat || qq);

  const copyWeChat = async () => {
    const ok = await copyText(wechat);
    onNotify(ok ? dict.wechatCopied : dict.copyFailed);
  };

  const copyQQ = async () => {
    const ok = await copyText(qq);
    onNotify(ok ? dict.qqCopied : dict.copyFailed);
  };

  return (
    <div class="drawer-backdrop" onClick={onClose}>
      <section
        class="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={`${item.code} ${name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div
          class={`carousel${isPortraitVideo ? ' is-portrait-video' : ''}`}
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            const start = touchStartX.current;
            touchStartX.current = null;
            if (start == null) return;
            const end = event.changedTouches[0]?.clientX ?? start;
            const delta = end - start;
            if (Math.abs(delta) > 40) go(delta < 0 ? 1 : -1);
          }}
        >
          <button type="button" class="drawer-close" onClick={onClose} aria-label={dict.close}>
            <IconClose size={18} />
          </button>
          {count > 1 && (
            <span class="carousel-count">
              {safeIndex + 1} / {count}
            </span>
          )}
          {mutedHint && (
            <span class="carousel-muted-hint" role="status">
              {dict.mutedHint}
            </span>
          )}
          <div
            class={`carousel-stage${current?.type === 'video' ? ' is-video' : ''}`}
            onContextMenu={(event) => event.preventDefault()}
          >
            {current && current.type === 'image' && (
              <img class="carousel-blur" src={current.url} alt="" aria-hidden="true" />
            )}
            {current ? (
              <div
                class="carousel-img-wrap"
                style={
                  ratio && ratio.id === current.id ? { aspectRatio: ratio.value } : undefined
                }
              >
                {current.type === 'video' ? (
                  <>
                    <video
                      key={current.id}
                      ref={videoRef}
                      class="carousel-media"
                      src={current.url}
                      controls
                      controlsList="nodownload"
                      draggable={false}
                      playsInline
                      preload="metadata"
                      onContextMenu={(event) => event.preventDefault()}
                      onPlay={() => {
                        setEnded(false);
                        setBlocked(false);
                      }}
                      onEnded={() => setEnded(true)}
                      onVolumeChange={(event) => {
                        if (!event.currentTarget.muted) setMutedHint(false);
                      }}
                      onLoadedMetadata={(event) => {
                        const video = event.currentTarget;
                        if (video.videoWidth > 0 && video.videoHeight > 0) {
                          setRatio({
                            id: current.id,
                            value: `${video.videoWidth} / ${video.videoHeight}`,
                          });
                        }
                      }}
                    />
                    {ended && (
                      <button
                        type="button"
                        class="carousel-replay"
                        data-testid="video-replay-btn"
                        aria-label={dict.replay}
                        onClick={(event) => {
                          event.stopPropagation();
                          replay();
                        }}
                      >
                        <IconPlay size={28} />
                      </button>
                    )}
                    {blocked && !ended && (
                      <button
                        type="button"
                        class="carousel-replay"
                        data-testid="video-play-btn"
                        aria-label={dict.play}
                        onClick={(event) => {
                          event.stopPropagation();
                          playBlocked();
                        }}
                      >
                        <IconPlay size={28} />
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <img
                      key={current.id}
                      class="carousel-media"
                      src={current.url}
                      alt={name}
                      draggable={false}
                      onLoad={(event) => {
                        const image = event.currentTarget;
                        if (image.naturalWidth > 0 && image.naturalHeight > 0) {
                          setRatio({
                            id: current.id,
                            value: `${image.naturalWidth} / ${image.naturalHeight}`,
                          });
                        }
                      }}
                    />
                    {watermark && (
                      <span class="wm" aria-hidden="true">
                        {watermark}
                      </span>
                    )}
                  </>
                )}
              </div>
            ) : (
              <div class="carousel-ph" style={{ background: gradientFor(`${item.code}${name}`) }}>
                <span class="ph-char">{name.charAt(0)}</span>
                <span class="ph-code">{item.code}</span>
              </div>
            )}
          </div>
          {count > 1 && (
            <>
              <button
                type="button"
                class="carousel-arrow left"
                onClick={() => go(-1)}
                aria-label={dict.prev}
              >
                <IconChevronLeft size={20} />
              </button>
              <button
                type="button"
                class="carousel-arrow right"
                onClick={() => go(1)}
                aria-label={dict.next}
              >
                <IconChevronRight size={20} />
              </button>
              <div class="carousel-dots">
                {media.map((m, i) => (
                  <button
                    key={m.id}
                    type="button"
                    class={`dot-btn ${i === safeIndex ? 'active' : ''}`}
                    aria-label={`${i + 1}/${count}`}
                    aria-current={i === safeIndex}
                    onClick={() => setIndex(i)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
        <div class="drawer-info">
          <div class="drawer-title-row">
            <span class="code-pill">{item.code}</span>
            <h2 class="drawer-name">{name}</h2>
            {item.zone_name && <span class="meta-zone">{item.zone_name}</span>}
            <span class={`status-pill ${ds.status}`}>
              <i class="dot" />
              {label}
            </span>
            {item.outcall === 1 && <span class="outcall-pill">{dict.outcall}</span>}
          </div>
          {item.bio && <p class="drawer-bio">{item.bio}</p>}
          {hasContact && (
            <div class="contact-row">
              {waHref && (
                <a
                  class="contact-btn wa"
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onWhatsAppClick}
                  aria-label={dict.bookWhatsApp}
                  title={dict.bookWhatsApp}
                  data-testid="contact-btn-wa"
                >
                  <IconWhatsApp size={24} />
                </a>
              )}
              {tgHref && (
                <a
                  class="contact-btn tg"
                  href={tgHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={dict.bookTelegram}
                  title={dict.bookTelegram}
                  data-testid="contact-btn-tg"
                >
                  <IconTelegram size={24} />
                </a>
              )}
              {wechat && (
                <button
                  type="button"
                  class="contact-btn wx"
                  onClick={() => void copyWeChat()}
                  aria-label={`${dict.contactWeChat} ${wechat}`}
                  title={dict.contactWeChat}
                  data-testid="contact-btn-wx"
                >
                  <IconWeChat size={24} />
                </button>
              )}
              {qq && (
                <button
                  type="button"
                  class="contact-btn qq"
                  onClick={() => void copyQQ()}
                  aria-label={`${dict.contactQQ} ${qq}`}
                  title={dict.contactQQ}
                  data-testid="contact-btn-qq"
                >
                  <IconQQ size={24} />
                </button>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
