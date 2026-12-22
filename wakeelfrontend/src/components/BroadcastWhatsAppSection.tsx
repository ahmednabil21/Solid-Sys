import React, { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Megaphone, Send } from 'lucide-react';
import { apiService } from '../services/api';
import { AgentRegion, WhatsAppBroadcastJob } from '../types';
import { showError, showSuccess } from '../utils/notifications';

function errorMessage(err: unknown, fallback: string): string {
  const anyErr = err as { response?: { data?: { message?: string } }; message?: string };
  return anyErr?.response?.data?.message || anyErr?.message || fallback;
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds <= 0) return 'أقل من دقيقة';
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes <= 0) return `${seconds} ثانية`;
  if (seconds === 0) return `${minutes} دقيقة`;
  return `${minutes} دقيقة و ${seconds} ثانية`;
}

function statusLabel(status: string): string {
  if (status === 'running') return 'جاري الإرسال';
  if (status === 'completed') return 'اكتمل الإرسال';
  if (status === 'failed') return 'توقف الإرسال';
  return status;
}

interface BroadcastWhatsAppSectionProps {
  regions: AgentRegion[];
  regionsLoading: boolean;
}

const BroadcastWhatsAppSection: React.FC<BroadcastWhatsAppSectionProps> = ({
  regions,
  regionsLoading,
}) => {
  const queryClient = useQueryClient();
  const [regionId, setRegionId] = useState('');
  const [message, setMessage] = useState('');
  const [job, setJob] = useState<WhatsAppBroadcastJob | null>(null);

  useEffect(() => {
    if (!regionId && regions.length > 0) {
      setRegionId(regions[0].id);
    } else if (regionId && regions.length > 0 && !regions.some((r) => r.id === regionId)) {
      setRegionId(regions[0].id);
    } else if (regions.length === 0) {
      setRegionId('');
    }
  }, [regions, regionId]);

  const selectedRegion = useMemo(
    () => regions.find((r) => r.id === regionId) ?? null,
    [regions, regionId]
  );
  const regionLinked = Boolean(selectedRegion?.whatsAppSessionId?.trim());

  const { data: preview, isFetching: previewLoading } = useQuery({
    queryKey: ['whatsapp-broadcast-preview', regionId],
    queryFn: () => apiService.previewWhatsAppBroadcast(regionId),
    enabled: !!regionId,
    staleTime: 15_000,
  });

  const { data: currentJob } = useQuery({
    queryKey: ['whatsapp-broadcast-current'],
    queryFn: () => apiService.getCurrentWhatsAppBroadcast(),
    refetchInterval: (query) => (query.state.data?.status === 'running' ? 2000 : false),
  });

  useEffect(() => {
    if (currentJob) setJob(currentJob);
  }, [currentJob]);

  useEffect(() => {
    if (!job || job.status !== 'running') return;
    const timer = window.setInterval(async () => {
      try {
        const next = await apiService.getWhatsAppBroadcastJob(job.jobId);
        setJob(next);
        queryClient.setQueryData(['whatsapp-broadcast-current'], next);
        if (next.status !== 'running') {
          window.clearInterval(timer);
          if (next.status === 'completed') {
            showSuccess(
              'تم الإرسال',
              `أُرسلت ${next.sent} رسالة، وفشلت ${next.failed}، وتُخطّي ${next.skipped} بدون رقم.`
            );
          } else {
            showError('توقف الإرسال', next.lastError || 'تعذر إكمال إرسال الرسالة العامة.');
          }
        }
      } catch (err) {
        showError('خطأ', errorMessage(err, 'تعذر تحديث حالة الإرسال.'));
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [job, queryClient]);

  const startMutation = useMutation({
    mutationFn: () => apiService.startWhatsAppBroadcast(regionId, message.trim()),
    onSuccess: (started) => {
      setJob(started);
      queryClient.setQueryData(['whatsapp-broadcast-current'], started);
      showSuccess('بدأ الإرسال', 'جاري إرسال الرسالة العامة بفاصل 5 ثوانٍ بين كل مشترك.');
    },
    onError: (err: unknown) => {
      showError('خطأ', errorMessage(err, 'تعذر بدء إرسال الرسالة العامة.'));
    },
  });

  const running = job?.status === 'running' || startMutation.isPending;
  const withPhone = preview?.withPhoneCount ?? 0;
  const estimatedSeconds = Math.max(0, (withPhone - 1) * 5);
  const processed = (job?.sent ?? 0) + (job?.failed ?? 0);
  const progressPct = job && job.total > 0 ? Math.min(100, Math.round((processed / job.total) * 100)) : 0;

  const handleStart = () => {
    if (!regionId) {
      showError('خطأ', 'اختر المجمع أولاً.');
      return;
    }
    if (!regionLinked) {
      showError('خطأ', 'هذا المجمع غير مربوط برقم واتساب. اربط الرقم من جلسة واتساب أولاً.');
      return;
    }
    const text = message.trim();
    if (!text) {
      showError('خطأ', 'اكتب نص الرسالة أولاً.');
      return;
    }
    if (withPhone <= 0) {
      showError('خطأ', 'لا يوجد مشتركون لديهم رقم هاتف في هذا المجمع.');
      return;
    }
    const confirmed = window.confirm(
      `سيتم إرسال الرسالة إلى ${withPhone} مشترك في مجمع «${selectedRegion?.name ?? ''}» عبر رقم واتساب هذا المجمع، مع انتظار 5 ثوانٍ بين كل رسالة.`
    );
    if (!confirmed) return;
    startMutation.mutate();
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-6">
      <div className="flex items-center space-x-3 mb-6">
        <Megaphone className="h-6 w-6 text-primary-600 dark:text-primary-400" />
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white">رسالة عامة</h2>
      </div>
      <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
        اختر المجمع ثم اكتب الرسالة. تُرسل إلى مشتركي هذا المجمع فقط عبر رقم واتساب المربوط به، مع فاصل 5 ثوانٍ بين كل رسالة.
      </p>

      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">المجمع *</label>
        {regionsLoading ? (
          <div className="text-sm text-gray-500 dark:text-gray-400">جاري تحميل المجمعات...</div>
        ) : (
          <select
            value={regionId}
            onChange={(e) => setRegionId(e.target.value)}
            disabled={running}
            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
          >
            {regions.length === 0 ? (
              <option value="">— أضف مجمعاً أولاً من الرسيلرز والروابط —</option>
            ) : (
              regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                  {r.whatsAppSessionId ? '' : ' — غير مربوط بواتساب'}
                </option>
              ))
            )}
          </select>
        )}
      </div>

      {regionId && (
        <div className="mb-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-md border border-gray-200 dark:border-gray-700 px-3 py-2">
            <div className="text-xs text-gray-500 dark:text-gray-400">مشتركو المجمع</div>
            <div className="text-lg font-semibold text-gray-900 dark:text-white">
              {previewLoading ? '...' : preview?.subscriberCount ?? 0}
            </div>
          </div>
          <div className="rounded-md border border-gray-200 dark:border-gray-700 px-3 py-2">
            <div className="text-xs text-gray-500 dark:text-gray-400">لديهم رقم هاتف</div>
            <div className="text-lg font-semibold text-gray-900 dark:text-white">
              {previewLoading ? '...' : withPhone}
            </div>
          </div>
          <div className="rounded-md border border-gray-200 dark:border-gray-700 px-3 py-2">
            <div className="text-xs text-gray-500 dark:text-gray-400">الوقت التقريبي</div>
            <div className="text-lg font-semibold text-gray-900 dark:text-white">
              {previewLoading ? '...' : formatDuration(estimatedSeconds)}
            </div>
          </div>
        </div>
      )}

      {regionId && !regionLinked && (
        <div className="mb-4 rounded-md border border-amber-300 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-700 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          هذا المجمع غير مربوط برقم واتساب. اربطه من صفحة ربط واتساب قبل الإرسال.
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">نص الرسالة</label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={2000}
          rows={8}
          disabled={running}
          placeholder="اكتب الرسالة التي ستصل لكل مشتركي المجمع المختار."
          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
        />
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{message.length} / 2000 حرف</p>
      </div>

      <div className="flex justify-end mt-4">
        <button
          type="button"
          onClick={handleStart}
          disabled={running || !regionId || !regionLinked || !message.trim() || withPhone <= 0}
          className="flex items-center space-x-2 px-6 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md transition-colors disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span>{running ? 'جاري الإرسال...' : 'إرسال لكل المشتركين'}</span>
        </button>
      </div>

      {job && (
        <div className="mt-6 rounded-md border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="text-sm font-medium text-gray-900 dark:text-white">
              حالة الإرسال — {job.regionName}
            </div>
            <div className="text-sm text-gray-600 dark:text-gray-300">{statusLabel(job.status)}</div>
          </div>
          <div className="h-2 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden mb-3">
            <div
              className="h-full bg-primary-600 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div>
              <div className="text-gray-500 dark:text-gray-400">الإجمالي</div>
              <div className="font-semibold text-gray-900 dark:text-white">{job.total}</div>
            </div>
            <div>
              <div className="text-gray-500 dark:text-gray-400">أُرسلت</div>
              <div className="font-semibold text-green-700 dark:text-green-400">{job.sent}</div>
            </div>
            <div>
              <div className="text-gray-500 dark:text-gray-400">فشلت</div>
              <div className="font-semibold text-red-600 dark:text-red-400">{job.failed}</div>
            </div>
            <div>
              <div className="text-gray-500 dark:text-gray-400">بدون رقم</div>
              <div className="font-semibold text-gray-900 dark:text-white">{job.skipped}</div>
            </div>
          </div>
          {job.lastError && job.status !== 'running' && (
            <p className="mt-3 text-sm text-red-600 dark:text-red-400">{job.lastError}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default BroadcastWhatsAppSection;
