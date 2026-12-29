import { useCallback, useEffect, useRef, useState } from 'react';
import { toDataURL } from 'qrcode';
import { useToast } from '../context/ToastContext';
import { DownloadIcon, SpinnerIcon, XIcon } from './Icons';

interface GradientStop {
  at: number;
  color: string;
}

interface PosterTheme {
  id: 'red' | 'dark' | 'gold';
  label: string;
  bg: string;
  overlay: GradientStop[];
  brandBg: string;
  brandBorder: string;
  brandColor: string;
  titleColor: string;
  accent: string;
  subColor: string;
  qrRing: string;
  qrCaptionColor: string;
  qrUrlColor: string;
}

const THEMES: PosterTheme[] = [
  {
    id: 'red',
    label: '红韵',
    bg: '/app/site/staff-1.jpg',
    overlay: [
      { at: 0, color: 'rgba(76,5,25,0.42)' },
      { at: 0.3, color: 'rgba(76,5,25,0.08)' },
      { at: 0.5, color: 'rgba(76,5,25,0.32)' },
      { at: 0.7, color: 'rgba(76,5,25,0.86)' },
      { at: 1, color: 'rgba(42,2,12,0.98)' },
    ],
    brandBg: 'rgba(255,255,255,0.16)',
    brandBorder: 'rgba(255,255,255,0.35)',
    brandColor: '#ffffff',
    titleColor: '#ffffff',
    accent: '#fecdd9',
    subColor: '#fecdd9',
    qrRing: 'rgba(253,164,189,0.8)',
    qrCaptionColor: '#881337',
    qrUrlColor: '#be123c',
  },
  {
    id: 'dark',
    label: '鎏金',
    bg: '/app/site/staff-2.jpg',
    overlay: [
      { at: 0, color: 'rgba(9,9,11,0.5)' },
      { at: 0.3, color: 'rgba(9,9,11,0.06)' },
      { at: 0.5, color: 'rgba(9,9,11,0.42)' },
      { at: 0.7, color: 'rgba(9,9,11,0.9)' },
      { at: 1, color: 'rgba(9,9,11,0.99)' },
    ],
    brandBg: 'rgba(0,0,0,0.45)',
    brandBorder: 'rgba(212,175,55,0.65)',
    brandColor: '#f5e6c8',
    titleColor: '#f5e6c8',
    accent: '#d4af37',
    subColor: '#e7d7b4',
    qrRing: 'rgba(212,175,55,0.85)',
    qrCaptionColor: '#27272a',
    qrUrlColor: '#8a6a1f',
  },
  {
    id: 'gold',
    label: '暖金',
    bg: '/app/site/staff-3.jpg',
    overlay: [
      { at: 0, color: 'rgba(69,26,3,0.45)' },
      { at: 0.3, color: 'rgba(69,26,3,0.08)' },
      { at: 0.5, color: 'rgba(69,26,3,0.42)' },
      { at: 0.7, color: 'rgba(69,26,3,0.88)' },
      { at: 1, color: 'rgba(42,17,2,0.98)' },
    ],
    brandBg: 'rgba(69,26,3,0.55)',
    brandBorder: 'rgba(252,211,77,0.65)',
    brandColor: '#fffbeb',
    titleColor: '#fffbeb',
    accent: '#fcd34d',
    subColor: '#fde68a',
    qrRing: 'rgba(252,211,77,0.85)',
    qrCaptionColor: '#78350f',
    qrUrlColor: '#b45309',
  },
];

const BRAND_NAME = '樱花相册';
const BRAND_EN = 'SAKURA ALBUM';
const POSTER_SUB = '今日在岗相册 · 扫码即看';
const POSTER_CAPTION = '扫码打开今日在岗相册';

const POSTER_W = 360;
const POSTER_H = 480;
const EXPORT_SCALE = 3;

const FONT_SANS =
  '"Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_SERIF =
  '"Noto Serif SC", "Songti SC", "STSong", "SimSun", Georgia, "Times New Roman", serif';
const FONT_MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const qrCache = new Map<string, string>();

async function makeQr(url: string): Promise<string> {
  const cached = qrCache.get(url);
  if (cached) return cached;
  const data = await toDataURL(url, {
    width: 540,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#18181b', light: '#ffffff' },
  });
  qrCache.set(url, data);
  return data;
}

function overlayCss(theme: PosterTheme): string {
  return `linear-gradient(180deg, ${theme.overlay
    .map((stop) => `${stop.color} ${Math.round(stop.at * 100)}%`)
    .join(', ')})`;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`image load failed: ${src}`));
    img.src = src;
  });
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: number,
  family: string,
): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  ctx.font = `${weight} ${size}px ${family}`;
  return size;
}

function drawSpacedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  centerY: number,
  spacing: number,
  align: 'left' | 'center' | 'right',
) {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0) + spacing * Math.max(0, chars.length - 1);
  let cursor = align === 'left' ? x : align === 'center' ? x - total / 2 : x - total;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cursor, centerY);
    cursor += widths[i] + spacing;
  });
}

async function renderPosterPng(
  theme: PosterTheme,
  url: string,
  shopName: string,
  qrDataUrl: string,
): Promise<Blob> {
  const [bgImg, logoImg, qrImg] = await Promise.all([
    loadImage(theme.bg),
    loadImage('/app/logo.png'),
    loadImage(qrDataUrl),
  ]);
  const u = (v: number) => v * EXPORT_SCALE;
  const W = u(POSTER_W);
  const H = u(POSTER_H);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  const imgRatio = bgImg.naturalWidth / bgImg.naturalHeight;
  const boxRatio = W / H;
  let dw = W;
  let dh = H;
  let dx = 0;
  if (imgRatio > boxRatio) {
    dw = H * imgRatio;
    dx = (W - dw) / 2;
  } else {
    dh = W / imgRatio;
  }
  ctx.drawImage(bgImg, dx, 0, dw, dh);

  const grad = ctx.createLinearGradient(0, 0, 0, H);
  for (const stop of theme.overlay) grad.addColorStop(stop.at, stop.color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  const chipX = u(14);
  const chipY = u(14);
  const chipH = u(24);
  const logoSize = u(16);
  ctx.font = `700 ${u(11)}px ${FONT_SANS}`;
  const brandW = ctx.measureText(BRAND_NAME).width;
  const chipW = u(10) + logoSize + u(6) + brandW + u(10);
  roundedRect(ctx, chipX, chipY, chipW, chipH, chipH / 2);
  ctx.fillStyle = theme.brandBg;
  ctx.fill();
  ctx.lineWidth = Math.max(1, u(1));
  ctx.strokeStyle = theme.brandBorder;
  ctx.stroke();
  ctx.save();
  roundedRect(ctx, chipX + u(10), chipY + (chipH - logoSize) / 2, logoSize, logoSize, u(4));
  ctx.clip();
  ctx.drawImage(logoImg, chipX + u(10), chipY + (chipH - logoSize) / 2, logoSize, logoSize);
  ctx.restore();
  ctx.fillStyle = theme.brandColor;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(BRAND_NAME, chipX + u(10) + logoSize + u(6), chipY + chipH / 2 + u(1));

  ctx.font = `700 ${u(9)}px ${FONT_SANS}`;
  ctx.fillStyle = theme.accent;
  drawSpacedText(ctx, BRAND_EN, W - u(14), chipY + chipH / 2, u(2), 'right');

  const cardW = u(200);
  const cardH = u(164);
  const cardX = (W - cardW) / 2;
  const cardY = H - u(16) - cardH;

  roundedRect(ctx, cardX - u(3), cardY - u(3), cardW + u(6), cardH + u(6), u(19));
  ctx.fillStyle = theme.qrRing;
  ctx.fill();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = u(18);
  ctx.shadowOffsetY = u(8);
  roundedRect(ctx, cardX, cardY, cardW, cardH, u(16));
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const qrSize = u(108);
  ctx.drawImage(qrImg, cardX + (cardW - qrSize) / 2, cardY + u(12), qrSize, qrSize);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.qrCaptionColor;
  fitFont(ctx, POSTER_CAPTION, cardW - u(20), u(12), u(10), 700, FONT_SANS);
  ctx.fillText(POSTER_CAPTION, W / 2, cardY + u(133.5));

  const urlText = url.replace(/^https?:\/\//, '');
  ctx.fillStyle = theme.qrUrlColor;
  fitFont(ctx, urlText, cardW - u(20), u(9), u(7), 500, FONT_MONO);
  ctx.fillText(urlText, W / 2, cardY + u(148.5));

  roundedRect(ctx, W / 2 - u(16), cardY - u(37), u(32), u(3), u(1.5));
  ctx.fillStyle = theme.accent;
  ctx.fill();

  ctx.fillStyle = theme.subColor;
  ctx.font = `500 ${u(11)}px ${FONT_SANS}`;
  drawSpacedText(ctx, POSTER_SUB, W / 2, cardY - u(20), u(1.3), 'center');

  ctx.save();
  ctx.fillStyle = theme.titleColor;
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = u(6);
  ctx.shadowOffsetY = u(2);
  fitFont(ctx, shopName, W - u(32), u(24), u(14), 700, FONT_SERIF);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shopName, W / 2, cardY - u(54));
  ctx.restore();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))),
      'image/png',
    );
  });
}

function Poster({
  theme,
  url,
  qrDataUrl,
  shopName,
}: {
  theme: PosterTheme;
  url: string;
  qrDataUrl: string | null;
  shopName: string;
}) {
  return (
    <div
      className="relative aspect-[3/4] w-full select-none overflow-hidden rounded-2xl bg-zinc-900 shadow-2xl"
      data-testid={`album-poster-${theme.id}`}
    >
      <img
        src={theme.bg}
        alt=""
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <div className="absolute inset-0" style={{ background: overlayCss(theme) }} />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-3.5 pt-3.5">
        <span
          className="inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-[11px] font-bold backdrop-blur-sm"
          style={{
            background: theme.brandBg,
            border: `1px solid ${theme.brandBorder}`,
            color: theme.brandColor,
          }}
        >
          <img src="/app/logo.png" alt="" className="h-4 w-4 rounded-[4px]" />
          {BRAND_NAME}
        </span>
        <span className="text-[9px] font-bold tracking-[0.22em]" style={{ color: theme.accent }}>
          {BRAND_EN}
        </span>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center px-4 pb-4 text-center">
        <p
          className="max-w-full truncate font-display text-[24px] leading-[28px] font-bold"
          style={{ color: theme.titleColor, textShadow: '0 2px 6px rgba(0,0,0,0.35)' }}
        >
          {shopName}
        </p>
        <span
          className="mt-1.5 block h-[3px] w-8 rounded-full"
          style={{ background: theme.accent }}
        />
        <p
          className="mt-1.5 text-[11px] leading-4 font-medium tracking-[0.12em]"
          style={{ color: theme.subColor }}
        >
          {POSTER_SUB}
        </p>
        <div
          className="mt-3 w-[200px] rounded-2xl bg-white px-2.5 pt-3 pb-2.5"
          style={{ boxShadow: `0 0 0 3px ${theme.qrRing}, 0 8px 24px rgba(0,0,0,0.35)` }}
        >
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`相册二维码 ${url}`}
              data-testid={`album-poster-qr-${theme.id}`}
              draggable={false}
              className="mx-auto block h-[108px] w-[108px]"
            />
          ) : (
            <div className="mx-auto flex h-[108px] w-[108px] items-center justify-center">
              <SpinnerIcon className="h-5 w-5 text-zinc-400" />
            </div>
          )}
          <p
            className="mt-1.5 text-[12px] leading-[15px] font-bold"
            style={{ color: theme.qrCaptionColor }}
          >
            {POSTER_CAPTION}
          </p>
          <p
            className="mt-0.5 truncate font-mono text-[9px] leading-[11px]"
            style={{ color: theme.qrUrlColor }}
          >
            {url.replace(/^https?:\/\//, '')}
          </p>
        </div>
      </div>
    </div>
  );
}

interface AlbumQrSheetProps {
  open: boolean;
  onClose: () => void;
  url: string;
  shopName: string;
}

export function AlbumQrSheet({ open, onClose, url, shopName }: AlbumQrSheetProps) {
  const toast = useToast();
  const [index, setIndex] = useState(0);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setIndex(0);
    const el = trackRef.current;
    if (el) el.scrollLeft = 0;
    closeBtnRef.current?.focus({ preventScroll: true });
    setQrDataUrl(null);
    makeQr(url)
      .then((data) => {
        if (!cancelled) setQrDataUrl(data);
      })
      .catch(() => {
        if (!cancelled) toast.error('二维码生成失败，请关闭后重试');
      });
    return () => {
      cancelled = true;
    };
  }, [open, url, toast]);

  const go = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(THEMES.length - 1, next));
    const el = trackRef.current;
    if (el) el.scrollTo({ left: clamped * el.clientWidth, behavior: 'smooth' });
    setIndex(clamped);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(index - 1);
      else if (e.key === 'ArrowRight') go(index + 1);
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose, index, go]);

  const handleScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el || !el.clientWidth) return;
    const next = Math.max(
      0,
      Math.min(THEMES.length - 1, Math.round(el.scrollLeft / el.clientWidth)),
    );
    setIndex(next);
  }, []);

  const handleSave = async () => {
    if (!qrDataUrl || saving) return;
    setSaving(true);
    try {
      const blob = await renderPosterPng(THEMES[index], url, shopName, qrDataUrl);
      const href = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = href;
      a.download = `樱花相册-${shopName}-海报${index + 1}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 5000);
      toast.success('海报已保存，可直接发给客人');
    } catch {
      toast.error('保存失败，请长按海报截图保存');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="分享相册二维码"
      data-testid="album-qr-sheet"
    >
      <div
        className="animate-fade-in absolute inset-0 bg-zinc-950/75 backdrop-blur-[2px]"
        onClick={onClose}
        data-testid="album-qr-backdrop"
      />
      <div className="animate-drawer-up relative z-10 flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-zinc-950 shadow-2xl sm:max-w-[420px] sm:rounded-3xl">
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/25" />
        </div>
        <div className="flex items-start justify-between gap-3 px-5 pt-2 pb-2 sm:pt-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-white">分享相册二维码</h2>
            <p className="mt-0.5 text-[11px] leading-4 text-white/60">
              左右滑动切换 3 张海报 · 截图或保存图片发给客人
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            data-testid="album-qr-close"
            aria-label="关闭"
            className="-mt-1 -mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white/80 transition active:bg-white/10 sm:hover:bg-white/10 sm:hover:text-white"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div
            ref={trackRef}
            onScroll={handleScroll}
            data-testid="album-qr-track"
            className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {THEMES.map((theme) => (
              <div key={theme.id} className="w-full shrink-0 snap-center px-1 py-1">
                <Poster theme={theme} url={url} qrDataUrl={qrDataUrl} shopName={shopName} />
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center justify-center gap-2">
            {THEMES.map((theme, i) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => go(i)}
                data-testid={`album-qr-dot-${theme.id}`}
                aria-label={`第 ${i + 1} 张海报：${theme.label}`}
                aria-pressed={index === i}
                className={`h-2 rounded-full transition-all ${
                  index === i ? 'w-6 bg-white' : 'w-2 bg-white/30'
                }`}
              />
            ))}
          </div>
          <div className="mt-3">
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={!qrDataUrl || saving}
              data-testid="album-qr-save"
              className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-white text-[13px] font-semibold text-zinc-900 transition active:bg-zinc-200 disabled:opacity-60"
            >
              {saving ? (
                <SpinnerIcon className="h-4 w-4" />
              ) : (
                <DownloadIcon className="h-4 w-4" />
              )}
              {saving ? '正在生成海报…' : '保存当前海报'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
