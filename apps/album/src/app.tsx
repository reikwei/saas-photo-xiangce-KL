import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ApiError, fetchGate, fetchShop, fetchStaff, fetchStatus, postTrack, postVisit, resolveHost } from './api';
import type {
  Lang,
  PublicShopResponse,
  PublicStaffItem,
  PublicStatusResponse,
} from './types';
import { resolveChan, resolveRoute, resolveSid } from './slug';
import {
  LANG_STORAGE_KEY,
  applyDocumentLang,
  dictFor,
  fmt,
  parseLanguages,
  pickInitialLang,
} from './i18n';
import { Header } from './components/Header';
import { StaffCard } from './components/StaffCard';
import { StaffDrawer } from './components/StaffDrawer';
import { Footer } from './components/Footer';
import { Gate } from './components/Gate';
import {
  InAppBrowserHint,
  detectInAppBrowser,
  type InAppBrowser,
} from './components/InAppBrowserHint';
import { ReportModal } from './components/ReportModal';
import { StateView } from './components/StateView';
import { IconInbox } from './icons';

type PageState = 'loading' | 'ready' | 'locked' | 'suspended' | 'notfound' | 'error';

const POLL_INTERVAL_MS = 60000;

function readSavedLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return saved === 'en' || saved === 'ms' ? saved : 'zh';
  } catch {
    return 'zh';
  }
}

function SkeletonGrid() {
  return (
    <div class="grid" aria-hidden="true">
      {Array.from({ length: 6 }).map((_, index) => (
        <div class="card skeleton-card" key={index}>
          <div class="cover skeleton" />
          <div class="card-body">
            <div class="line skeleton" />
            <div class="line short skeleton" />
          </div>
        </div>
      ))}
    </div>
  );
}

function LoadingShell() {
  return (
    <div class="page">
      <header class="topbar">
        <div class="topbar-inner">
          <div class="topbar-row">
            <div class="brand-skeleton skeleton" />
          </div>
          <div class="tabs-skeleton">
            <div class="tab-skeleton skeleton" />
            <div class="tab-skeleton skeleton" />
            <div class="tab-skeleton skeleton" />
          </div>
        </div>
      </header>
      <main class="main">
        <SkeletonGrid />
      </main>
    </div>
  );
}

export function App() {
  const [browser] = useState<InAppBrowser>(() =>
    typeof navigator === 'undefined' ? null : detectInAppBrowser(navigator.userAgent || ''),
  );

  if (browser) {
    return <InAppBrowserHint browser={browser} dict={dictFor(readSavedLang())} />;
  }

  return <AlbumApp />;
}

function AlbumApp() {
  const route = useMemo(() => resolveRoute(), []);
  const [slug, setSlug] = useState(route.slug);

  const [pageState, setPageState] = useState<PageState>(() =>
    route.customHost || route.slug ? 'loading' : 'notfound',
  );
  const [reloadToken, setReloadToken] = useState(0);
  const [shopData, setShopData] = useState<PublicShopResponse | null>(null);
  const [gateInfo, setGateInfo] = useState<{ name: string; lock_seconds: number } | null>(null);
  const [staff, setStaff] = useState<PublicStaffItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState(false);
  const [zoneId, setZoneId] = useState<string | null>(null);
  const [outcallOnly, setOutcallOnly] = useState(false);
  const [lang, setLang] = useState<Lang>(readSavedLang);
  const [now, setNow] = useState(() => Date.now());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const staffRef = useRef(staff);
  staffRef.current = staff;
  const filtersRef = useRef({ zoneId, outcallOnly });
  filtersRef.current = { zoneId, outcallOnly };
  const pageRef = useRef(page);
  pageRef.current = page;
  const listLoadingRef = useRef(listLoading);
  listLoadingRef.current = listLoading;
  const seqRef = useRef(0);
  const statusIdsRef = useRef<Set<string> | null>(null);
  const chanRef = useRef<string | null>(null);
  const sidRef = useRef<string | null>(null);

  const dict = dictFor(lang);
  const watermarkText =
    shopData && shopData.shop.watermark === 1
      ? (shopData.shop.watermark_text ?? '').trim() || shopData.shop.name
      : '';
  const availableLangs = useMemo<Lang[]>(
    () => (shopData ? parseLanguages(shopData.shop.lang) : ['zh']),
    [shopData],
  );

  useEffect(() => {
    applyDocumentLang(lang);
  }, [lang]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  function showToast(message: string) {
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    setToast(message);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3000);
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function reloadCurrentStaff() {
    const { zoneId: z, outcallOnly: o } = filtersRef.current;
    const pages = Math.max(1, pageRef.current);
    const seq = ++seqRef.current;
    try {
      const results = await Promise.all(
        Array.from({ length: pages }, (_, index) =>
          fetchStaff(slug, { zone: z, outcall: o, page: index + 1 }),
        ),
      );
      if (seq !== seqRef.current) return;
      const seen = new Set<string>();
      const items: PublicStaffItem[] = [];
      for (const result of results) {
        for (const item of result.items) {
          if (!seen.has(item.id)) {
            seen.add(item.id);
            items.push(item);
          }
        }
      }
      const nonEmptyPages = results.filter((result) => result.items.length > 0).length || 1;
      const last = results[results.length - 1];
      setStaff(items);
      setPage(nonEmptyPages);
      setHasMore(last.has_more);
      setListError(false);
      setMoreError(false);
    } catch {
      // keep the current list; the next poll retries
    }
  }

  function applyStatus(status: PublicStatusResponse) {
    const map = new Map(status.items.map((item) => [item.id, item]));
    const nextIds = new Set(status.items.map((item) => item.id));
    const prevIds = statusIdsRef.current;
    let idsChanged = false;
    if (prevIds) {
      if (prevIds.size !== nextIds.size) {
        idsChanged = true;
      } else {
        for (const id of nextIds) {
          if (!prevIds.has(id)) {
            idsChanged = true;
            break;
          }
        }
      }
    }
    statusIdsRef.current = nextIds;

    const missing = staffRef.current.some((item) => !map.has(item.id));

    const merge = (item: PublicStaffItem): PublicStaffItem => {
      const update = map.get(item.id);
      if (!update) return item;
      if (update.status === item.status && update.end_time === item.end_time) return item;
      return { ...item, status: update.status, end_time: update.end_time };
    };

    setStaff((prev) => prev.map(merge));

    if ((idsChanged || missing) && !listLoadingRef.current) {
      void reloadCurrentStaff();
    }
  }

  useEffect(() => {
    if (!route.customHost) return;
    let cancelled = false;
    setPageState('loading');
    resolveHost(route.customHost)
      .then((res) => {
        if (!cancelled) setSlug(res.slug);
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) setPageState('notfound');
        else setPageState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [route.customHost, reloadToken]);

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    statusIdsRef.current = null;
    seqRef.current += 1;
    setPageState('loading');
    setShopData(null);
    setStaff([]);
    setZoneId(null);
    setOutcallOnly(false);
    setSelectedId(null);
    setReportOpen(false);
    setPage(1);
    setHasMore(false);
    setListLoading(false);
    setListError(false);
    setLoadingMore(false);
    setMoreError(false);

    const resolvedChan = resolveChan(slug, route.chan);
    chanRef.current = resolvedChan;
    const resolvedSid = resolveSid(slug, route.sid);
    sidRef.current = resolvedSid;

    (async () => {
      try {
        const [shopRes, staffRes] = await Promise.all([
          fetchShop(slug),
          fetchStaff(slug, { page: 1 }),
        ]);
        if (cancelled) return;

        setShopData(shopRes);
        setStaff(staffRes.items);
        setPage(1);
        setHasMore(staffRes.has_more);
        setPageState('ready');
        postVisit(slug, {
          event: 'home_view',
          chan: resolvedChan,
          sid: resolvedSid,
        });

        const theme = shopRes.shop.theme === 'light' ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        document.title = shopRes.shop.name || dictFor('zh').pageTitleFallback;
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f2ec' : '#0e1014');

        const initialLang = pickInitialLang(parseLanguages(shopRes.shop.lang));
        setLang(initialLang);

        fetchStatus(slug)
          .then((status) => {
            if (!cancelled) applyStatus(status);
          })
          .catch(() => {
            // status merge is best-effort on first paint
          });

        postTrack(slug, resolvedChan ? { event: 'view', chan: resolvedChan } : { event: 'view' }).catch(
          () => {
            // tracking must never affect the page
          },
        );
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401 && err.code === 'locked') {
          try {
            const gate = await fetchGate(slug);
            if (cancelled) return;
            setGateInfo({ name: gate.name, lock_seconds: gate.lock_seconds ?? 0 });
            setPageState('locked');
          } catch {
            if (!cancelled) setPageState('error');
          }
          return;
        }
        if (err instanceof ApiError && err.status === 403) setPageState('suspended');
        else if (err instanceof ApiError && err.status === 404) setPageState('notfound');
        else setPageState('error');
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, reloadToken]);

  useEffect(() => {
    if (pageState !== 'ready' || !slug) return;
    let timer: number | undefined;
    let stopped = false;

    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const status = await fetchStatus(slug);
        if (!stopped) applyStatus(status);
      } catch (err) {
        if (!stopped && err instanceof ApiError && err.code === 'locked') {
          setReloadToken((value) => value + 1);
        }
        // ignore other transient polling errors
      }
    };

    const start = () => {
      if (timer !== undefined) window.clearInterval(timer);
      timer = window.setInterval(() => void poll(), POLL_INTERVAL_MS);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void poll();
        start();
      } else if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    };

    start();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageState, slug]);

  async function loadFirstPage(nextZone: string | null, nextOutcall: boolean) {
    const seq = ++seqRef.current;
    setListLoading(true);
    setListError(false);
    setMoreError(false);
    setStaff([]);
    setPage(1);
    setHasMore(false);
    try {
      const res = await fetchStaff(slug, { zone: nextZone, outcall: nextOutcall, page: 1 });
      if (seq !== seqRef.current) return;
      setStaff(res.items);
      setPage(1);
      setHasMore(res.has_more);
      setListLoading(false);
    } catch (err) {
      if (seq !== seqRef.current) return;
      setListLoading(false);
      if (err instanceof ApiError && err.status === 403) setPageState('suspended');
      else if (err instanceof ApiError && err.status === 404) setPageState('notfound');
      else setListError(true);
    }
  }

  async function loadMore() {
    if (loadingMore || !hasMore) return;
    const { zoneId: z, outcallOnly: o } = filtersRef.current;
    const nextPage = pageRef.current + 1;
    const seq = seqRef.current;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await fetchStaff(slug, { zone: z, outcall: o, page: nextPage });
      if (seq !== seqRef.current) return;
      setStaff((prev) => {
        const seen = new Set(prev.map((item) => item.id));
        return [...prev, ...res.items.filter((item) => !seen.has(item.id))];
      });
      setPage(nextPage);
      setHasMore(res.has_more);
    } catch {
      if (seq !== seqRef.current) return;
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  }

  function handleZoneChange(next: string | null) {
    if (next === zoneId) return;
    filtersRef.current = { zoneId: next, outcallOnly };
    setZoneId(next);
    void loadFirstPage(next, outcallOnly);
  }

  function handleOutcallToggle() {
    const next = !outcallOnly;
    filtersRef.current = { zoneId, outcallOnly: next };
    setOutcallOnly(next);
    void loadFirstPage(zoneId, next);
  }

  function handleLangChange(next: Lang) {
    setLang(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // storage may be unavailable
    }
  }

  function handleWhatsAppClick() {
    postTrack(
      slug,
      chanRef.current ? { event: 'wa_click', chan: chanRef.current } : { event: 'wa_click' },
    ).catch(() => {
      // ignore
    });
  }

  const selected = selectedId ? staff.find((item) => item.id === selectedId) ?? null : null;

  useEffect(() => {
    if (!selectedId || pageState !== 'ready' || !slug) return;
    postVisit(slug, {
      event: 'detail_view',
      staff_id: selectedId,
      chan: chanRef.current,
      sid: sidRef.current,
    });
  }, [selectedId, pageState, slug]);

  useEffect(() => {
    if (selectedId && !staff.some((item) => item.id === selectedId)) {
      setSelectedId(null);
    }
  }, [staff, selectedId]);

  const overlayOpen = Boolean(selected) || reportOpen;
  const reportOpenRef = useRef(reportOpen);
  reportOpenRef.current = reportOpen;
  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (reportOpenRef.current) setReportOpen(false);
      else if (selectedIdRef.current) setSelectedId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!overlayOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [overlayOpen]);

  useEffect(() => {
    if (!shopData || !zoneId) return;
    const stillVisible = shopData.zones.some(
      (zone) => zone.id === zoneId && (zone.staff_count ?? 0) > 0,
    );
    if (stillVisible) return;
    filtersRef.current = { zoneId: null, outcallOnly };
    setZoneId(null);
    void loadFirstPage(null, outcallOnly);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shopData, zoneId]);

  if (pageState === 'loading') {
    return <LoadingShell />;
  }
  if (pageState === 'locked') {
    return (
      <Gate
        slug={slug}
        name={gateInfo?.name ?? ''}
        dict={dict}
        initialLockSeconds={gateInfo?.lock_seconds ?? 0}
        onUnlocked={() => setReloadToken((value) => value + 1)}
      />
    );
  }
  if (pageState === 'suspended') {
    return <StateView kind="suspended" dict={dict} />;
  }
  if (pageState === 'notfound') {
    return <StateView kind="notfound" dict={dict} />;
  }
  if (pageState === 'error' || !shopData) {
    return (
      <StateView kind="error" dict={dict} onRetry={() => setReloadToken((value) => value + 1)} />
    );
  }

  const shop = shopData.shop;
  const visibleZones = shopData.zones.filter((zone) => (zone.staff_count ?? 0) > 0);
  const showAll = visibleZones.length > 0;
  const showOutcall = Boolean(shopData.has_outcall);
  const hasContact = Boolean(
    (shop.whatsapp ?? '').trim() ||
      (shop.telegram ?? '').trim() ||
      (shop.wechat ?? '').trim() ||
      (shop.qq ?? '').trim(),
  );

  return (
    <div class="page">
      <Header
        shopName={shopData.shop.name}
        zones={visibleZones}
        showAll={showAll}
        showOutcall={showOutcall}
        zoneId={zoneId}
        outcallOnly={outcallOnly}
        lang={lang}
        langs={availableLangs}
        dict={dict}
        onLangChange={handleLangChange}
        onZoneChange={handleZoneChange}
        onOutcallToggle={handleOutcallToggle}
      />
      <main class="main">
        {listLoading ? (
          <SkeletonGrid />
        ) : listError ? (
          <div class="inline-error">
            <p>{dict.errorBody}</p>
            <button
              type="button"
              class="state-btn"
              onClick={() => void loadFirstPage(zoneId, outcallOnly)}
            >
              {dict.retry}
            </button>
          </div>
        ) : staff.length === 0 ? (
          <div class="empty">
            <div class="empty-icon">
              <IconInbox size={26} />
            </div>
            <div class="empty-title">{dict.emptyTitle}</div>
            <div class="empty-hint">{dict.emptyHint}</div>
          </div>
        ) : (
          <>
            <div class="grid">
              {staff.map((item) => (
                <StaffCard
                  key={item.id}
                  item={item}
                  now={now}
                  dict={dict}
                  watermark={watermarkText}
                  onOpen={setSelectedId}
                />
              ))}
            </div>
            {hasMore ? (
              <button
                type="button"
                class="load-more"
                disabled={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore ? dict.loadingMore : moreError ? dict.loadMoreError : dict.loadMore}
              </button>
            ) : hasContact ? (
              <div class="list-end">{fmt(dict.listEndContact, { name: shop.name })}</div>
            ) : (
              <div class="list-end list-end-plain" aria-hidden="true" />
            )}
          </>
        )}
        <Footer shop={shopData.shop} dict={dict} onReport={() => setReportOpen(true)} />
      </main>
      {selected && (
        <StaffDrawer
          item={selected}
          shop={shopData.shop}
          watermark={watermarkText}
          lang={lang}
          dict={dict}
          now={now}
          onClose={() => setSelectedId(null)}
          onWhatsAppClick={handleWhatsAppClick}
          onNotify={showToast}
        />
      )}
      {reportOpen && (
        <ReportModal
          slug={slug}
          shopName={shopData.shop.name}
          dict={dict}
          onClose={() => setReportOpen(false)}
        />
      )}
      {toast && (
        <div class="copy-toast" role="status" data-testid="copy-toast">
          {toast}
        </div>
      )}
    </div>
  );
}
