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
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.key} className="flex flex-wrap items-center gap-2 rounded-xl bg-zinc-50 p-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <LinkIcon className="h-4 w-4 shrink-0 text-zinc-400" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-zinc-500">{row.label}</p>
              <p className="truncate font-mono text-sm text-zinc-800">{row.url}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {row.link ? (
              <a
                href={row.url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg p-2 text-zinc-500 transition hover:bg-white hover:text-zinc-800"
                title="打开相册"
              >
                <ExternalLinkIcon className="h-4 w-4" />
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => handleCopy(row.key, row.url)}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50"
            >
              {copied === row.key ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 text-emerald-600" />
                  已复制
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5" />
                  复制
                </>
              )}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
