import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api, errorMessage } from '../lib/api';
import {
  compressImage,
  getVideoDuration,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  VIDEO_TYPES,
} from '../lib/media';
import { effectiveStatus, remainingMinutes } from '../lib/format';
import { useNow } from '../lib/hooks';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import type {
  AppStaffItem,
  AppStaffListResponse,
  AppZoneItem,
  AppZoneListResponse,
  MediaItem,
} from '../types';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import {
  AlertCircle,
  AlertTriangleIcon,
  CameraIcon,
  ImageIcon,
  PlusIcon,
  TrashIcon,
  VideoIcon,
} from '../components/Icons';
import {
  FixedActionBar,
  mBtnPrimary,
  mBtnSmall,
  mInput,
  mTextarea,
  MobileCard,
  MobileEmpty,
  MobileError,
  MobileSwitch,
  PageSkeleton,
  ReadOnlyNotice,
} from '../components/MobileUI';
import { ProgressBar, Spinner } from '../components/UI';

interface StaffForm {
  code: string;
  name: string;
  zone_id: string;
  bio: string;
  outcall: boolean;
  active: boolean;
  sort: string;
}

const EMPTY_FORM: StaffForm = {
  code: '',
  name: '',
  zone_id: '',
  bio: '',
  outcall: false,
  active: true,
  sort: '',
};

function formFromStaff(staff: AppStaffItem): StaffForm {
  return {
    code: staff.code,
    name: staff.name ?? '',
    zone_id: staff.zone_id ?? '',
    bio: staff.bio ?? '',
    outcall: staff.outcall === 1,
    active: staff.active === 1,
    sort: String(staff.sort ?? 0),
  };
}

export function StaffEditPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id;
  const navigate = useNavigate();
  const { auth, readOnly } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  useNow(15000);
  const now = Date.now();

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [zones, setZones] = useState<AppZoneItem[]>([]);
  const [staff, setStaff] = useState<AppStaffItem | null>(null);
  const [form, setForm] = useState<StaffForm>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<{ code?: string; sort?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [uploading, setUploading] = useState<{ name: string; stage: 'compressing' | 'uploading' } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<MediaItem | null>(null);
  const [coverBusyId, setCoverBusyId] = useState<string | null>(null);
  const [justCreated, setJustCreated] = useState(false);
  const [highlightMedia, setHighlightMedia] = useState(false);
  const [formCollapsed, setFormCollapsed] = useState(false);
  const mediaCardRef = useRef<HTMLDivElement | null>(null);
  const skipLoadIdRef = useRef<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const load = useCallback(async () => {
    if (id && skipLoadIdRef.current === id) {
      skipLoadIdRef.current = null;
      return;
    }
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    try {
      const [staffRes, zonesRes] = await Promise.all([
        api.get<AppStaffListResponse>('/api/app/staff'),
        api.get<AppZoneListResponse>('/api/app/zones'),
      ]);
      setZones(zonesRes.items);
      if (id) {
        const found = staffRes.items.find((s) => s.id === id);
        if (!found) {
          setNotFound(true);
          setStaff(null);
        } else {
          setStaff(found);
          setForm(formFromStaff(found));
        }
      } else {
        setStaff(null);
        setForm(EMPTY_FORM);
      }
    } catch (err) {
      setLoadError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!justCreated || isNew) return;
    const raf = requestAnimationFrame(() => {
      mediaCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setHighlightMedia(true);
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightMedia(false);
        highlightTimerRef.current = null;
      }, 2000);
    });
    return () => cancelAnimationFrame(raf);
  }, [justCreated, isNew]);

  useEffect(
    () => () => {
      if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
    },
    [],
  );

  const photoMax = auth?.plan?.photo_max ?? 0;
  const videoMax = auth?.plan?.video_max ?? 0;
  const photoCount = useMemo(
    () => (staff ? staff.media.filter((m) => m.type === 'image').length : 0),
    [staff],
  );
  const videoCount = useMemo(
    () => (staff ? staff.media.filter((m) => m.type === 'video').length : 0),
    [staff],
  );
  const coverMediaId = useMemo(() => {
    if (!staff) return null;
    const images = staff.media.filter((m) => m.type === 'image');
    if (images.length === 0) return null;
    return images.reduce((best, m) => (m.sort < best.sort ? m : best), images[0]).id;
  }, [staff]);

  const updateField = <K extends keyof StaffForm>(key: K, value: StaffForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'code') setFieldErrors((prev) => ({ ...prev, code: undefined }));
    if (key === 'sort') setFieldErrors((prev) => ({ ...prev, sort: undefined }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving || readOnly) return;
    const errors: { code?: string; sort?: string } = {};
    const code = form.code.trim();
    if (!code) errors.code = '请填写技师编号';
    else if (code.length > 20) errors.code = '编号最多 20 个字符';
    const sortRaw = form.sort.trim();
    let sortValue: number | undefined;
    if (sortRaw !== '') {
      const n = Number(sortRaw);
      if (!Number.isInteger(n) || n < 0 || n > 100000) {
        errors.sort = '排序需为 0–100000 的整数';
      } else {
        sortValue = n;
      }
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setFormError(null);

    const payload: Record<string, unknown> = {
      code,
      name: form.name.trim() || null,
      zone_id: form.zone_id || null,
      bio: form.bio.trim() || null,
      outcall: form.outcall ? 1 : 0,
      active: form.active ? 1 : 0,
    };
    if (sortValue !== undefined) payload.sort = sortValue;

    setSaving(true);
    try {
      if (isNew) {
        const res = await api.post<{ staff: AppStaffItem }>('/api/app/staff', payload);
        setStaff(res.staff);
        setForm(formFromStaff(res.staff));
        setJustCreated(true);
        setFormCollapsed(true);
        toast.success('技师已创建，现在可以上传照片和视频');
        skipLoadIdRef.current = res.staff.id;
        navigate(`/staff/${res.staff.id}`, { replace: true });
      } else {
        const res = await api.patch<{ staff: AppStaffItem }>(`/api/app/staff/${id}`, payload);
        setStaff(res.staff);
        setForm(formFromStaff(res.staff));
        toast.success('技师资料已保存');
        navigate('/');
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'code_exists') {
        setFieldErrors({ code: '该编号已存在，请换一个编号' });
        toast.error('技师编号已存在，请换一个编号');
      } else {
        const msg = errorMessage(err);
        setFormError(msg);
        toast.error(msg);
      }
    } finally {
      setSaving(false);
    }
  };

  const uploadOne = async (file: File, kind: 'image' | 'video', displayName: string) => {
    if (!staff) return false;
    setUploading({ name: displayName, stage: 'uploading' });
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('type', kind);
      const res = await api.upload<{ media: MediaItem }>(`/api/app/staff/${staff.id}/media`, fd);
      setStaff((prev) => (prev ? { ...prev, media: [...prev.media, res.media] } : prev));
      setUploadError(null);
      toast.success(`已上传 ${displayName}`);
      return true;
    } catch (err) {
      const msg = `${displayName}：${errorMessage(err)}`;
      setUploadError(msg);
      toast.error(msg);
      return false;
    } finally {
      setUploading(null);
    }
  };

  const handleFiles = async (fileList: FileList | File[]) => {
    if (!staff || readOnly) return;
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploadError(null);

    let imgCount = staff.media.filter((m) => m.type === 'image').length;
    let vidCount = staff.media.filter((m) => m.type === 'video').length;

    for (const file of files) {
      const isImage = IMAGE_TYPES.includes(file.type);
      const isVideo = VIDEO_TYPES.includes(file.type);
      if (!isImage && !isVideo) {
        const msg = `${file.name}：不支持的格式（图片 JPG/PNG/WebP，视频 MP4/WebM/MOV）`;
        setUploadError(msg);
        toast.error(msg);
        continue;
      }

      if (isImage) {
        if (imgCount >= photoMax) {
          const msg = `照片配额已满（${imgCount}/${photoMax}），请先删除部分照片`;
          setUploadError(msg);
          toast.error(msg);
          continue;
        }
        let toUpload = file;
        if (file.size > MAX_IMAGE_BYTES) {
          setUploading({ name: file.name, stage: 'compressing' });
          try {
            toUpload = await compressImage(file);
          } catch {
            setUploading(null);
            const msg = `${file.name}：图片压缩失败，请换一张图片`;
            setUploadError(msg);
            toast.error(msg);
            continue;
          }
          setUploading(null);
        }
        const ok = await uploadOne(toUpload, 'image', file.name);
        if (ok) imgCount++;
      } else {
        if (vidCount >= videoMax) {
          const msg =
            videoMax === 0
              ? '当前套餐不支持上传视频'
              : `视频配额已满（${vidCount}/${videoMax}），请先删除部分视频`;
          setUploadError(msg);
          toast.error(msg);
          continue;
        }
        if (file.size > MAX_VIDEO_BYTES) {
          const msg = `${file.name}：视频超过 20MB，请压缩后再上传`;
          setUploadError(msg);
          toast.error(msg);
          continue;
        }
        const duration = await getVideoDuration(file);
        if (duration !== null && duration > MAX_VIDEO_SECONDS + 0.25) {
          const msg = `${file.name}：视频时长 ${Math.round(duration)} 秒，超过 ${MAX_VIDEO_SECONDS} 秒限制`;
          setUploadError(msg);
          toast.error(msg);
          continue;
        }
        const ok = await uploadOne(file, 'video', file.name);
        if (ok) vidCount++;
      }
    }
  };

  const onFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) void handleFiles(files);
    e.target.value = '';
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (uploading || readOnly) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFiles(e.dataTransfer.files);
    }
  };

  const handleDeleteMedia = async (media: MediaItem) => {
    const label = media.type === 'image' ? '这张照片' : '这个视频';
    const ok = await confirm({
      title: `删除${label}？`,
      message: '删除后无法恢复，确定要删除吗？',
      confirmText: '删除',
      danger: true,
    });
    if (!ok) return;
    setDeletingId(media.id);
    try {
      await api.delete(`/api/app/media/${media.id}`);
      setStaff((prev) =>
        prev ? { ...prev, media: prev.media.filter((m) => m.id !== media.id) } : prev,
      );
      if (lightbox?.id === media.id) setLightbox(null);
      toast.success('已删除');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeletingId(null);
    }
  };

  const handleSetCover = async (media: MediaItem) => {
    if (!staff || readOnly || coverBusyId || media.type !== 'image' || media.id === coverMediaId) return;
    setCoverBusyId(media.id);
    try {
      const res = await api.post<{ staff: AppStaffItem }>(`/api/app/media/${media.id}/cover`);
      setStaff(res.staff);
      toast.success('已设为列表封面');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setCoverBusyId(null);
    }
  };

  if (loading) {
    return <PageSkeleton cards={2} />;
  }

  if (loadError) {
    return <MobileError message={loadError} onRetry={() => void load()} />;
  }

  if (!isNew && notFound) {
    return (
      <MobileEmpty
        title="技师不存在"
        description="该技师可能已被删除，或不属于当前店铺。"
        action={
          <Link to="/staff" className={mBtnPrimary}>
            返回技师列表
          </Link>
        }
      />
    );
  }

  const photoFull = photoCount >= photoMax;
  const videoFull = videoCount >= videoMax;
  const staffStatus = staff ? effectiveStatus(staff, now) : null;
  const staffRemaining =
    staff && staffStatus === 'busy' ? remainingMinutes(staff.end_time, now) : null;

  return (
    <div className="space-y-3 pb-24">
      {readOnly ? (
        <ReadOnlyNotice>只读模式：店铺已停用或到期，无法保存修改或上传媒体。</ReadOnlyNotice>
      ) : null}

      {!isNew && staff && staff.active !== 1 ? (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-5 text-amber-900">
          <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          该技师已下架，打开「上架显示」并保存后才会出现在公开相册中。
        </div>
      ) : null}

      {!isNew && staff ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 shadow-sm">
          <div className="flex min-w-0 items-center gap-2">
            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] font-medium text-zinc-600">
              {staff.code}
            </span>
            <span className="truncate text-[15px] font-semibold text-zinc-900">
              {staff.name?.trim() || '未命名'}
            </span>
          </div>
          {staffStatus ? (
            <StatusBadge status={staffStatus} remaining={staffRemaining} size="sm" />
          ) : null}
        </div>
      ) : null}

      {justCreated && !isNew ? (
        <div
          data-testid="staff-steps"
          className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-semibold"
        >
          <span className="inline-flex items-center gap-1.5 text-emerald-700">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[11px] font-bold text-white">
              ✓
            </span>
            第 1 步 填写资料
          </span>
          <span className="text-emerald-400" aria-hidden="true">
            →
          </span>
          <span className="inline-flex items-center gap-1.5 text-emerald-900">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-white text-[11px] font-bold text-emerald-700 ring-2 ring-emerald-500">
              2
            </span>
            第 2 步 上传照片和视频
          </span>
        </div>
      ) : null}

      {!isNew && staff && formCollapsed ? (
        <MobileCard className="p-4" data-testid="staff-summary">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-zinc-900">技师资料</h2>
              <p className="mt-1 text-xs text-zinc-500">资料已保存，可以随时修改</p>
            </div>
            {!readOnly ? (
              <button
                type="button"
                onClick={() => setFormCollapsed(false)}
                data-testid="staff-edit-toggle"
                className={mBtnSmall}
              >
                修改资料
              </button>
            ) : null}
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm">
            <div>
              <dt className="text-xs text-zinc-400">编号</dt>
              <dd className="font-medium text-zinc-900">{staff.code}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-400">姓名</dt>
              <dd className="font-medium text-zinc-900">{staff.name?.trim() || '未填写'}</dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-400">分类</dt>
              <dd className="font-medium text-zinc-900">
                {zones.find((z) => z.id === staff.zone_id)?.name ?? '未分类'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-zinc-400">上架显示</dt>
              <dd className="font-medium text-zinc-900">
                {staff.active === 1 ? '已上架' : '已下架'}
              </dd>
            </div>
          </dl>
        </MobileCard>
      ) : (
      <form id="staff-form" onSubmit={handleSubmit} noValidate className="space-y-3">
        <MobileCard className="p-4">
          <h2 className="text-[15px] font-semibold text-zinc-900">基本信息</h2>
          {formError ? (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          ) : null}

          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="staff-code" className="mb-1.5 block text-sm font-medium text-zinc-700">
                编号 <span className="text-red-500">*</span>
              </label>
              <input
                id="staff-code"
                type="text"
                maxLength={20}
                value={form.code}
                onChange={(e) => updateField('code', e.target.value)}
                placeholder="例如 A04"
                disabled={readOnly}
                className={`${mInput} ${fieldErrors.code ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : ''}`}
              />
              {fieldErrors.code ? (
                <p className="mt-1.5 text-xs text-red-600">{fieldErrors.code}</p>
              ) : (
                <p className="mt-1.5 text-xs text-zinc-400">店内唯一编号，最多 20 个字符</p>
              )}
            </div>

            <div>
              <label htmlFor="staff-name" className="mb-1.5 block text-sm font-medium text-zinc-700">
                姓名
              </label>
              <input
                id="staff-name"
                type="text"
                maxLength={60}
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="例如 林小雨"
                disabled={readOnly}
                className={mInput}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="staff-zone" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  分类
                </label>
                <select
                  id="staff-zone"
                  value={form.zone_id}
                  onChange={(e) => updateField('zone_id', e.target.value)}
                  disabled={readOnly}
                  className={mInput}
                >
                  <option value="">未分类</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="staff-sort" className="mb-1.5 block text-sm font-medium text-zinc-700">
                  排序
                </label>
                <input
                  id="staff-sort"
                  type="number"
                  min={0}
                  max={100000}
                  inputMode="numeric"
                  value={form.sort}
                  onChange={(e) => updateField('sort', e.target.value)}
                  placeholder={isNew ? '自动末尾' : '越小越前'}
                  disabled={readOnly}
                  className={`${mInput} ${fieldErrors.sort ? 'border-red-400' : ''}`}
                />
              </div>
            </div>
            {fieldErrors.sort ? (
              <p className="-mt-2 text-xs text-red-600">{fieldErrors.sort}</p>
            ) : (
              <p className="-mt-2 text-xs text-zinc-400">排序数字越小越靠前，也可在列表页上下移动</p>
            )}

            <div>
              <label htmlFor="staff-bio" className="mb-1.5 block text-sm font-medium text-zinc-700">
                简介
              </label>
              <textarea
                id="staff-bio"
                rows={4}
                maxLength={1000}
                value={form.bio}
                onChange={(e) => updateField('bio', e.target.value)}
                placeholder="介绍技师的手法、擅长项目与服务特色（最多 1000 字）"
                disabled={readOnly}
                className={mTextarea}
              />
              <p className="mt-1 text-right text-xs text-zinc-400">{form.bio.length} / 1000</p>
            </div>

            <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200">
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <p className="text-sm font-medium text-zinc-800">可外出 / 上门服务</p>
                <MobileSwitch
                  checked={form.outcall}
                  onChange={(next) => updateField('outcall', next)}
                  disabled={readOnly}
                  label="可外出 / 上门服务"
                />
              </div>
              <div className="flex items-center justify-between gap-3 px-3.5 py-2">
                <p className="text-sm font-medium text-zinc-800">上架显示</p>
                <MobileSwitch
                  checked={form.active}
                  onChange={(next) => updateField('active', next)}
                  disabled={readOnly}
                  label="上架显示"
                />
              </div>
            </div>
          </div>
        </MobileCard>

        <FixedActionBar>
          <button
            type="submit"
            disabled={saving || readOnly}
            title={readOnly ? '只读模式：店铺已停用或到期' : undefined}
            data-testid="staff-save-btn"
            className={mBtnPrimary}
          >
            {saving ? <Spinner className="h-4 w-4" /> : null}
            {saving ? '保存中…' : isNew ? '保存并继续上传' : '保存修改'}
          </button>
        </FixedActionBar>
      </form>
      )}

      {isNew ? (
        <MobileCard className="flex flex-col items-center gap-2 px-5 py-8 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CameraIcon className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium text-zinc-800">保存后即可上传照片和视频</p>
        </MobileCard>
      ) : staff ? (
        <div ref={mediaCardRef} className="scroll-mt-20">
          <MobileCard
            data-testid="media-card"
            className={`p-4 transition-shadow duration-500 ${
              highlightMedia
                ? 'animate-media-highlight ring-4 ring-emerald-400 ring-offset-2 ring-offset-zinc-50'
                : ''
            }`}
          >
            {justCreated ? (
              <div
                data-testid="staff-created-banner"
                className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm font-semibold text-emerald-800"
              >
                <span aria-hidden="true">✅</span>
                <span>技师已创建，现在上传照片和视频</span>
              </div>
            ) : null}
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-semibold text-zinc-900">照片与视频</h2>
              {justCreated && !readOnly ? (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                  第 2 步
                </span>
              ) : null}
            </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-zinc-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                  <ImageIcon className="h-3.5 w-3.5" />
                  照片
                </span>
                <span className="tabular-nums text-zinc-500">
                  <strong className={photoFull ? 'text-red-600' : 'text-zinc-900'}>{photoCount}</strong> / {photoMax}
                </span>
              </div>
              <ProgressBar
                value={photoCount}
                max={photoMax}
                tone={photoFull ? 'red' : 'emerald'}
                className="mt-2"
              />
            </div>
            <div className="rounded-xl bg-zinc-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700">
                  <VideoIcon className="h-3.5 w-3.5" />
                  视频
                </span>
                <span className="tabular-nums text-zinc-500">
                  <strong className={videoFull ? 'text-red-600' : 'text-zinc-900'}>{videoCount}</strong> / {videoMax}
                </span>
              </div>
              <ProgressBar
                value={videoCount}
                max={videoMax}
                tone={videoFull ? 'red' : 'sky'}
                className="mt-2"
              />
              {videoMax === 0 ? (
                <p className="mt-1.5 text-[10px] text-zinc-400">当前套餐不支持视频</p>
              ) : null}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            multiple
            className="hidden"
            data-testid="media-input"
            onChange={onFileChange}
            disabled={readOnly || uploading !== null}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!uploading && !readOnly) setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            onClick={() => {
              if (!uploading && !readOnly) fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
            data-testid="media-dropzone"
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !uploading && !readOnly) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`mt-3 flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-4 py-6 text-center transition ${
              readOnly
                ? 'cursor-not-allowed border-zinc-200 bg-zinc-50 opacity-60'
                : uploading
                  ? 'cursor-wait border-emerald-300 bg-emerald-50/60'
                  : dragOver
                    ? 'border-emerald-500 bg-emerald-50'
                    : 'cursor-pointer border-emerald-300 bg-emerald-50/40 active:bg-emerald-50'
            }`}
          >
            {uploading ? (
              <>
                <Spinner className="h-6 w-6 text-emerald-600" />
                <p className="text-sm font-semibold text-zinc-800">
                  {uploading.stage === 'compressing' ? '正在压缩图片…' : '正在上传…'}
                </p>
                <p className="max-w-full truncate text-xs text-zinc-500">{uploading.name}</p>
              </>
            ) : readOnly ? (
              <>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-emerald-600 shadow-sm">
                  <CameraIcon className="h-5 w-5" />
                </span>
                <p className="text-sm font-semibold text-zinc-800">只读模式下无法上传</p>
              </>
            ) : (
              <>
                <span className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/20">
                  <CameraIcon className="h-4.5 w-4.5" />
                  选择照片或视频
                </span>
                <p className="text-xs text-zinc-500">支持多选 · 图片 JPG/PNG/WebP · 视频 MP4/WebM/MOV</p>
              </>
            )}
          </div>

          {uploadError ? (
            <div
              role="alert"
              data-testid="upload-error"
              className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 break-words">{uploadError}</span>
            </div>
          ) : null}

          {staff.media.length === 0 ? (
            <div className="mt-3">
              <MobileEmpty
                icon={<ImageIcon className="h-9 w-9" />}
                title="还没有照片或视频"
                description="上传后顾客就能在相册中看到这位技师的照片与视频。"
              />
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-3 gap-2">
              {staff.media.map((m) => (
                <div
                  key={m.id}
                  data-testid="media-tile"
                  data-media-id={m.id}
                  className="group relative aspect-[4/5] overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100"
                >
                  {m.type === 'image' ? (
                    <img
                      src={m.url}
                      alt="技师照片"
                      loading="lazy"
                      onClick={() => setLightbox(m)}
                      className="h-full w-full cursor-zoom-in object-cover"
                    />
                  ) : (
                    <video
                      src={m.url}
                      controls
                      preload="metadata"
                      playsInline
                      className="h-full w-full bg-black object-contain"
                    />
                  )}
                  {m.type === 'video' ? (
                    <span className="pointer-events-none absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white">
                      <VideoIcon className="h-3 w-3" />
                      视频
                    </span>
                  ) : null}
                  {m.type === 'image' ? (
                    m.id === coverMediaId ? (
                      <span
                        data-testid="media-set-cover"
                        aria-pressed="true"
                        className="absolute bottom-1.5 left-1.5 inline-flex min-h-6 items-center rounded-md bg-emerald-600/90 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white shadow-sm"
                      >
                        该图是列表封面
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-testid="media-set-cover"
                        onClick={() => void handleSetCover(m)}
                        disabled={readOnly || coverBusyId !== null}
                        aria-pressed="false"
                        className="absolute bottom-1.5 left-1.5 inline-flex min-h-6 items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium leading-none text-white backdrop-blur transition active:bg-black/80 disabled:opacity-60"
                      >
                        {coverBusyId === m.id ? <Spinner className="h-3 w-3" /> : null}
                        设为封面
                      </button>
                    )
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDeleteMedia(m)}
                    disabled={readOnly || deletingId === m.id}
                    title={readOnly ? '只读模式：店铺已停用或到期' : '删除'}
                    aria-label="删除媒体"
                    data-testid="media-delete"
                    className="absolute right-1.5 top-1.5 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900/65 text-white backdrop-blur transition active:bg-red-600 disabled:opacity-40"
                  >
                    {deletingId === m.id ? (
                      <Spinner className="h-4 w-4" />
                    ) : (
                      <TrashIcon className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ))}
              {!readOnly ? (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading !== null}
                  className="flex aspect-[4/5] flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50 text-zinc-400 transition active:border-emerald-400 active:bg-emerald-50/40 active:text-emerald-600 disabled:opacity-50"
                >
                  <PlusIcon className="h-6 w-6" />
                  <span className="text-xs font-medium">继续添加</span>
                </button>
              ) : null}
            </div>
          )}
          </MobileCard>
        </div>
      ) : null}

      <Modal open={lightbox !== null} onClose={() => setLightbox(null)} title="媒体预览" size="lg">
        {lightbox ? (
          lightbox.type === 'image' ? (
            <img
              src={lightbox.url}
              alt="技师照片预览"
              className="mx-auto max-h-[70dvh] w-auto rounded-xl object-contain"
            />
          ) : (
            <video
              src={lightbox.url}
              controls
              autoPlay
              playsInline
              className="mx-auto max-h-[70dvh] w-full rounded-xl bg-black"
            />
          )
        ) : null}
      </Modal>
    </div>
  );
}
