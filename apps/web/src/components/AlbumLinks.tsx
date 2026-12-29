import { useState } from 'react';
import { copyText } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { AlbumQrSheet } from './AlbumQrSheet';
import { CheckIcon, CopyIcon, LinkIcon, QrIcon } from './Icons';

export function AlbumLinks({ slug, shopName }: { slug: string; shopName: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const subdomainUrl = `https://${slug}.welotg.com`;

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(key);
      toast.success('已复制相册地址');
      window.setTimeout(() => setCopied((cur) => (cur === key ? null : cur)), 1800);
    } else {
      toast.error('复制失败，请手动选择文本复制');
    }
  };

  const rows = [{ key: 'sub', label: '客人访问地址', url: subdomainUrl }];

  return (
    <div className="space-y-2.5">
      {rows.map((row) => (
        <div key={row.key} className="rounded-xl bg-zinc-50 p-3">
          <div className="flex items-center gap-1.5">
            <LinkIcon className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <p className="text-[11px] font-medium text-zinc-500">{row.label}</p>
          </div>
          <p className="mt-1 break-all font-mono text-[13px] leading-5 text-zinc-800">{row.url}</p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleCopy(row.key, row.url)}
              data-testid={`album-copy-${row.key}`}
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 transition active:bg-zinc-100"
            >
              {copied === row.key ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  已复制
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" />
                  复制链接
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              data-testid="album-qr-btn"
              className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium whitespace-nowrap text-zinc-700 transition active:bg-zinc-100"
            >
              <QrIcon className="h-3.5 w-3.5" />
              分享相册二维码
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-5 text-zinc-500">复制链接发给客人（记得告知密码）</p>
        </div>
      ))}
      <AlbumQrSheet
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        url={subdomainUrl}
        shopName={shopName}
      />
    </div>
  );
}
