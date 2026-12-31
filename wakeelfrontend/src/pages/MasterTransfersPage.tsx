import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, HandCoins, Image as ImageIcon, Upload, Wallet, X } from 'lucide-react';
import { apiService, ApiService } from '../services/api';
import { Agent, MasterTransferItem, UserRole } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useDigits } from '../contexts/DigitsContext';
import { showError, showSuccess } from '../utils/notifications';
import Pagination from '../components/Pagination';
import PageSearchDateFilterBar from '../components/filters/PageSearchDateFilterBar';
import { STANDARD_PAGE_SIZE_OPTIONS } from '../constants/pagination';

function staticFilesOrigin(): string {
  return apiService.getStaticFilesOrigin().replace(/\/+$/, '');
}

/** يمنع فتح منصة جني سولد عند عرض صور/ملفات الوصول داخل صفحة تحويلات الماستر. */
function rewriteExternalMasterFileUrl(absoluteUrl: string): string {
  try {
    const parsed = new URL(absoluteUrl);
    const host = parsed.hostname.toLowerCase();
    const isForeignTransferApp =
      host === 'janysolid.execute-iq.com' || host.endsWith('.janysolid.execute-iq.com');
    if (!isForeignTransferApp) return absoluteUrl;

    const path = `${parsed.pathname || ''}${parsed.search || ''}`;
    if (!path || path === '/') return '';

    const origin = staticFilesOrigin();
    if (path.startsWith('/wakeel/')) {
      return origin.endsWith('/wakeel') ? `${origin}${path.slice('/wakeel'.length)}` : `${origin}${path}`;
    }
    if (path.startsWith('/uploads/')) {
      return origin.endsWith('/wakeel') ? `${origin}${path}` : `${origin}/wakeel${path}`;
    }
    return origin.endsWith('/wakeel') ? `${origin}${path}` : `${origin}/wakeel${path}`;
  } catch {
    return '';
  }
}

function resolveImageUrl(url?: string | null): string {
  if (!url) return '';
  const u = url.trim();
  if (!u) return '';

  let resolved = '';
  if (/^https?:\/\//i.test(u)) {
    resolved = u;
  } else {
    const origin = staticFilesOrigin();
    // المسارات المخزّنة: /wakeel/uploads/... أو /uploads/...
    if (u.startsWith('/wakeel/')) {
      // origin عادة https://host/wakeel — لا تكرر /wakeel
      resolved = origin.endsWith('/wakeel') ? `${origin}${u.slice('/wakeel'.length)}` : `${origin}${u}`;
    } else if (u.startsWith('/uploads/')) {
      resolved = origin.endsWith('/wakeel') ? `${origin}${u}` : `${origin}/wakeel${u}`;
    } else {
      const path = u.startsWith('/') ? u : `/uploads/${u}`;
      resolved = origin.endsWith('/wakeel') ? `${origin}${path}` : `${origin}/wakeel${path}`;
    }
  }

  return rewriteExternalMasterFileUrl(resolved);
}

function isPdfUrl(url: string): boolean {
  return /\.pdf($|\?)/i.test(url);
}

/** تواريخ الـ API قد تأتي كوقت بغداد بدون منطقة زمنية. */
function parseMasterApiDateTime(value?: string | null): Date | null {
  if (!value) return null;
  const s = value.trim();
  if (!s) return null;
  if (/Z$/i.test(s) || /[+-]\d{2}:\d{2}$/.test(s)) {
    const zoned = new Date(s);
    return Number.isNaN(zoned.getTime()) ? null : zoned;
  }
  const iso = s.includes('T') ? s : `${s}T00:00:00`;
  const baghdad = new Date(`${iso}+03:00`);
  return Number.isNaN(baghdad.getTime()) ? null : baghdad;
}

function formatMasterBaghdadDateTime(
  value: string | null | undefined,
  locale: string
): string {
  const date = parseMasterApiDateTime(value);
  if (!date) return '—';
  return date.toLocaleString(locale, {
    timeZone: 'Asia/Baghdad',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

const MASTER_TRANSFERS_AGENT_KEY = 'wakeel_master_transfers_agentId';

function todayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const MasterTransfersPage: React.FC = () => {
  const { user } = useAuth();
  const { formatNumber, locale } = useDigits();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const isAdmin = user?.role === UserRole.Admin;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(STANDARD_PAGE_SIZE_OPTIONS[0]);
  const [selectedAgentId, setSelectedAgentId] = useState(() => {
    if (typeof window === 'undefined') return '';
    return sessionStorage.getItem(MASTER_TRANSFERS_AGENT_KEY) || '';
  });
  const [showDisburseModal, setShowDisburseModal] = useState(false);
  const [disburseAmount, setDisburseAmount] = useState('');
  const [disburseRecipient, setDisburseRecipient] = useState('');
  const [disburseReason, setDisburseReason] = useState('');
  const [disburseDate, setDisburseDate] = useState(todayDateInput);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');
  const [uploadTargetKey, setUploadTargetKey] = useState<string | null>(null);
  const [uploadTarget, setUploadTarget] = useState<{
    kind: 'activation' | 'debtPayment';
    id: string;
  } | null>(null);

  const { data: agentsResponse } = useQuery({
    queryKey: ['agents', 'master-transfers', 1, 200],
    queryFn: () => apiService.getAllAgents({ page: 1, pageSize: 200 }),
    enabled: isAdmin,
  });
  const agents = useMemo(() => agentsResponse?.data ?? [], [agentsResponse]);

  const effectiveAgentId = isAdmin ? selectedAgentId : undefined;
  const canFetch = !isAdmin || !!effectiveAgentId;

  const queryKey = [
    'master-transfers',
    effectiveAgentId ?? 'me',
    page,
    pageSize,
    appliedSearch,
    appliedFromDate,
    appliedToDate,
  ] as const;

  const { data, isLoading, error } = useQuery({
    queryKey,
    queryFn: () =>
      apiService.getMasterTransfers({
        page,
        pageSize,
        searchTerm: appliedSearch || undefined,
        fromDate: appliedFromDate || undefined,
        toDate: appliedToDate || undefined,
        agentId: effectiveAgentId || undefined,
      }),
    enabled: canFetch,
  });

  const isDebtRow = (row: MasterTransferItem) =>
    row.transferSource === 'debtPayment' || !!row.debtPaymentId;

  const rowKey = (row: MasterTransferItem) =>
    isDebtRow(row)
      ? row.renewalId && row.renewalId !== '00000000-0000-0000-0000-000000000000'
        ? `debt-group:${row.renewalId}`
        : `debt:${row.debtPaymentId || ''}`
      : `act:${row.renewalId}`;

  const attachMutation = useMutation({
    mutationFn: ({
      kind,
      id,
      file,
    }: {
      kind: 'activation' | 'debtPayment';
      id: string;
      file: File;
    }) =>
      kind === 'debtPayment'
        ? apiService.attachMasterInvoiceToDebtPayment(id, file, effectiveAgentId || undefined)
        : apiService.attachMasterInvoiceToRenewal(id, file, effectiveAgentId || undefined),
    onSuccess: async (row) => {
      let finalRow = row;
      const missingOcr =
        finalRow.masterTransferAmount == null &&
        !finalRow.masterTransferNumber &&
        !finalRow.masterSenderName &&
        !!finalRow.masterInvoiceImageUrl;
      if (missingOcr) {
        try {
          if (finalRow.debtPaymentId) {
            finalRow = await apiService.extractDebtPaymentMasterInvoiceOcr(
              finalRow.debtPaymentId,
              effectiveAgentId || undefined
            );
          } else if (finalRow.renewalId) {
            finalRow = await apiService.extractMasterInvoiceOcr(
              finalRow.renewalId,
              effectiveAgentId || undefined
            );
          }
        } catch {
          // يبقى الرفع ناجحاً حتى لو فشل الاستخراج
        }
      }
      const extracted =
        finalRow.masterTransferAmount != null ||
        finalRow.masterTransferNumber ||
        finalRow.masterSenderName
          ? ' مع استخراج بيانات التحويل.'
          : ' (تعذر استخراج الحقول تلقائياً — تحقق من خدمة OCR على السيرفر).';
      showSuccess('صورة الماستر', `تم رفع وربط صورة فاتورة الماستر بنجاح.${extracted}`);
      queryClient.invalidateQueries({ queryKey: ['master-transfers'] });
    },
    onError: (err: unknown) => {
      showError('رفع صورة الماستر', ApiService.showError(err));
    },
    onSettled: () => {
      setUploadTargetKey(null);
      setUploadTarget(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    },
  });

  const rows = useMemo<MasterTransferItem[]>(() => data?.data ?? [], [data?.data]);
  const totalItems = data?.totalItems ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const masterActivationsCount = data?.masterActivationsCount ?? 0;
  const masterDebtPaymentsCount = data?.masterDebtPaymentsCount ?? 0;
  const totalMasterTransferAmount = data?.totalMasterTransferAmount ?? 0;
  const grossMasterTransferAmount = data?.grossMasterTransferAmount ?? totalMasterTransferAmount;
  const totalMasterDisbursementAmount = data?.totalMasterDisbursementAmount ?? 0;

  const disbursementsPath = `/admin/master-transfers/disbursements${
    isAdmin && selectedAgentId ? `?agentId=${encodeURIComponent(selectedAgentId)}` : ''
  }`;

  const openDisbursementsPage = () => {
    if (isAdmin && !selectedAgentId) {
      showError('سجل المصروفات', 'يرجى اختيار الوكيل أولاً.');
      return;
    }
    navigate(disbursementsPath);
  };

  const disburseMutation = useMutation({
    mutationFn: () =>
      apiService.createMasterTransferDisbursement(
        {
          amount: Number(disburseAmount),
          recipientName: disburseRecipient.trim(),
          reason: disburseReason.trim(),
          disbursementDate: disburseDate,
        },
        effectiveAgentId || undefined
      ),
    onSuccess: () => {
      showSuccess('تسجيل صرف', 'تم تسجيل الصرف وطرحه من إجمالي التحويلات.');
      setShowDisburseModal(false);
      setDisburseAmount('');
      setDisburseRecipient('');
      setDisburseReason('');
      setDisburseDate(todayDateInput());
      queryClient.invalidateQueries({ queryKey: ['master-transfers'] });
      queryClient.invalidateQueries({ queryKey: ['master-transfer-disbursements'] });
    },
    onError: (err: unknown) => {
      showError('تسجيل صرف', ApiService.showError(err));
    },
  });

  const submitDisbursement = () => {
    if (!canFetch) {
      showError('تسجيل صرف', 'يرجى اختيار الوكيل أولاً.');
      return;
    }
    const amount = Number(disburseAmount);
    if (!amount || amount <= 0) {
      showError('تسجيل صرف', 'مبلغ الصرف يجب أن يكون أكبر من صفر.');
      return;
    }
    if (!disburseRecipient.trim()) {
      showError('تسجيل صرف', 'اسم المستلم مطلوب.');
      return;
    }
    if (!disburseReason.trim()) {
      showError('تسجيل صرف', 'السبب مطلوب.');
      return;
    }
    if (!disburseDate) {
      showError('تسجيل صرف', 'التاريخ مطلوب.');
      return;
    }
    disburseMutation.mutate();
  };

  // للصور الموجودة بدون OCR: استخراج تلقائي (تفعيل أو تسديد دين)
  useEffect(() => {
    if (!canFetch || !rows.length) return;
    const missing = rows.filter(
      (r) =>
        !!r.masterInvoiceImageUrl &&
        r.masterTransferAmount == null &&
        !r.masterTransferNumber &&
        !r.masterSenderName
    );
    if (missing.length === 0) return;

    let cancelled = false;
    (async () => {
      let updated = false;
      for (const row of missing.slice(0, 5)) {
        if (cancelled) break;
        try {
          if (isDebtRow(row) && row.debtPaymentId) {
            await apiService.extractDebtPaymentMasterInvoiceOcr(
              row.debtPaymentId,
              effectiveAgentId || undefined
            );
          } else if (row.renewalId) {
            await apiService.extractMasterInvoiceOcr(row.renewalId, effectiveAgentId || undefined);
          } else {
            continue;
          }
          updated = true;
        } catch {
          // تجاهل فشل استخراج فردي
        }
      }
      if (!cancelled && updated) {
        queryClient.invalidateQueries({ queryKey: ['master-transfers'] });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [canFetch, rows, effectiveAgentId, queryClient]);

  const applyFilters = () => {
    setAppliedSearch(searchTerm.trim());
    setAppliedFromDate(fromDate);
    setAppliedToDate(toDate);
    setPage(1);
  };

  const openPreview = (row: MasterTransferItem) => {
    const url = resolveImageUrl(row.masterInvoiceImageUrl);
    if (!url) return;
    setPreviewUrl(url);
    setPreviewName(row.subscriberName || row.username || 'فاتورة الماستر');
  };

  const startUpload = (row: MasterTransferItem) => {
    // زر موحّد: تسديد دين أو تفعيل — يختار المسار المناسب تلقائياً
    if (isDebtRow(row)) {
      if (!row.debtPaymentId) {
        showError('رفع صورة الماستر', 'معرف تسديد الدين غير متوفر.');
        return;
      }
      setUploadTargetKey(rowKey(row));
      setUploadTarget({ kind: 'debtPayment', id: row.debtPaymentId });
    } else {
      if (!row.renewalId || row.renewalId === '00000000-0000-0000-0000-000000000000') {
        showError('رفع صورة الماستر', 'معرف التفعيل غير متوفر.');
        return;
      }
      setUploadTargetKey(rowKey(row));
      setUploadTarget({ kind: 'activation', id: row.renewalId });
    }
    fileInputRef.current?.click();
  };

  const onFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = uploadTarget;
    if (!file || !target) {
      setUploadTargetKey(null);
      setUploadTarget(null);
      e.target.value = '';
      return;
    }
    attachMutation.mutate({ kind: target.kind, id: target.id, file });
  };

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="hidden"
        onChange={onFileSelected}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <CreditCard className="h-7 w-7 text-primary-600" />
            تحويلات الماستر
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            تفعيلات وتسديدات طريقة الدفع ماستر — زر الرفع يربط صورة الوصل بأي سجل بلا صورة
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!canFetch) {
              showError('تسجيل صرف', 'يرجى اختيار الوكيل أولاً.');
              return;
            }
            setShowDisburseModal(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium"
        >
          <Wallet className="h-4 w-4" />
          تسجيل صرف
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="px-4 py-2 rounded-md text-sm font-medium bg-primary-600 text-white"
        >
          التحويلات
        </button>
        <button
          type="button"
          onClick={openDisbursementsPage}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 hover:bg-gray-50 dark:hover:bg-gray-700"
        >
          <HandCoins className="h-4 w-4" />
          سجل المصروفات
        </button>
      </div>

      {canFetch && !isLoading && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">المفعّلون ماستر</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(masterActivationsCount)}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">المسدّدون ماستر</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(masterDebtPaymentsCount)}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">الإجمالي</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(totalItems)}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">إجمالي مبالغ التحويل</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(totalMasterTransferAmount, { suffix: ' د.ع' })}
            </p>
            {totalMasterDisbursementAmount > 0 && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                بعد طرح المصروفات {formatNumber(totalMasterDisbursementAmount, { suffix: ' د.ع' })}
                {' '}من {formatNumber(grossMasterTransferAmount, { suffix: ' د.ع' })}
              </p>
            )}
          </div>
        </div>
      )}

      {canFetch && !isLoading && !error && (
        <button
          type="button"
          onClick={openDisbursementsPage}
          className="w-full text-right rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 hover:ring-2 hover:ring-amber-400 transition"
        >
          <p className="text-xs text-amber-700 dark:text-amber-300">سجل المصروفات</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
            {formatNumber(totalMasterDisbursementAmount, { suffix: ' د.ع' })}
          </p>
          <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">اضغط لعرض سجلات الصرف والإحصائيات</p>
        </button>
      )}

      {isAdmin && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            الوكيل
          </label>
          <select
            value={selectedAgentId}
            onChange={(e) => {
              const value = e.target.value;
              setSelectedAgentId(value);
              if (value) sessionStorage.setItem(MASTER_TRANSFERS_AGENT_KEY, value);
              else sessionStorage.removeItem(MASTER_TRANSFERS_AGENT_KEY);
              setPage(1);
            }}
            className="w-full max-w-md px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white"
          >
            <option value="">اختر الوكيل...</option>
            {agents.map((a: Agent) => (
              <option key={a.id} value={a.id}>
                {a.companyName || a.id}
              </option>
            ))}
          </select>
        </div>
      )}

      <PageSearchDateFilterBar
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        fromLabel="تاريخ التحويل من"
        toLabel="تاريخ التحويل إلى"
        onApply={applyFilters}
        searchPlaceholder="بحث بالاسم أو المستخدم أو رقم الإيصال أو رقم الحركة أو المحوّل..."
      />

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
        {!canFetch ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
            يرجى اختيار الوكيل لعرض تحويلات الماستر.
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">جاري التحميل...</div>
        ) : error ? (
          <div className="p-8 text-center text-red-600 dark:text-red-400">تعذر تحميل البيانات.</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">لا توجد تحويلات ماستر.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900/40">
                <tr>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    المشترك
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    تاريخ التحويل
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    تاريخ التفعيل
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    تاريخ الانتهاء
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    صورة الماستر
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    مبلغ الاشتراك
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    مبلغ التحويل
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    رقم الحركة
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    اسم المحوّل
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {rows.map((row) => {
                  const imgUrl = resolveImageUrl(row.masterInvoiceImageUrl);
                  const key = rowKey(row);
                  const uploadingThis =
                    attachMutation.isPending && uploadTargetKey === key;
                  return (
                    <tr key={key} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {row.subscriberName || '—'}
                        </div>
                        {row.username && (
                          <div className="text-xs text-gray-500 dark:text-gray-400">{row.username}</div>
                        )}
                        {isDebtRow(row) ? (
                          <div className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">تسديد دين</div>
                        ) : (
                          <div className="text-xs text-primary-600 dark:text-primary-400 mt-0.5">تفعيل</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {formatMasterBaghdadDateTime(row.transferDate || row.renewalDate, locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {formatMasterBaghdadDateTime(row.renewalDate, locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {formatMasterBaghdadDateTime(row.newExpirationDate, locale)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {imgUrl ? (
                          <button
                            type="button"
                            onClick={() => openPreview(row)}
                            className="group relative inline-flex items-center justify-center overflow-hidden rounded-md border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900 hover:ring-2 hover:ring-primary-500 transition"
                            title="عرض صورة الماستر"
                          >
                            {isPdfUrl(imgUrl) ? (
                              <span className="flex h-14 w-14 items-center justify-center text-primary-600">
                                <ImageIcon className="h-6 w-6" />
                              </span>
                            ) : (
                              <img
                                src={imgUrl}
                                alt="فاتورة الماستر"
                                className="h-14 w-14 object-cover"
                                referrerPolicy="no-referrer"
                              />
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => startUpload(row)}
                            disabled={attachMutation.isPending}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-50"
                            title="رفع صورة فاتورة الماستر"
                          >
                            <Upload className="h-4 w-4" />
                            {uploadingThis ? 'جاري الرفع...' : 'رفع صورة'}
                          </button>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatNumber(row.transferAmount ?? 0, { suffix: ' د.ع' })}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                        {row.masterTransferAmount != null
                          ? formatNumber(row.masterTransferAmount, { suffix: ' د.ع' })
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm font-mono text-gray-900 dark:text-white max-w-[14rem] break-all">
                        {row.masterTransferNumber || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-900 dark:text-white whitespace-nowrap">
                        {row.masterSenderName || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {canFetch && totalPages > 0 && (
          <div className="border-t border-gray-200 dark:border-gray-700 px-4 py-3">
            <Pagination
              currentPage={page}
              totalPages={totalPages}
              totalItems={totalItems}
              pageSize={pageSize}
              hasNextPage={!!data?.hasNextPage}
              hasPreviousPage={!!data?.hasPreviousPage}
              onPageChange={setPage}
              pageSizeOptions={[...STANDARD_PAGE_SIZE_OPTIONS]}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        )}
      </div>

      {showDisburseModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowDisburseModal(false)}
        >
          <div
            className="w-full max-w-md rounded-lg bg-white dark:bg-gray-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">تسجيل صرف</h2>
              <button
                type="button"
                onClick={() => setShowDisburseModal(false)}
                className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  مبلغ الصرف
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={disburseAmount}
                  onChange={(e) => setDisburseAmount(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  اسم المستلم
                </label>
                <input
                  type="text"
                  value={disburseRecipient}
                  onChange={(e) => setDisburseRecipient(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  السبب
                </label>
                <textarea
                  value={disburseReason}
                  onChange={(e) => setDisburseReason(e.target.value)}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  التاريخ
                </label>
                <input
                  type="date"
                  value={disburseDate}
                  onChange={(e) => setDisburseDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => setShowDisburseModal(false)}
                className="px-4 py-2 rounded-md text-sm bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={submitDisbursement}
                disabled={disburseMutation.isPending}
                className="px-4 py-2 rounded-md text-sm bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
              >
                {disburseMutation.isPending ? 'جاري الحفظ...' : 'حفظ الصرف'}
              </button>
            </div>
          </div>
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[90vh] bg-white dark:bg-gray-900 rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-base font-semibold text-gray-900 dark:text-white truncate">
                {previewName}
              </h2>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>
            <div className="p-4 overflow-auto max-h-[calc(90vh-4rem)] flex items-center justify-center bg-gray-50 dark:bg-gray-950">
              {isPdfUrl(previewUrl) ? (
                <iframe
                  title="فاتورة الماستر"
                  src={previewUrl}
                  className="w-full h-[70vh] rounded"
                  sandbox="allow-same-origin allow-scripts allow-downloads"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewName}
                  className="max-w-full max-h-[75vh] object-contain rounded"
                  referrerPolicy="no-referrer"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MasterTransfersPage;
