import { useState } from 'react';
import { copyText } from '../lib/hooks';
import { useToast } from '../context/ToastContext';
import { CheckIcon, CopyIcon, ExternalLinkIcon, LinkIcon } from './Icons';

export function AlbumLinks({ slug }: { slug: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState<string | null>(null);
  const subdomainUrl = `https://${slug}.welotg.com`;
  const pathUrl = `${window.location.origin}/${slug}`;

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

  const rows = [
    { key: 'sub', label: '正式地址', url: subdomainUrl, link: true },
    { key: 'path', label: '当前域名路径', url: pathUrl, link: false },
  ];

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
            {row.link ? (
              <a
                href={row.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white text-xs font-medium text-zinc-700 transition active:bg-zinc-100"
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                打开相册
              </a>
            ) : null}
          </div>
        </div>
      ))}
    </div>
  );
}
