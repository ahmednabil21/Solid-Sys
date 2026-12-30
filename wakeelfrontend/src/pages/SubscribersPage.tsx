import React, { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { apiService, ApiService } from '../services/api';
import { fetchSubscribersWithCache, fetchProfilesWithCache, queueOperation, buildCreateRenewalPayload, cacheProfiles } from '../services/offlineSync';
import { showSuccess, showError, showInfo } from '../utils/notifications';
import {
  loadStoredOperationalRegionId,
  loadStoredOperationalResellerId,
  saveStoredOperationalRegionId,
  saveStoredOperationalResellerId,
  buildRegionResellerFilterParams,
  filterResellersByRegion,
  hasOperationalWhatsAppSession,
} from '../utils/operationalFilters';
import { DEFAULT_DETAILS_TEMPLATE, DEFAULT_ACTIVATION_TEMPLATE } from '../utils/activationMessage';
import { formatReceiptPrintDate, resolveReceiptPrintAmounts } from '../utils/receiptPrint';
import { useConfirmation } from '../contexts/ConfirmationContext';
import { useAuth } from '../contexts/AuthContext';
import { hasPageAction } from '../utils/employeePermissions';
import { useOffline } from '../contexts/OfflineContext';
import { useDigits } from '../contexts/DigitsContext';
import { Subscriber, SubscriptionStatus, SubscriptionType, SubscriberCreateRequest, SubscriberUpdateRequest, Profile, RenewalData, PaymentStatus, ActivationPaymentMethod, RenewalActivationChannel, PaginatedResponse, PaginationParams, UserRole, ServiceType, SubscriberNoteType, EARTHLINK_USER_MANAGEMENT_URL, AgentReseller, AgentRegion, ProfilePackageType, ProfileTypeAdd, ServiceFees, PinCardUnused, type SyncSubscribersDataItem, type SyncSubscribersRequest, type UpdateSubscriptionRequest, type UpdateSubscriptionResponse, type SaveSubscriberFromSyncRequest, type TransactionItem, type CashbackSynchronizationFtthResponse, type CashbackSynchronizationFtthRow, type FtthSubscriptionsCompareResponse, type FtthSubscriptionsCompareItem, type FtthCompareSyncContext, type FtthSyncPeriodDraft, type FtthAppTransactionsResponse, type FtthAppTransactionsItem, type FtthTransactionAmount } from '../types';
import QRCode from 'qrcode';
 
import EditSubscriberModal from '../components/EditSubscriberModal';
import AddNoteModal from '../components/AddNoteModal';
import SubscriberRegionExcelExport from '../components/SubscriberRegionExcelExport';
import Pagination from '../components/Pagination';
import PageSearchDateFilterBar from '../components/filters/PageSearchDateFilterBar';
import OperationalFiltersSidebar from '../components/filters/OperationalFiltersSidebar';
import ListPageWithFilters from '../components/layout/ListPageWithFilters';
import { STANDARD_PAGE_SIZE_OPTIONS } from '../constants/pagination';
import WifiLoaderComponent from '../components/WifiLoaderComponent';
import { 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  Eye, 
  UserPlus,
  Phone,
  X,
  Save,
  CheckSquare,
  Square,
  RefreshCw,
  MoreHorizontal,
  MessageCircle,
  ExternalLink,
  Settings2,
  FileText,
  Check,
  Info,
  FileSpreadsheet,
  Zap,
  Upload,
} from 'lucide-react';

const SUBSCRIBERS_TABLE_COLUMNS: { id: string; label: string }[] = [
  { id: 'activation', label: 'تفعيل' },
  { id: 'secruptionId', label: 'معرف الاشتراك' },
  { id: 'subscriber', label: 'المشترك (الاسم)' },
  { id: 'username', label: 'اسم المستخدم' },
  { id: 'agentReseller', label: 'الرسيلر' },
  { id: 'subscriberRegion', label: 'منطقة المشترك' },
  { id: 'phoneNumber', label: 'رقم الهاتف' },
  { id: 'agentCompanyName', label: 'شركة الوكيل' },
  { id: 'fat', label: 'رقم البناية' },
  { id: 'apartmentNumber', label: 'رقم الشقة' },
  { id: 'zone', label: 'المنطقة' },
  { id: 'noteType', label: 'نوع الملاحظة' },
  { id: 'note', label: 'الملاحظات' },
  { id: 'profile', label: 'الباقة' },
  { id: 'paymentMethod', label: 'طريقة الدفع' },
  { id: 'activationDate', label: 'تاريخ التفعيل' },
  { id: 'expirationDate', label: 'تاريخ الانتهاء' },
  { id: 'status', label: 'الحالة' },
];

/** للتأكد من فتح صفحة إدارة المستخدمين فقط لـ Earthlink، وليس رابط التفعيل المباشر (#/user/activate/xxx) */
function normalizeEarthlinkActivationUrl(url: string | undefined): string | undefined {
  if (!url || typeof url !== 'string') return url;
  const u = url.trim();
  if (/admin\.earthlink\.iq/i.test(u) && (u.includes('#') || u.includes('/user/activate'))) return EARTHLINK_USER_MANAGEMENT_URL;
  return u;
}

function normalizeCompareDate(value: string | null | undefined): string {
  if (!value) return '';
  return value.split('T')[0] ?? value;
}

function ftthCompareDateToInput(date: string | null | undefined): string | undefined {
  const norm = normalizeCompareDate(date);
  return norm || undefined;
}

function resolveFtthCompareIsNewSubscriber(row: {
  isNewSubscriber?: boolean;
  operationType?: string | null;
}): boolean {
  if (!row.isNewSubscriber) return false;
  const op = String(row.operationType ?? '').trim();
  if (op === 'مشترك جديد ثاني شهر 20' || op === 'مشترك لديه خصم 29') return false;
  return true;
}

function ftthCompareRowHasMismatch(row: FtthSubscriptionsCompareItem): boolean {
  if (resolveFtthCompareIsNewSubscriber(row)) return true;
  if (!row.localExpiration) return true;
  const localExp = normalizeCompareDate(row.localExpiration);
  const ftthExp = normalizeCompareDate(row.ftthExpiration);
  return !!(localExp && ftthExp && localExp !== ftthExp);
}

function resolveFtthRenewalPeriodCount(row: FtthSubscriptionsCompareItem): number {
  const activation = Number(row.activationCount ?? 0);
  if (activation > 0) return activation;
  const base = Number(row.basePlanRenewalCount ?? 0);
  const sameDay = Number(row.sameDayBasePlanRenewalCount ?? 0);
  if (base > 1) return base;
  if (sameDay > 1) return sameDay;
  return 1;
}

function ftthDateInputToUtcNoon(date?: string): Date | null {
  const norm = normalizeCompareDate(date);
  if (!norm) return null;
  return new Date(`${norm}T12:00:00`);
}

function daysBetweenFtthDates(start?: string, end?: string): number {
  const a = ftthDateInputToUtcNoon(start);
  const b = ftthDateInputToUtcNoon(end);
  if (!a || !b) return 30;
  return Math.max(1, Math.round((b.getTime() - a.getTime()) / 86400000));
}

function addDaysToFtthDateInput(date: string, days: number): string {
  const d = ftthDateInputToUtcNoon(date);
  if (!d) return date;
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0] ?? date;
}

function createFtthSyncPeriodDraft(
  label: string,
  renewalDate?: string,
  newExpirationDate?: string,
): FtthSyncPeriodDraft {
  return {
    label,
    renewalDate,
    newExpirationDate,
    subscriptionFullyPaid: true,
    amountPaid: 0,
    remainingAmount: 0,
    debtDescription: '',
    serviceFeesEnabled: {},
    serviceFeesFullyPaid: {},
  };
}

function buildFtthSyncPeriods(row: FtthSubscriptionsCompareItem, periodCount: number): FtthSyncPeriodDraft[] {
  const count = Math.max(1, periodCount);
  const latestActivation = ftthCompareDateToInput(row.ftthActivation || row.localActivation);
  const latestExpiration = ftthCompareDateToInput(row.ftthExpiration || row.localExpiration);
  if (!latestActivation || !latestExpiration || count <= 1) {
    return [createFtthSyncPeriodDraft('الفترة 1', latestActivation, latestExpiration)];
  }
  const periodDays = daysBetweenFtthDates(latestActivation, latestExpiration);
  const periods: FtthSyncPeriodDraft[] = [];
  let nextActivation = latestActivation;
  let nextExpiration = latestExpiration;
  for (let i = count; i >= 1; i -= 1) {
    if (i === count) {
      periods.unshift(createFtthSyncPeriodDraft(`الشهر ${i}`, nextActivation, nextExpiration));
    } else {
      const exp = nextActivation;
      const act = addDaysToFtthDateInput(exp, -periodDays);
      periods.unshift(createFtthSyncPeriodDraft(`الشهر ${i}`, act, exp));
      nextActivation = act;
      nextExpiration = exp;
    }
  }
  return periods;
}

function splitFtthCustomerName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: '—', lastName: '—' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '—' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

function resolveFtthCompareCustomerId(row: FtthSubscriptionsCompareItem): string | undefined {
  const id = (row.customerId ?? row.customer?.id ?? '').toString().trim();
  return id || undefined;
}

function resolveFtthCompareCustomerName(row: FtthSubscriptionsCompareItem): string {
  return (
    row.customerName?.trim() ||
    row.customer?.displayValue?.trim() ||
    row.username?.trim() ||
    ''
  );
}

function resolveFtthCompareLocalPackagePrice(
  row: FtthSubscriptionsCompareItem,
  profiles: Profile[],
): number | null {
  const pkg = (row.packageName ?? '').trim().toLowerCase();
  if (!pkg) return null;
  const match = profiles.find((p) => (p.name ?? '').trim().toLowerCase() === pkg);
  if (!match) return null;
  if (match.balanceDeductionAmount != null && match.balanceDeductionAmount > 0) {
    return match.balanceDeductionAmount;
  }
  return match.salePrice ?? null;
}

function buildSyntheticSubscriberFromFtthRow(
  row: FtthSubscriptionsCompareItem,
  resellerId: string,
  zone?: string | null,
  periods?: FtthSyncPeriodDraft[],
): Subscriber {
  const { firstName, lastName } = splitFtthCustomerName(resolveFtthCompareCustomerName(row) || row.username || '');
  const firstPeriod = periods?.[0];
  const lastPeriod = periods?.[periods.length - 1];
  const username = (row.username ?? '').trim() || 'ftth-user';
  return {
    id: '',
    username,
    firstName,
    lastName,
    fullName: resolveFtthCompareCustomerName(row) || username,
    phoneNumber: '',
    isActive: true,
    activationDate: firstPeriod?.renewalDate ?? new Date().toISOString().split('T')[0],
    expirationDate: lastPeriod?.newExpirationDate ?? firstPeriod?.newExpirationDate,
    subscriptionType: SubscriptionType.Paid,
    status: SubscriptionStatus.Active,
    paymentStatus: PaymentStatus.Paid,
    daysUntilExpiry: 0,
    createdAt: new Date().toISOString(),
    profileName: row.packageName?.trim() || '—',
    profilePrice: 0,
    agentCompanyName: '',
    agentResellerId: resellerId,
    zone: zone ?? undefined,
  };
}

function resolveFtthPartnerId(resellers: AgentReseller[], resellerId: string): string {
  const reseller = resellers.find((r) => r.id === resellerId);
  if (!reseller || reseller.serviceType !== ServiceType.Ftth) return '';
  return reseller.ftthPartnerId?.trim() ?? '';
}

// (SAS Python activation) تم تعليقها مؤقتاً — لا يتم تنفيذ أي منطق هنا حالياً.

const STORAGE_KEY_VISIBLE_COLUMNS = 'wakeel_subscribers_visible_columns';

const REGION_BADGE_COLORS = [
  'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200 border-blue-200 dark:border-blue-700',
  'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-200 border-purple-200 dark:border-purple-700',
  'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200 border-emerald-200 dark:border-emerald-700',
  'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200 border-amber-200 dark:border-amber-700',
  'bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-200 border-rose-200 dark:border-rose-700',
  'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-200 border-cyan-200 dark:border-cyan-700',
];

function pickRegionBadgeColor(regionKey: string): string {
  let hash = 0;
  for (let i = 0; i < regionKey.length; i += 1) {
    hash = (hash * 31 + regionKey.charCodeAt(i)) >>> 0;
  }
  return REGION_BADGE_COLORS[hash % REGION_BADGE_COLORS.length];
}

/** عنوان واجهة سكربت البايثون SAS (زر تفعيل المشترك عند SAS): تسجيل الدخول /sas/login، التفعيل /sas/activate. إنتاج https://api.execute-iq.com/apipy، تطوير localhost. يمكن تخطيه بـ REACT_APP_SAS_PYTHON_API_URL */
// const SAS_PYTHON_API_BASE =
//   process.env.REACT_APP_SAS_PYTHON_API_URL ||
//   (process.env.NODE_ENV === 'production' ? 'https://api.execute-iq.com/apipy' : 'http://localhost:8000');

const SUBSCRIBER_NOTE_TYPE_LABELS: Record<number, string> = {
  [SubscriberNoteType.NoResponse]: 'لم يتم الرد',
  [SubscriberNoteType.WillActivateSoon]: 'ستتم التفعيل قريباً',
  [SubscriberNoteType.DoesNotWantActivation]: 'لا يرغب في التفعيل',
  [SubscriberNoteType.BadService]: 'سوء خدمة',
  [SubscriberNoteType.NeedsMaintenance]: 'يحتاج صيانة',
  [SubscriberNoteType.Other]: 'أخرى',
};

function getSubscriberNoteTypeLabel(noteType?: SubscriberNoteType | null, note?: string | null): string {
  const hasFreeNote = (note ?? '').toString().trim().length > 0;
  if (!noteType) return hasFreeNote ? 'أخرى' : '—';
  return SUBSCRIBER_NOTE_TYPE_LABELS[noteType] ?? String(noteType);
}

function getSubscriberNoteTypeBadge(noteType?: SubscriberNoteType | null, note?: string | null) {
  const label = getSubscriberNoteTypeLabel(noteType, note);
  if (label === '—') return <span className="text-gray-400">—</span>;

  const normalizedType: SubscriberNoteType | null =
    noteType ?? (((note ?? '').toString().trim().length > 0) ? SubscriberNoteType.Other : null);

  const base = 'inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-full';
  const styles: Record<number, string> = {
    [SubscriberNoteType.NoResponse]:
      'bg-gray-100 text-gray-800 dark:bg-gray-900/20 dark:text-gray-300',
    [SubscriberNoteType.WillActivateSoon]:
      'bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-300',
    [SubscriberNoteType.DoesNotWantActivation]:
      'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-300',
    [SubscriberNoteType.BadService]:
      'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300',
    [SubscriberNoteType.NeedsMaintenance]:
      'bg-purple-100 text-purple-800 dark:bg-purple-900/20 dark:text-purple-300',
    [SubscriberNoteType.Other]:
      'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/20 dark:text-indigo-300',
  };

  const cls = normalizedType ? (styles[normalizedType] ?? styles[SubscriberNoteType.Other]) : styles[SubscriberNoteType.Other];
  return <span className={`${base} ${cls}`}>{label}</span>;
}

function getDefaultVisibleColumns(): Record<string, boolean> {
  return SUBSCRIBERS_TABLE_COLUMNS.reduce<Record<string, boolean>>((acc, col) => {
    acc[col.id] = true;
    return acc;
  }, {});
}

function loadVisibleColumns(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_VISIBLE_COLUMNS);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, boolean>;
      const defaults = getDefaultVisibleColumns();
      return { ...defaults, ...parsed };
    }
  } catch (_) {}
  return getDefaultVisibleColumns();
}

/** Card / Wallet وغيرها — للجدول الرئيسي ومزامنة المعاملات */
function formatPaymentMethodLabel(raw?: string | null): string {
  if (raw == null || String(raw).trim() === '') return '—';
  const v = String(raw).trim();
  const lower = v.toLowerCase();
  if (lower === 'card') return 'بطاقة دفع';
  if (lower === 'wallet') return 'محفظة الرصيد';
  return v;
}

const FTTH_COMPARE_DATE_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
};

const FTTH_COMPARE_PAYMENT_BADGE_STYLES: Record<string, string> = {
  'مشترك جديد':
    'bg-blue-100 text-blue-700 dark:bg-blue-900/45 dark:text-blue-200 ring-1 ring-blue-400/50',
  'محفظة الوكيل':
    'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/45 dark:text-emerald-200 ring-1 ring-emerald-400/50',
  'محفظة المشترك او تطبيق الوطني':
    'bg-violet-100 text-violet-800 dark:bg-violet-900/45 dark:text-violet-200 ring-1 ring-violet-400/50',
  'بطاقة دفع':
    'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-900/45 dark:text-fuchsia-200 ring-1 ring-fuchsia-400/50',
  'محفظة الرصيد':
    'bg-teal-100 text-teal-800 dark:bg-teal-900/45 dark:text-teal-200 ring-1 ring-teal-400/50',
  card: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-900/45 dark:text-fuchsia-200 ring-1 ring-fuchsia-400/50',
  wallet: 'bg-teal-100 text-teal-800 dark:bg-teal-900/45 dark:text-teal-200 ring-1 ring-teal-400/50',
};

function resolveFtthComparePartnerId(resellers: AgentReseller[], resellerId: string): string {
  return resolveFtthPartnerId(resellers, resellerId);
}

function resolveFtthTransactionAmountValue(
  row: { transactionAmount?: FtthTransactionAmount | number | null },
): number | null {
  const raw = row.transactionAmount;
  if (raw == null) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'object' && raw.value != null && Number.isFinite(Number(raw.value))) {
    return Number(raw.value);
  }
  return null;
}

function mapFtthAppTransactionToCompareItem(item: FtthAppTransactionsItem): FtthSubscriptionsCompareItem {
  return {
    customerName: item.customerName,
    customerId: item.customerId,
    customer: item.customerId
      ? { id: item.customerId, displayValue: item.customerName }
      : undefined,
    username: item.username,
    packageName: item.packageName,
    ftthActivation: item.startsAt,
    ftthExpiration: item.endsAt,
    localActivation: item.localActivation,
    localExpiration: item.localExpiration,
    paymentType: item.paymentType,
    planPrice: item.planPrice,
    transactionAmount: item.transactionAmount,
    operationType: item.operationType,
    transactionType: item.transactionType,
    isNewSubscriber: resolveFtthCompareIsNewSubscriber(item),
    activationCount: item.activationCount,
  };
}

function ftthComparePaymentLabel(paymentType?: string | null): string {
  const raw = String(paymentType ?? '').trim();
  if (!raw) return '—';
  const mapped = formatPaymentMethodLabel(raw);
  return mapped !== raw && mapped !== '—' ? mapped : raw;
}

function ftthComparePaymentBadgeClass(paymentType?: string | null): string {
  const key = String(paymentType ?? '').trim();
  if (!key) {
    return 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200 ring-1 ring-slate-300/50';
  }
  if (FTTH_COMPARE_PAYMENT_BADGE_STYLES[key]) {
    return FTTH_COMPARE_PAYMENT_BADGE_STYLES[key];
  }
  const lower = key.toLowerCase();
  if (lower.includes('كاش') || lower.includes('cash')) {
    return 'bg-amber-100 text-amber-900 dark:bg-amber-900/45 dark:text-amber-200 ring-1 ring-amber-400/50';
  }
  if (lower.includes('ماستر') || lower.includes('master')) {
    return 'bg-sky-100 text-sky-800 dark:bg-sky-900/45 dark:text-sky-200 ring-1 ring-sky-400/50';
  }
  if (key.includes('محفظة الوكيل')) {
    return FTTH_COMPARE_PAYMENT_BADGE_STYLES['محفظة الوكيل'];
  }
  if (key.includes('محفظة المشترك') || key.includes('تطبيق الوطني')) {
    return FTTH_COMPARE_PAYMENT_BADGE_STYLES['محفظة المشترك او تطبيق الوطني'];
  }
  return `${pickRegionBadgeColor(key)} ring-1 ring-black/5 dark:ring-white/10`;
}

/** عمود طريقة الدفع — يعتمد على payment_method من استجابة sync-subscribers (Wallet / Card) */
function formatSyncWalletOrPaymentDisplay(row: { payment_method?: string }): string {
  return formatPaymentMethodLabel(row.payment_method);
}

/** عمود المعاملات: wallet_owner_type إن وُجد، وإلا payment_method بنفس منطق المزامنة */
function formatTransactionPaymentDisplay(row: { wallet_owner_type?: string | null; payment_method?: string }): string {
  const wt = row.wallet_owner_type != null && String(row.wallet_owner_type).trim() !== ''
    ? String(row.wallet_owner_type).trim()
    : '';
  if (wt) {
    return wt.toLowerCase() === 'customer' ? 'بطاقة دفع' : 'محفظة الرصيد';
  }
  return formatSyncWalletOrPaymentDisplay(row);
}

/** مزامنة تلقائياً: الصفوف بدون اسم مستخدم/خط لا تُعرض */
function resolveAutoSyncRowUsername(row: CashbackSynchronizationFtthRow): string {
  return (row.localUsername ?? row.externalMsisdn ?? row.deviceUsername ?? row.username ?? '')
    .toString()
    .trim();
}

function sasSyncRowHasMismatch(row: CashbackSynchronizationFtthRow): boolean {
  if (row.diffFields && row.diffFields.length > 0) return true;
  const ext = row.externalEndDate ?? row.expirationDate ?? row.subscriptionEndsAt;
  const local = row.localExpirationDate ?? row.localSubscriptionEndsAt;
  if (!ext || !local) return true;
  return new Date(ext).getTime() !== new Date(local).getTime();
}

function filterAutoSyncFtthRowsWithDeviceUsername(
  res: CashbackSynchronizationFtthResponse
): CashbackSynchronizationFtthResponse {
  const data = (res.data ?? []).filter((row) => resolveAutoSyncRowUsername(row) !== '');
  return { ...res, data, count: data.length };
}

function formatRenewalProfileOptionLabel(profile: Profile, formatNumber: (n: number, opts?: { suffix?: string }) => string): string {
  if (profile.packageType === ProfilePackageType.Extension) {
    return `${profile.name} - تمديد مجاني (${profile.renewalPeriod || 30} يوم)`;
  }
  if (profile.packageType === ProfilePackageType.SpecialOffer) {
    return `${profile.name} - ${formatNumber(profile.salePrice || 0, { suffix: ' د.ع' })} — عرض خاص (${profile.renewalPeriod || 30} يوم)`;
  }
  return `${profile.name} - ${formatNumber(profile.salePrice || 0, { suffix: ' د.ع' })} (${profile.renewalPeriod || 30} يوم)`;
}

const SubscribersPage: React.FC = () => {
  const { confirmDelete } = useConfirmation();
  const { user } = useAuth();
  const { online, refreshPendingCount } = useOffline();
  const { formatNumber, formatDate, locale } = useDigits();
  const navigate = useNavigate();

  const [searchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatus | 'all'>('all');
  const [sortDescending, setSortDescending] = useState<boolean>(true);
  const [maxDaysUntilExpiry, setMaxDaysUntilExpiry] = useState<string>('');
  const [appliedMaxDaysUntilExpiry, setAppliedMaxDaysUntilExpiry] = useState<string>('');
  const [fatFilter, setFatFilter] = useState<string>('');
  const [apartmentNumberFilter, setApartmentNumberFilter] = useState<string>('');
  const [zoneFilter, setZoneFilter] = useState<string>('');
  const [profileIdsFilter, setProfileIdsFilter] = useState<string[]>([]);
  const [appliedFatFilter, setAppliedFatFilter] = useState<string>('');
  const [appliedApartmentNumberFilter, setAppliedApartmentNumberFilter] = useState<string>('');
  const [appliedZoneFilter, setAppliedZoneFilter] = useState<string>('');
  const [appliedProfileIdsFilter, setAppliedProfileIdsFilter] = useState<string[]>([]);
  const [noteTypeFilter, setNoteTypeFilter] = useState<string>('all');
  const [appliedNoteTypeFilter, setAppliedNoteTypeFilter] = useState<string>('all');
  const [extensionActivationFilter, setExtensionActivationFilter] = useState<boolean>(false);
  const [appliedExtensionActivationFilter, setAppliedExtensionActivationFilter] = useState<boolean>(false);
  const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
  const [expirationFromDate, setExpirationFromDate] = useState('');
  const [expirationToDate, setExpirationToDate] = useState('');
  const [appliedExpirationFromDate, setAppliedExpirationFromDate] = useState('');
  const [appliedExpirationToDate, setAppliedExpirationToDate] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showExcelExportModal, setShowExcelExportModal] = useState(false);
  const [showRenewalModal, setShowRenewalModal] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [selectedSubscriberForEdit, setSelectedSubscriberForEdit] = useState<Subscriber | null>(null);
  const [selectedSubscriberForNote, setSelectedSubscriberForNote] = useState<Subscriber | null>(null);
  const [selectedSubscriberForRenewal, setSelectedSubscriberForRenewal] = useState<Subscriber | null>(null);
  const [renewalViaSasTab, setRenewalViaSasTab] = useState(false);
  /** true فقط عند فتح التفعيل من أيقونة الجدول — يستدعي لوحة FTTH الحقيقية */
  const [ftthDirectPanelActivate, setFtthDirectPanelActivate] = useState(false);
  /** تُثبَّت عند فتح مودال التأكيد حتى لا تُستدعى واجهة اللوحة من مسارات الإجراءات */
  const [pendingConfirmUsesFtthPanel, setPendingConfirmUsesFtthPanel] = useState(false);
  const ftthDirectPanelActivateRef = useRef(false);
  const [sasLinkLoading, setSasLinkLoading] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<any>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showActionsDropdown, setShowActionsDropdown] = useState(false);
  const [sendReminderLoading, setSendReminderLoading] = useState(false);
  const [profileSearchInAdd, setProfileSearchInAdd] = useState('');
  const [showProfileDropdownAdd, setShowProfileDropdownAdd] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownAddRef = useRef<HTMLDivElement>(null);
  /** يمنع إعادة ضبط المبلغ الواصل عند إعادة جلب قائمة الباقات دون تغيير الاختيار */
  const renewalProfileIdForAmountSyncRef = useRef<string>('');
  const renewalFullyReceivedForAmountSyncRef = useRef(true);
  /** واصل = المبلغ كامل؛ غير واصل = إدخال المبلغ الواصل يدوياً */
  const [renewalAmountFullyReceived, setRenewalAmountFullyReceived] = useState(true);
  const RENEWAL_MODAL_STEPS = [
    { id: 1, label: 'باقة أو PIN' },
    { id: 2, label: 'نوع التفعيل' },
    { id: 3, label: 'نوع الدفع' },
    { id: 4, label: 'تفعيل' },
  ] as const;
  const [renewalModalStep, setRenewalModalStep] = useState<number>(1);
  const [renewalSource, setRenewalSource] = useState<'package' | 'pin'>('package');
  const [renewalActivationTypeChosen, setRenewalActivationTypeChosen] = useState(false);
  const [renewalPaymentTypeChosen, setRenewalPaymentTypeChosen] = useState(false);
  const [showRenewalConfirmModal, setShowRenewalConfirmModal] = useState(false);
  const [pendingRenewalSubmit, setPendingRenewalSubmit] = useState<RenewalData | null>(null);
  const columnSettingsRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const [visibleColumns, setVisibleColumns] = useState<Record<string, boolean>>(() => loadVisibleColumns());
  const [showColumnSettings, setShowColumnSettings] = useState(false);
  const [showSasCredentialsModal, setShowSasCredentialsModal] = useState(false);
  const [sasCredsBaseUrl, setSasCredsBaseUrl] = useState('');
  const [sasCredsUsername, setSasCredsUsername] = useState('');
  const [sasCredsPassword, setSasCredsPassword] = useState('');
  type SasSyncStep = 'form' | 'failed' | 'sync_subscribers_loading' | 'sync_subscribers_list' | 'transactions_loading' | 'transactions_list';
  const [sasSyncStep, setSasSyncStep] = useState<SasSyncStep>('form');
  const [sasPreviewError, setSasPreviewError] = useState('');
  const [syncSubscribersList, setSyncSubscribersList] = useState<SyncSubscribersDataItem[] | null>(null);
  const [syncTransactionsList, setSyncTransactionsList] = useState<TransactionItem[] | null>(null);
  const [activatedSubscriptionIds, setActivatedSubscriptionIds] = useState<Set<number>>(new Set());
  const [savedSubscriberRowIds, setSavedSubscriberRowIds] = useState<Set<number>>(new Set());
  const [updatingSubscriptionId, setUpdatingSubscriptionId] = useState<number | null>(null);
  const [savingSubscriberRowId, setSavingSubscriberRowId] = useState<number | null>(null);
  /** صف المعاينة لتفعيل غير مدفوع: يُعرض حقل مبلغ الدين وزر تأكيد */
  const [unpaidActivationRowId, setUnpaidActivationRowId] = useState<number | null>(null);
  const [unpaidDebtAmountInput, setUnpaidDebtAmountInput] = useState('');
  /** عند وجود أكثر من رسيلر: الرسيلر المختار للمزامنة (يُمرَّر كـ resellerId). */
  const [selectedSyncResellerId, setSelectedSyncResellerId] = useState<string | null>(null);
  const [syncServiceFeesList, setSyncServiceFeesList] = useState<ServiceFees[]>([]);
  const [syncSaveServiceFeesId, setSyncSaveServiceFeesId] = useState('');
  const [syncSaveServiceFeesPrice, setSyncSaveServiceFeesPrice] = useState<number | undefined>(undefined);
  const [syncSaveServiceFeesFullyPaid, setSyncSaveServiceFeesFullyPaid] = useState(true);
  const [selectedOperationalRegionId, setSelectedOperationalRegionId] = useState<string>('');
  const [selectedOperationalResellerId, setSelectedOperationalResellerId] = useState<string>('');
  /** بعد التفعيل أو التفعيل (دين): عرض مودال لاختيار إرسال واتساب أو إلغاء. */
  const [postActivationWhatsApp, setPostActivationWhatsApp] = useState<{ subscriberId: string; mode: 'activation' | 'details' } | null>(null);
  const [showAutoSyncModal, setShowAutoSyncModal] = useState(false);
  const [autoSyncFtthResult, setAutoSyncFtthResult] = useState<CashbackSynchronizationFtthResponse | null>(null);
  const [showFtthCompareFormModal, setShowFtthCompareFormModal] = useState(false);
  const [showFtthCompareModal, setShowFtthCompareModal] = useState(false);
  const [showFtthSyncTypeModal, setShowFtthSyncTypeModal] = useState(false);
  const [showFtthWalletFormModal, setShowFtthWalletFormModal] = useState(false);
  const [showFtthAppTransactionsModal, setShowFtthAppTransactionsModal] = useState(false);
  const [ftthAppTransactionsResult, setFtthAppTransactionsResult] = useState<FtthAppTransactionsResponse | null>(null);
  const [ftthCompareResult, setFtthCompareResult] = useState<FtthSubscriptionsCompareResponse | null>(null);
  const [ftthCompareRegionId, setFtthCompareRegionId] = useState('');
  const [ftthCompareResellerId, setFtthCompareResellerId] = useState('');
  const [ftthComparePartnerId, setFtthComparePartnerId] = useState('');
  const [ftthCompareDays, setFtthCompareDays] = useState(7);
  const [autoSyncSaveServiceFeesId, setAutoSyncSaveServiceFeesId] = useState('');
  const [autoSyncSaveServiceFeesPrice, setAutoSyncSaveServiceFeesPrice] = useState<number | undefined>(undefined);
  const [autoSyncSaveServiceFeesFullyPaid, setAutoSyncSaveServiceFeesFullyPaid] = useState(true);
  const [savingFtthRowIndex, setSavingFtthRowIndex] = useState<number | null>(null);
  const [openingRenewalFtthRowIndex, setOpeningRenewalFtthRowIndex] = useState<number | null>(null);
  const [openingFtthCompareRowIndex, setOpeningFtthCompareRowIndex] = useState<number | null>(null);
  const [savedFtthRowIndices, setSavedFtthRowIndices] = useState<Set<number>>(new Set());
  const [activatedFtthRowIndices, setActivatedFtthRowIndices] = useState<Set<number>>(new Set());
  const [activatedFtthCompareRowIndices, setActivatedFtthCompareRowIndices] = useState<Set<number>>(new Set());
  const [pendingFtthRenewalRowIndex, setPendingFtthRenewalRowIndex] = useState<number | null>(null);
  const [pendingFtthCompareRowIndex, setPendingFtthCompareRowIndex] = useState<number | null>(null);
  const [ftthCompareSyncContext, setFtthCompareSyncContext] = useState<FtthCompareSyncContext | null>(null);
  const [ftthSyncPeriods, setFtthSyncPeriods] = useState<FtthSyncPeriodDraft[]>([]);
  const [ftthSyncSubmitting, setFtthSyncSubmitting] = useState(false);

  const toggleColumnVisibility = (id: string) => {
    setVisibleColumns((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(STORAGE_KEY_VISIBLE_COLUMNS, JSON.stringify(next));
      } catch (_) {}
      return next;
    });
  };

  const col = (id: string) => (visibleColumns[id] !== false ? '' : 'hidden');

  const getSubscriberRegion = (subscriber: Subscriber): { name: string; badgeClass: string } => {
    const byRegionName = (subscriber.regionName ?? '').trim();
    const byResellerName = (subscriber.agentResellerName ?? '').trim();
    const byLookup = myResellers.find((r) => r.id === subscriber.agentResellerId)?.regionName?.trim()
      || myRegions.find((r) => r.id === subscriber.regionId)?.name?.trim()
      || myResellers.find((r) => r.id === subscriber.agentResellerId)?.name?.trim()
      || '';
    const regionName = byRegionName || byResellerName || byLookup;
    if (!regionName) {
      return {
        name: 'بدون منطقة',
        badgeClass: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-600',
      };
    }
    return { name: regionName, badgeClass: pickRegionBadgeColor(regionName.toLowerCase()) };
  };

  const getResellerBadge = (subscriber: Subscriber) => {
    const name =
      (subscriber.agentResellerName ?? '').trim() ||
      myResellers.find((r) => r.id === subscriber.agentResellerId)?.name?.trim() ||
      '';
    if (!name) return <span className="text-gray-400">—</span>;
    const key = (subscriber.agentResellerId || name).toLowerCase();
    return (
      <span
        className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border ${pickRegionBadgeColor(key)}`}
      >
        {name}
      </span>
    );
  };

  // Form state for adding new subscriber
  const [formData, setFormData] = useState<SubscriberCreateRequest>({
    secruptionId: '',
    username: '',
    password: '',
    firstName: '',
    lastName: '',
    phoneNumber: '',
    noteType: SubscriberNoteType.NoResponse,
    note: '',
    profileId: '',
    activationDate: new Date().toISOString().split('T')[0],
    expirationDate: new Date().toISOString().split('T')[0],
    subscriptionType: SubscriptionType.Paid,
    fat: '',
    apartmentNumber: '',
    zone: '',
    agentResellerId: ''
  });

  const emptyRenewalData = (): RenewalData => ({
    subscriberId: '',
    newProfileId: '',
    paymentStatus: PaymentStatus.Paid,
    overrideSalePrice: 0,
    amountPaid: 0,
    notes: '',
    remainingAmount: 0,
    debtDescription: '',
    debtDueDate: '',
    serviceFeesId: '',
    serviceFeesPrice: undefined,
    serviceFeesAmountPaid: undefined,
    activationPaymentMethod: ActivationPaymentMethod.Cash,
    activationChannel: RenewalActivationChannel.Normal,
    masterInvoiceImageUrl: undefined,
  });

  // Form state for renewal
  const [renewalData, setRenewalData] = useState<RenewalData>(emptyRenewalData);
  const [masterInvoiceFileName, setMasterInvoiceFileName] = useState<string>('');
  const [masterInvoiceUploading, setMasterInvoiceUploading] = useState(false);
  const [ftthPanelActivating, setFtthPanelActivating] = useState(false);
  /** مفعّل = تُضاف أجور الخدمة للفاتورة؛ مطفأ = لا يُحسب ولا يُسجَّل دين */
  const [activationServiceFeesEnabled, setActivationServiceFeesEnabled] = useState<Record<string, boolean>>({});
  /** واصل/غير واصل لكل أجر مفعّل — غير واصل = يُسجَّل كدين على المشترك */
  const [activationServiceFeesFullyPaid, setActivationServiceFeesFullyPaid] = useState<Record<string, boolean>>({});

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const { data: subscribersResponse, error, isLoading } = useQuery<PaginatedResponse<Subscriber>>({
    queryKey: ['subscribers', 'offline', online, currentPage, pageSize, debouncedSearchTerm, statusFilter, sortDescending, appliedMaxDaysUntilExpiry, appliedFatFilter, appliedApartmentNumberFilter, appliedZoneFilter, appliedProfileIdsFilter, appliedNoteTypeFilter, appliedExtensionActivationFilter, appliedExpirationFromDate, appliedExpirationToDate, selectedOperationalRegionId, selectedOperationalResellerId],
    queryFn: async () => {
      const daysNum = appliedMaxDaysUntilExpiry.trim() === '' ? undefined : parseInt(appliedMaxDaysUntilExpiry, 10);
      const noteTypeNum =
        appliedNoteTypeFilter === 'all' ? undefined : (parseInt(appliedNoteTypeFilter, 10) as SubscriberNoteType);
      const rawSearch = debouncedSearchTerm && debouncedSearchTerm.trim() ? debouncedSearchTerm.trim() : '';
      const employeeRequiresTwoWords =
        user?.role === UserRole.Employee && !hasPageAction(user, 'Subscribers', 'details');
      const searchWords = rawSearch ? rawSearch.split(/\s+/).filter(Boolean) : [];
      const effectiveSearch =
        !rawSearch
          ? undefined
          : employeeRequiresTwoWords && searchWords.length < 2
            ? undefined
            : rawSearch;
      const params: PaginationParams = {
        page: currentPage,
        pageSize: pageSize,
        search: effectiveSearch,
        status: statusFilter !== 'all' ? statusFilter.toString() : undefined,
        sortDescending: sortDescending,
        maxDaysUntilExpiry: daysNum !== undefined && !isNaN(daysNum) && daysNum >= 0 ? daysNum : undefined,
        fat: appliedFatFilter.trim() || undefined,
        apartmentNumber: appliedApartmentNumberFilter.trim() || undefined,
        zone: appliedZoneFilter.trim() || undefined,
        profileIds: appliedProfileIdsFilter.length > 0 ? appliedProfileIdsFilter : undefined,
        noteType: noteTypeNum !== undefined && !isNaN(noteTypeNum as any) ? noteTypeNum : undefined,
        hasExtensionActivation: appliedExtensionActivationFilter || undefined,
        expirationFromDate: appliedExpirationFromDate.trim() || undefined,
        expirationToDate: appliedExpirationToDate.trim() || undefined,
        ...buildRegionResellerFilterParams(
          selectedOperationalRegionId,
          selectedOperationalResellerId,
          myResellers
        ),
      };
      if (params.maxDaysUntilExpiry === undefined) delete params.maxDaysUntilExpiry;
      if (params.fat === undefined) delete params.fat;
      if (params.apartmentNumber === undefined) delete params.apartmentNumber;
      if (params.zone === undefined) delete params.zone;
      if (params.profileIds === undefined) delete params.profileIds;
      if (params.noteType === undefined) delete params.noteType;
      if (params.hasExtensionActivation === undefined) delete params.hasExtensionActivation;
      if (params.expirationFromDate === undefined) delete params.expirationFromDate;
      if (params.expirationToDate === undefined) delete params.expirationToDate;
      return fetchSubscribersWithCache(online, params);
    },
    enabled: true,
  });

  const subscribers = React.useMemo(
    () => subscribersResponse?.data ?? [],
    [subscribersResponse?.data]
  );
  const renewalResellerIdForQuery =
    (selectedSubscriberForRenewal?.agentResellerId ?? '').trim() ||
    ftthCompareSyncContext?.resellerId ||
    undefined;
  const selectedSubscriber = React.useMemo(() => {
    if (selectedSubscriberForRenewal) return selectedSubscriberForRenewal;
    if (ftthCompareSyncContext) {
      return buildSyntheticSubscriberFromFtthRow(
        ftthCompareSyncContext.row,
        ftthCompareSyncContext.resellerId,
        ftthCompareSyncContext.zone,
        ftthSyncPeriods,
      );
    }
    return subscribers?.find((s) => s.id === renewalData.subscriberId) ?? null;
  }, [selectedSubscriberForRenewal, ftthCompareSyncContext, ftthSyncPeriods, subscribers, renewalData.subscriberId]);
  const renewalResellerIdForProfiles = renewalResellerIdForQuery;

  const { data: profilesResponse } = useQuery({
    queryKey: ['profiles', 'all', online, selectedOperationalResellerId],
    queryFn: () => fetchProfilesWithCache(online, { page: 1, pageSize: 100, resellerId: selectedOperationalResellerId || undefined }),
  });

  const profiles = React.useMemo(
    () => (profilesResponse?.data ?? []) as Profile[],
    [profilesResponse]
  );
  const activeProfiles = React.useMemo(
    () => profiles.filter((p) => p.isActive),
    [profiles]
  );
  const { data: ftthCompareProfilesResponse } = useQuery({
    queryKey: ['profiles', 'ftth-compare', ftthCompareResellerId, online],
    queryFn: () => fetchProfilesWithCache(online, { page: 1, pageSize: 200, resellerId: ftthCompareResellerId }),
    enabled: showFtthCompareModal && !!ftthCompareResellerId,
  });
  const ftthCompareProfiles = React.useMemo(
    () => ((ftthCompareProfilesResponse?.data ?? []) as Profile[]).filter((p) => p.isActive),
    [ftthCompareProfilesResponse],
  );
  const { data: renewalProfiles = [] } = useQuery<Profile[]>({
    queryKey: ['renewal-profiles', renewalResellerIdForProfiles ?? '__no_reseller__'],
    queryFn: () => apiService.getRenewalProfiles(renewalResellerIdForProfiles!),
    enabled: showRenewalModal && !!renewalResellerIdForProfiles,
  });

  const { data: activationServiceFeesList = [] } = useQuery<ServiceFees[]>({
    queryKey: ['serviceFees', 'activation', renewalResellerIdForProfiles ?? '__no_reseller__'],
    queryFn: () => apiService.getServiceFees(undefined, renewalResellerIdForProfiles!),
    enabled: showRenewalModal && !!renewalResellerIdForProfiles,
  });

  const enabledActivationServiceFees = React.useMemo(
    () => activationServiceFeesList.filter((f) => activationServiceFeesEnabled[f.id] !== false),
    [activationServiceFeesList, activationServiceFeesEnabled]
  );

  const activationServiceFeesTotal = React.useMemo(
    () => enabledActivationServiceFees.reduce((sum, f) => sum + (f.price ?? 0), 0),
    [enabledActivationServiceFees]
  );

  const isActivationServiceFeeFullyPaid = React.useCallback(
    (feeId: string) => activationServiceFeesFullyPaid[feeId] !== false,
    [activationServiceFeesFullyPaid]
  );

  const activationServiceFeesDebtTotal = React.useMemo(
    () =>
      enabledActivationServiceFees
        .filter((f) => !isActivationServiceFeeFullyPaid(f.id))
        .reduce((sum, f) => sum + (f.price ?? 0), 0),
    [enabledActivationServiceFees, isActivationServiceFeeFullyPaid]
  );

  const hasActivationServiceFeesDebt = activationServiceFeesDebtTotal > 0;

  const effectiveSyncServiceFeesList = React.useMemo(
    () => (syncServiceFeesList.length > 0 ? syncServiceFeesList : activationServiceFeesList),
    [syncServiceFeesList, activationServiceFeesList]
  );
  const selectedSyncSaveServiceFee = React.useMemo(
    () => effectiveSyncServiceFeesList.find((f) => f.id === syncSaveServiceFeesId) ?? null,
    [effectiveSyncServiceFeesList, syncSaveServiceFeesId]
  );
  const syncSaveServiceFeesPriceValue = selectedSyncSaveServiceFee
    ? (syncSaveServiceFeesPrice ?? selectedSyncSaveServiceFee.price ?? 0)
    : 0;

  const resetSyncServiceFeesState = () => {
    setSyncServiceFeesList([]);
    setSyncSaveServiceFeesId('');
    setSyncSaveServiceFeesPrice(undefined);
    setSyncSaveServiceFeesFullyPaid(true);
  };

  const effectiveAutoSyncServiceFeesList = React.useMemo(
    () => (autoSyncFtthResult?.serviceFees?.length ? autoSyncFtthResult.serviceFees : activationServiceFeesList),
    [autoSyncFtthResult?.serviceFees, activationServiceFeesList]
  );
  const selectedAutoSyncSaveServiceFee = React.useMemo(
    () => effectiveAutoSyncServiceFeesList.find((f) => f.id === autoSyncSaveServiceFeesId) ?? null,
    [effectiveAutoSyncServiceFeesList, autoSyncSaveServiceFeesId]
  );
  const autoSyncSaveServiceFeesPriceValue = selectedAutoSyncSaveServiceFee
    ? (autoSyncSaveServiceFeesPrice ?? selectedAutoSyncSaveServiceFee.price ?? 0)
    : 0;

  const resetAutoSyncServiceFeesState = () => {
    setAutoSyncSaveServiceFeesId('');
    setAutoSyncSaveServiceFeesPrice(undefined);
    setAutoSyncSaveServiceFeesFullyPaid(true);
  };

  const buildAutoSyncSaveServiceFeesParams = () =>
    autoSyncSaveServiceFeesId
      ? {
          serviceFeesId: autoSyncSaveServiceFeesId,
          serviceFeesAmountPaid: autoSyncSaveServiceFeesFullyPaid ? autoSyncSaveServiceFeesPriceValue : 0,
        }
      : {};

  useEffect(() => {
    if (Array.isArray(profiles) && profiles.length > 0) {
      cacheProfiles(profiles).catch(() => {});
    }
  }, [profiles]);

  const filteredProfilesForAdd = React.useMemo(() => {
    const list = Array.isArray(activeProfiles) ? activeProfiles : [];
    const q = (profileSearchInAdd || '').trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        String(p.salePrice || '').includes(q) ||
        (p.id || '').toLowerCase().includes(q)
    );
  }, [activeProfiles, profileSearchInAdd]);

  const { data: overdueDebtsResponse } = useQuery({
    queryKey: ['overdue-unpaid-debts', 'subscriber-ids'],
    queryFn: () => apiService.getOverdueUnpaidDebts({ page: 1, pageSize: 10000 }),
    enabled: true,
  });

  const subscriberIdsWithOverdueDebt = React.useMemo(() => {
    const debts = overdueDebtsResponse?.data ?? [];
    return new Set(debts.map((d) => d.subscriberId));
  }, [overdueDebtsResponse]);

  /** الوكيل والمدير الثانوي والموظف: جلب وكيل المستخدم (للموظف/المدير الثانوي يرجع الوكيل التابع له — نفس جلسة واتساب) */
  const isAgentOrSubAgentOrEmployee = user?.role === UserRole.Agent || user?.role === UserRole.SubAgent || user?.role === UserRole.Employee;
  /** مزامنة SAS/FTTH: وكيل، مدير ثانوي، أو موظف بصلاحية sync */
  const canSyncSas =
    user?.role === UserRole.Admin ||
    user?.role === UserRole.Agent ||
    user?.role === UserRole.SubAgent ||
    hasPageAction(user, 'Subscribers', 'sync');
  const canExportSubscribersExcel =
    user?.role === UserRole.Admin ||
    user?.role === UserRole.Agent ||
    user?.role === UserRole.SubAgent ||
    user?.role === UserRole.Employee;
  /** للموظف: كل إجراء يظهر فقط عند منح صلاحيته بشكل مستقل */
  const isEmployee = user?.role === UserRole.Employee;
  const showEditSubscriberAction = !isEmployee || hasPageAction(user, 'Subscribers', 'edit');
  const showDeleteSubscriberAction = !isEmployee || hasPageAction(user, 'Subscribers', 'delete');
  const showViewDetailsAction =
    !isEmployee ||
    hasPageAction(user, 'Subscribers', 'edit') ||
    hasPageAction(user, 'Subscribers', 'delete') ||
    hasPageAction(user, 'Subscribers', 'details');
  const showActivateViaTabAction =
    !isEmployee ||
    hasPageAction(user, 'Subscribers', 'activate') ||
    hasPageAction(user, 'Subscribers', 'edit') ||
    hasPageAction(user, 'Subscribers', 'delete');
  /** للموظف بدون صلاحية عرض الكل: إلزام إدخال الاسم الأول والثاني (كلمتين على الأقل) للبحث */
  const requireTwoWordsForSearch = isEmployee && !hasPageAction(user, 'Subscribers', 'details');
  const { data: myAgent, isLoading: myAgentLoading, error: myAgentError } = useQuery({
    queryKey: ['myAgent'],
    queryFn: () => apiService.getMyAgent(),
    enabled: !!isAgentOrSubAgentOrEmployee || !!canSyncSas,
    retry: false,
  });
  const pinCardsAgentId = user?.role === UserRole.Admin ? myAgent?.id : undefined;
  const { data: unusedPinCards = [] } = useQuery<PinCardUnused[]>({
    queryKey: ['unused-pin-cards', pinCardsAgentId ?? 'self'],
    queryFn: () => apiService.getUnusedPinCards(4, pinCardsAgentId),
    enabled: showRenewalModal && renewalSource === 'pin' && (user?.role !== UserRole.Admin || !!pinCardsAgentId),
  });
  const { data: pinPricing } = useQuery({
    queryKey: ['pin-card-pricing', 'renewal-wizard', pinCardsAgentId ?? 'self'],
    queryFn: () => apiService.getPinCardPricing(pinCardsAgentId),
    enabled: showRenewalModal && renewalSource === 'pin' && (user?.role !== UserRole.Admin || !!pinCardsAgentId),
  });
  const { data: myResellers = [] } = useQuery<AgentReseller[]>({
    queryKey: ['myResellers'],
    queryFn: () => apiService.getMyResellers(),
    enabled: !!isAgentOrSubAgentOrEmployee || !!canSyncSas,
  });
  const { data: myRegions = [] } = useQuery<AgentRegion[]>({
    queryKey: ['myRegions'],
    queryFn: () => apiService.getMyRegions(true),
    enabled: !!isAgentOrSubAgentOrEmployee || !!canSyncSas,
  });

  const filteredOperationalResellers = React.useMemo(
    () => filterResellersByRegion(myResellers, selectedOperationalRegionId),
    [myResellers, selectedOperationalRegionId]
  );

  const ftthResellersForCompare = React.useMemo(
    () => myResellers.filter((r) => r.serviceType === ServiceType.Ftth || r.serviceType === ServiceType.Earthlink),
    [myResellers]
  );

  const ftthCompareResellersFiltered = React.useMemo(
    () => filterResellersByRegion(ftthResellersForCompare, ftthCompareRegionId),
    [ftthResellersForCompare, ftthCompareRegionId]
  );

  const handleSubscribersRegionCardClick = (regionId: string) => {
    const next = selectedOperationalRegionId === regionId ? '' : regionId;
    setSelectedOperationalRegionId(next);
    saveStoredOperationalRegionId(next);
    setSelectedOperationalResellerId('');
    saveStoredOperationalResellerId('');
    setCurrentPage(1);
  };

  const handleSubscribersResellerCardClick = (resellerId: string) => {
    const next = selectedOperationalResellerId === resellerId ? '' : resellerId;
    setSelectedOperationalResellerId(next);
    saveStoredOperationalResellerId(next);
    if (next) {
      const match = myResellers.find((r) => r.id === next);
      if (match?.regionId && match.regionId !== selectedOperationalRegionId) {
        setSelectedOperationalRegionId(match.regionId);
        saveStoredOperationalRegionId(match.regionId);
      }
    }
    setCurrentPage(1);
  };

  const [showResellerPickerModal, setShowResellerPickerModal] = useState(false);
  const [showAutoSyncResellerPickerModal, setShowAutoSyncResellerPickerModal] = useState(false);
  const defaultFtthReseller = React.useMemo(
    () => myResellers.find((r) => r.serviceType === ServiceType.Ftth) ?? null,
    [myResellers]
  );
  const autoSyncReseller = React.useMemo(() => {
    if (selectedSyncResellerId) {
      const chosen = myResellers.find((r) => r.id === selectedSyncResellerId);
      if (chosen) return chosen;
    }
    if (myAgent?.serviceType != null) {
      const byAgentType = myResellers.find((r) => r.serviceType === myAgent.serviceType);
      if (byAgentType) return byAgentType;
    }
    return defaultFtthReseller ?? myResellers[0] ?? null;
  }, [selectedSyncResellerId, myResellers, myAgent?.serviceType, defaultFtthReseller]);
  const hasMixedResellerTypes = React.useMemo(() => {
    const types = new Set((myResellers ?? []).map((r) => r.serviceType));
    return types.size > 1;
  }, [myResellers]);
  const [pendingActivateSubscriberId, setPendingActivateSubscriberId] = useState<string | null>(null);
  const hasWhatsAppSession = hasOperationalWhatsAppSession(myRegions, selectedOperationalRegionId, myAgent?.whatsAppSessionId);

  useEffect(() => {
    if (!isAgentOrSubAgentOrEmployee) return;
    setSelectedOperationalRegionId(loadStoredOperationalRegionId());
    setSelectedOperationalResellerId(loadStoredOperationalResellerId());
  }, [isAgentOrSubAgentOrEmployee]);

  useEffect(() => {
    if (!isAgentOrSubAgentOrEmployee) return;
    const regionExists = !selectedOperationalRegionId || myRegions.some((r) => r.id === selectedOperationalRegionId);
    if (!regionExists) {
      setSelectedOperationalRegionId('');
      saveStoredOperationalRegionId('');
    }
    const resellerExists = !selectedOperationalResellerId || myResellers.some((r) => r.id === selectedOperationalResellerId);
    if (!resellerExists) {
      setSelectedOperationalResellerId('');
      saveStoredOperationalResellerId('');
    }
  }, [isAgentOrSubAgentOrEmployee, myRegions, myResellers, selectedOperationalRegionId, selectedOperationalResellerId]);

  useEffect(() => {
    if (!showAddModal) {
      setShowProfileDropdownAdd(false);
      setProfileSearchInAdd('');
    }
  }, [showAddModal]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (showProfileDropdownAdd && profileDropdownAddRef.current && !profileDropdownAddRef.current.contains(e.target as Node)) {
        setShowProfileDropdownAdd(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showProfileDropdownAdd]);

  /** تعبئة نموذج المزامنة من بيانات الوكيل المحفوظة عند فتح المودال */
  useEffect(() => {
    if (!showSasCredentialsModal || !myAgent) return;
    const isFtth = myAgent.serviceType === ServiceType.Ftth;
    setSasCredsBaseUrl(
      (isFtth ? myAgent.ftthBaseUrl : myAgent.sasBaseUrl)?.trim() || (isFtth ? 'https://admin.ftth.iq' : '')
    );
    setSasCredsUsername((isFtth ? myAgent.ftthUsername : myAgent.sasUsername)?.trim() || '');
    setSasCredsPassword('');
  }, [showSasCredentialsModal, myAgent]);

  // Initialize filter from URL parameters
  useEffect(() => {
    const statusParam = searchParams.get('status');
    if (statusParam) {
      switch (statusParam) {
        case 'active':
          setStatusFilter(SubscriptionStatus.Active);
          break;
        case 'expiring_soon':
          setStatusFilter(SubscriptionStatus.ExpiringSoon);
          break;
        case 'expired':
          setStatusFilter(SubscriptionStatus.Expired);
          break;
        case 'expired_today':
          setStatusFilter(SubscriptionStatus.ExpiredToday);
          break;
        default:
          setStatusFilter('all');
      }
    }
  }, [searchParams]);

  const profilesList = React.useMemo(() => {
    const raw = (renewalProfiles ?? []) as Profile[];
    const active = raw.filter((p) => p.isActive);
    const subReseller = (selectedSubscriber?.agentResellerId ?? '').trim();
    if (subReseller) return active.filter((p) => (p.agentResellerId ?? '').trim() === subReseller);
    return active.filter((p) => !(p.agentResellerId ?? '').trim());
  }, [renewalProfiles, selectedSubscriber?.agentResellerId]);
  const normalProfilesForRenewal = React.useMemo(
    () => profilesList.filter((p) => (p.typeAdd ?? ProfileTypeAdd.Normal) !== ProfileTypeAdd.ProfileCustom),
    [profilesList],
  );
  const customProfilesForRenewal = React.useMemo(
    () => profilesList.filter((p) => p.typeAdd === ProfileTypeAdd.ProfileCustom),
    [profilesList],
  );
  const selectedRenewalProfile = React.useMemo(
    () => profilesList.find((p) => p.id === renewalData.newProfileId) ?? null,
    [profilesList, renewalData.newProfileId],
  );
  const selectedPinCard = unusedPinCards.find((card) => card.id === renewalData.pinCardId) ?? null;
  const isRenewalProfileCustom = selectedRenewalProfile?.typeAdd === ProfileTypeAdd.ProfileCustom;
  const isRenewalExtensionProfile = selectedRenewalProfile?.packageType === ProfilePackageType.Extension;
  const renewalActivationChannel = renewalData.activationChannel ?? RenewalActivationChannel.Normal;
  const isRenewalCustomerWalletChannel = renewalActivationChannel === RenewalActivationChannel.CustomerWallet;
  const renewalSkipsActivationTypeStep = isRenewalExtensionProfile;
  const renewalSkipsPaymentStep = isRenewalExtensionProfile || isRenewalCustomerWalletChannel;
  const renewalInfo = React.useMemo(
    () =>
      selectedSubscriber
        ? {
    subscriberId: selectedSubscriber.id,
    subscriberName: selectedSubscriber.fullName || 'غير محدد',
    subscriberPhone: selectedSubscriber.phoneNumber || 'غير محدد',
    currentProfile: {
              id: selectedSubscriber.profileName || 'غير محدد',
      name: selectedSubscriber.profileName || 'غير محدد',
      price: selectedSubscriber.profilePrice || 0
    },
    expirationDate: selectedSubscriber.expirationDate,
    daysUntilExpiry: selectedSubscriber.daysUntilExpiry || 0,
            availableProfiles: profilesList
          }
        : null,
    [selectedSubscriber, profilesList]
  );

  const renewalSubscriptionPrice = React.useMemo(() => {
    if (renewalData.pinCardId) {
      return renewalData.overrideSalePrice || pinPricing?.subscriberCost || 0;
    }
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    if (!selectedProfile || selectedProfile.packageType === ProfilePackageType.Extension) return 0;
    return renewalData.overrideSalePrice || selectedProfile.salePrice || 0;
  }, [renewalInfo, renewalData.newProfileId, renewalData.overrideSalePrice, renewalData.pinCardId, pinPricing?.subscriberCost]);

  const ftthMultiPeriodBilling = !!(ftthCompareSyncContext && ftthSyncPeriods.length > 1);

  const ftthPeriodServiceFeesTotal = React.useCallback(
    (period: FtthSyncPeriodDraft) =>
      activationServiceFeesList
        .filter((f) => period.serviceFeesEnabled?.[f.id] !== false)
        .reduce((sum, f) => sum + (f.price ?? 0), 0),
    [activationServiceFeesList],
  );

  const renewalInvoiceTotalWithServiceFees = ftthMultiPeriodBilling
    ? ftthSyncPeriods.reduce(
        (sum, period) => sum + renewalSubscriptionPrice + ftthPeriodServiceFeesTotal(period),
        0,
      )
    : renewalSubscriptionPrice + activationServiceFeesTotal;

  useEffect(() => {
    if (!showRenewalModal || activationServiceFeesList.length === 0) return;
    setActivationServiceFeesEnabled((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const fee of activationServiceFeesList) {
        if (next[fee.id] === undefined) {
          next[fee.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    setActivationServiceFeesFullyPaid((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const fee of activationServiceFeesList) {
        if (next[fee.id] === undefined) {
          next[fee.id] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [showRenewalModal, activationServiceFeesList]);

  useEffect(() => {
    if (renewalSource === 'pin' || renewalData.pinCardId) return;
    if (renewalInfo && !renewalData.newProfileId) {
      const currentProfile = renewalInfo.availableProfiles?.find(p => p.name === renewalInfo.currentProfile.name);
      if (currentProfile) {
        const salePrice = currentProfile.salePrice || 0;
        const isExtension = currentProfile.packageType === ProfilePackageType.Extension;
        setRenewalData(prev => ({
          ...prev,
          newProfileId: currentProfile.id,
          overrideSalePrice: isExtension ? 0 : salePrice,
          amountPaid: isExtension ? 0 : salePrice,
          remainingAmount: 0,
          debtDescription: '',
          debtDueDate: ''
        }));
      }
    }
  }, [renewalInfo, renewalData.newProfileId, renewalData.pinCardId, renewalSource]);

  useEffect(() => {
    if (!showRenewalModal) {
      renewalProfileIdForAmountSyncRef.current = '';
      renewalFullyReceivedForAmountSyncRef.current = true;
      setRenewalAmountFullyReceived(true);
      setRenewalData(emptyRenewalData());
      setActivationServiceFeesEnabled({});
      setActivationServiceFeesFullyPaid({});
      setFtthCompareSyncContext(null);
      setFtthSyncPeriods([]);
      setRenewalModalStep(1);
      setRenewalSource('package');
      setRenewalActivationTypeChosen(false);
      setRenewalPaymentTypeChosen(false);
      setShowRenewalConfirmModal(false);
      setPendingRenewalSubmit(null);
    } else {
      setRenewalAmountFullyReceived(true);
      setRenewalModalStep(1);
      setRenewalSource('package');
      setRenewalActivationTypeChosen(false);
      setRenewalPaymentTypeChosen(false);
      setShowRenewalConfirmModal(false);
      setPendingRenewalSubmit(null);
    }
  }, [showRenewalModal]);

  useEffect(() => {
    if (renewalSource === 'pin' || renewalData.pinCardId) return;
    if (!ftthCompareSyncContext || !renewalInfo?.availableProfiles?.length || renewalData.newProfileId) return;
    const pkg = (ftthCompareSyncContext.row.packageName ?? '').trim().toLowerCase();
    if (!pkg) return;
    const match = renewalInfo.availableProfiles.find(
      (p) => (p.name ?? '').trim().toLowerCase() === pkg,
    );
    if (!match) return;
    const salePrice = match.salePrice || 0;
    const isExtension = match.packageType === ProfilePackageType.Extension;
    setRenewalData((prev) => ({
      ...prev,
      newProfileId: match.id,
      overrideSalePrice: isExtension ? 0 : salePrice,
      amountPaid: isExtension ? 0 : salePrice,
      remainingAmount: 0,
      debtDescription: '',
      debtDueDate: '',
      paymentStatus: PaymentStatus.Paid,
    }));
  }, [ftthCompareSyncContext, renewalInfo?.availableProfiles, renewalData.newProfileId, renewalData.pinCardId, renewalSource]);

  useEffect(() => {
    if (!showRenewalModal || !ftthMultiPeriodBilling || activationServiceFeesList.length === 0) return;
    setFtthSyncPeriods((prev) =>
      prev.map((period) => {
        const enabled = { ...(period.serviceFeesEnabled ?? {}) };
        const fullyPaid = { ...(period.serviceFeesFullyPaid ?? {}) };
        let changed = false;
        for (const fee of activationServiceFeesList) {
          if (enabled[fee.id] === undefined) {
            enabled[fee.id] = true;
            changed = true;
          }
          if (fullyPaid[fee.id] === undefined) {
            fullyPaid[fee.id] = true;
            changed = true;
          }
        }
        return changed ? { ...period, serviceFeesEnabled: enabled, serviceFeesFullyPaid: fullyPaid } : period;
      }),
    );
  }, [showRenewalModal, ftthMultiPeriodBilling, activationServiceFeesList]);

  useEffect(() => {
    if (!ftthMultiPeriodBilling || !renewalData.newProfileId) return;
    const profile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    if (!profile || profile.packageType === ProfilePackageType.Extension) return;
    const salePrice = profile.salePrice || 0;
    setFtthSyncPeriods((prev) =>
      prev.map((period) => {
        const fullyPaid = period.subscriptionFullyPaid !== false;
        const amountPaid = fullyPaid ? salePrice : Math.min(period.amountPaid ?? 0, salePrice);
        const remaining = fullyPaid ? 0 : Math.max(0, salePrice - amountPaid);
        return {
          ...period,
          amountPaid,
          remainingAmount: remaining,
          debtDescription: remaining > 0
            ? period.debtDescription || `الباقي من المبلغ: ${formatNumber(remaining, { suffix: ' د.ع' })}`
            : '',
        };
      }),
    );
  }, [ftthMultiPeriodBilling, renewalData.newProfileId, renewalInfo?.availableProfiles, formatNumber]);

  useEffect(() => {
    if (!renewalData.newProfileId || !renewalInfo?.availableProfiles) return;
    const selectedProfile = renewalInfo.availableProfiles.find((p) => p.id === renewalData.newProfileId);
    if (!selectedProfile) return;

    const pid = renewalData.newProfileId;
    const profileSelectionChanged = renewalProfileIdForAmountSyncRef.current !== pid;
    const fullyReceivedChanged = renewalFullyReceivedForAmountSyncRef.current !== renewalAmountFullyReceived;
    if (!profileSelectionChanged && !fullyReceivedChanged) return;
    renewalProfileIdForAmountSyncRef.current = pid;
    renewalFullyReceivedForAmountSyncRef.current = renewalAmountFullyReceived;

    const salePrice = selectedProfile.salePrice || 0;
    const isExtension = selectedProfile.packageType === ProfilePackageType.Extension;
    const amountPaid = isExtension ? 0 : renewalAmountFullyReceived ? salePrice : 0;
    const finalPrice = isExtension ? 0 : salePrice;
    const calculatedRemaining = Math.max(0, finalPrice - amountPaid);

    setRenewalData((prev) => ({
      ...prev,
      overrideSalePrice: isExtension ? 0 : salePrice,
      amountPaid,
      remainingAmount: isExtension ? 0 : calculatedRemaining,
      debtDescription:
        isExtension || calculatedRemaining === 0
          ? ''
          : !(prev.debtDescription || '').trim()
            ? `الباقي من المبلغ: ${formatNumber(calculatedRemaining, { suffix: ' د.ع' })}`
            : (prev.debtDescription ?? ''),
      debtDueDate: isExtension || calculatedRemaining === 0 ? '' : prev.debtDueDate || '',
    }));
  }, [renewalData.newProfileId, renewalInfo?.availableProfiles, renewalAmountFullyReceived, formatNumber]);

  const deleteSubscriberMutation = useMutation({
    mutationFn: (id: string) => apiService.deleteSubscriber(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      showSuccess('تم الحذف', 'تم حذف المشترك بنجاح');
    },
    onError: (error: any) => {
      console.error('Error deleting subscriber:', error);
      const errorMessage = ApiService.showError(error);
      showError('خطأ في الحذف', errorMessage);
    }
  });

  const syncSubscribersMutation = useMutation({
    mutationFn: (payload: SyncSubscribersRequest) =>
      apiService.syncSubscribers(payload),
    onMutate: () => {
      setSasSyncStep('sync_subscribers_loading');
      setSasPreviewError('');
    },
    onSuccess: (data) => {
      setSyncSubscribersList(data.data ?? []);
      setSyncServiceFeesList(data.serviceFees ?? []);
      setSyncSaveServiceFeesId('');
      setSyncSaveServiceFeesPrice(undefined);
      setSyncSaveServiceFeesFullyPaid(true);
      setActivatedSubscriptionIds(new Set());
      setSasSyncStep('sync_subscribers_list');
      setSasPreviewError('');
    },
    onError: (err: any) => {
      setSasSyncStep('form');
      setSasPreviewError(ApiService.showError(err));
      setSasSyncStep('failed');
    },
  });

  const synchronizationFtthMutation = useMutation({
    mutationFn: (selectedReseller?: AgentReseller | null) => {
      const targetReseller = selectedReseller ?? autoSyncReseller;
      return apiService.synchronizationSASDiff({
        resellerId: targetReseller?.id || undefined,
        agentId: user?.role === UserRole.Admin ? myAgent?.id : undefined,
      });
    },
    onSuccess: (res, selectedReseller) => {
      const filtered = filterAutoSyncFtthRowsWithDeviceUsername(res);
      const targetReseller = selectedReseller ?? autoSyncReseller;
      setAutoSyncFtthResult({
        ...filtered,
        provider: targetReseller?.serviceType === ServiceType.Sas ? 'SAS' : 'FTTH',
      });
      resetAutoSyncServiceFeesState();
      setSavedFtthRowIndices(new Set());
      setActivatedFtthRowIndices(new Set());
      setPendingFtthRenewalRowIndex(null);
      setShowAutoSyncModal(true);
      showSuccess('مزامنة SAS', `تم جلب ${filtered.count ?? filtered.data?.length ?? 0} اختلافاً بنجاح.`);
    },
    onError: (err: unknown) => {
      showError('مزامنة SAS', ApiService.showError(err));
    },
  });

  const ftthCompareMutation = useMutation({
    mutationFn: () => {
      if (!ftthCompareResellerId) {
        throw new Error('اختر الرسيلر.');
      }
      return apiService.compareFtthSubscriptions({
        resellerId: ftthCompareResellerId,
        regionId: ftthCompareRegionId || undefined,
        days: ftthCompareDays,
        partnerId: ftthComparePartnerId.trim(),
        agentId: user?.role === UserRole.Admin ? myAgent?.id : undefined,
      });
    },
    onSuccess: (res) => {
      if (!res.success) {
        showError('مزامنة FTTH', res.error || 'فشلت المقارنة.');
        return;
      }
      setFtthCompareResult(res);
      setShowFtthCompareFormModal(false);
      setShowFtthCompareModal(true);
      showSuccess('مزامنة FTTH', `تم جلب ${res.count ?? res.items?.length ?? 0} مشتركاً للمراجعة.`);
    },
    onError: (err: unknown) => {
      showError('مزامنة FTTH', ApiService.showError(err));
    },
  });

  const ftthAppTransactionsMutation = useMutation({
    mutationFn: () => {
      if (!ftthCompareResellerId) {
        throw new Error('اختر الرسيلر.');
      }
      return apiService.fetchFtthAppTransactions({
        resellerId: ftthCompareResellerId,
        regionId: ftthCompareRegionId || undefined,
        days: ftthCompareDays,
        pageSize: 100,
        fetchAllPages: true,
        agentId: user?.role === UserRole.Admin ? myAgent?.id : undefined,
      });
    },
    onSuccess: (res) => {
      if (!res.success) {
        showError('محفظة الزبون', res.error || 'فشل جلب التفعيلات.');
        return;
      }
      setFtthAppTransactionsResult(res);
      setShowFtthWalletFormModal(false);
      setShowFtthAppTransactionsModal(true);
      showSuccess('محفظة الزبون', `تم جلب ${res.count ?? res.totalCount ?? res.items?.length ?? 0} تفعيلاً للمراجعة.`);
    },
    onError: (err: unknown) => {
      showError('محفظة الزبون', ApiService.showError(err));
    },
  });

  const openFtthCompareForm = (prefill?: { regionId?: string; resellerId?: string }) => {
    const regionId = prefill?.regionId ?? selectedOperationalRegionId ?? ftthResellersForCompare[0]?.regionId ?? '';
    const regionFiltered = filterResellersByRegion(ftthResellersForCompare, regionId);
    const resellerId =
      prefill?.resellerId ??
      ((selectedOperationalResellerId && regionFiltered.some((r) => r.id === selectedOperationalResellerId)
        ? selectedOperationalResellerId
        : '') ||
        regionFiltered[0]?.id ||
        ftthResellersForCompare[0]?.id ||
        '');
    setFtthCompareRegionId(regionId);
    setFtthCompareResellerId(resellerId);
    setFtthComparePartnerId(resolveFtthComparePartnerId(ftthResellersForCompare, resellerId));
    setFtthCompareDays(7);
    setShowFtthCompareFormModal(true);
  };

  const openFtthWalletForm = (prefill?: { regionId?: string; resellerId?: string }) => {
    const regionId = prefill?.regionId ?? selectedOperationalRegionId ?? ftthResellersForCompare[0]?.regionId ?? '';
    const regionFiltered = filterResellersByRegion(ftthResellersForCompare, regionId);
    const resellerId =
      prefill?.resellerId ??
      ((selectedOperationalResellerId && regionFiltered.some((r) => r.id === selectedOperationalResellerId)
        ? selectedOperationalResellerId
        : '') ||
        regionFiltered[0]?.id ||
        ftthResellersForCompare[0]?.id ||
        '');
    setFtthCompareRegionId(regionId);
    setFtthCompareResellerId(resellerId);
    setFtthCompareDays(7);
    setShowFtthWalletFormModal(true);
  };

  const handleAutoSyncClick = () => {
    if (ftthCompareMutation.isPending || ftthAppTransactionsMutation.isPending || synchronizationFtthMutation.isPending) return;

    const hasFtth = ftthResellersForCompare.length > 0;
    const hasSas = myResellers.some((r) => r.serviceType === ServiceType.Sas);

    if (hasFtth && hasSas && hasMixedResellerTypes) {
      setShowAutoSyncResellerPickerModal(true);
      return;
    }

    if (hasFtth) {
      setShowFtthSyncTypeModal(true);
      return;
    }

    if (hasSas) {
      synchronizationFtthMutation.mutate(autoSyncReseller ?? undefined);
      return;
    }

    showError('مزامنة تلقائيا', 'لا يوجد رسيلر متاح للمزامنة.');
  };

  const saveFtthSyncItemMutation = useMutation({
    mutationFn: ({ row, rowIndex }: { row: CashbackSynchronizationFtthRow; rowIndex: number }) => {
      const saveParams = {
        resellerId: autoSyncReseller?.id || undefined,
        agentId: user?.role === UserRole.Admin ? myAgent?.id : undefined,
        ...buildAutoSyncSaveServiceFeesParams(),
      };
      return autoSyncReseller?.serviceType === ServiceType.Sas
        ? apiService.synchronizationSASDiffSave(row, saveParams)
        : apiService.synchronizationFTTHSave(row, saveParams);
    },
    onMutate: (variables) => {
      setSavingFtthRowIndex(variables.rowIndex);
    },
    onSuccess: (res, variables) => {
      setSavedFtthRowIndices((prev) => new Set(prev).add(variables.rowIndex));
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      showSuccess('حفظ بدون خصم', res?.message ?? 'تم حفظ المشترك بدون خصم بنجاح.');
    },
    onError: (err: unknown) => {
      showError('حفظ بدون خصم', ApiService.showError(err));
    },
    onSettled: () => {
      setSavingFtthRowIndex(null);
    },
  });

  const openRenewalModalForFtthSyncRow = async (row: CashbackSynchronizationFtthRow, rowIndex: number) => {
    const username = resolveAutoSyncRowUsername(row);
    if (!username) {
      showError('مزامنة المشترك', 'لا يمكن المزامنة لأن اسم المستخدم فارغ.');
      return;
    }
    setOpeningRenewalFtthRowIndex(rowIndex);
    try {
      let subscriberToRenew =
        (subscribers ?? []).find((s) => (s.username ?? '').toString().trim().toLowerCase() === username.toLowerCase()) ?? null;

      if (!subscriberToRenew) {
        const searchRes = await apiService.getSubscribers({ page: 1, pageSize: 20, search: username });
        subscriberToRenew =
          (searchRes.data ?? []).find((s) => (s.username ?? '').toString().trim().toLowerCase() === username.toLowerCase()) ??
          searchRes.data?.[0] ??
          null;
      }

      if (!subscriberToRenew?.id) {
        showError('مزامنة المشترك', 'تعذر العثور على المشترك داخل النظام بهذا اسم المستخدم.');
        return;
      }

      setSelectedSubscriberForRenewal(subscriberToRenew);
      setRenewalAmountFullyReceived(true);
      setRenewalData({
        subscriberId: subscriberToRenew.id,
        newProfileId: '',
        paymentStatus: PaymentStatus.Paid,
        overrideSalePrice: 0,
        amountPaid: 0,
        notes: '',
        remainingAmount: 0,
        debtDescription: '',
        debtDueDate: '',
        serviceFeesId: '',
        serviceFeesPrice: undefined,
        serviceFeesAmountPaid: undefined,
        activationPaymentMethod: ActivationPaymentMethod.Cash,
        activationChannel: RenewalActivationChannel.Normal,
        renewalDate: ftthCompareDateToInput(row.localActivationDate ?? undefined),
        newExpirationDate: ftthCompareDateToInput(
          row.externalEndDate ?? row.expirationDate ?? row.subscriptionEndsAt ?? row.new_expiration ?? undefined
        ),
      });
      setActivationServiceFeesEnabled({});
      setRenewalViaSasTab(false);
      setPendingFtthRenewalRowIndex(rowIndex);
      setShowAutoSyncModal(false);
      setShowRenewalModal(true);
    } catch (err: unknown) {
      showError('مزامنة المشترك', ApiService.showError(err));
    } finally {
      setOpeningRenewalFtthRowIndex(null);
    }
  };

  const openRenewalModalForFtthCompareRow = async (
    row: FtthSubscriptionsCompareItem,
    rowIndex: number,
    options?: { walletSync?: boolean },
  ) => {
    const walletSync = options?.walletSync === true;
    const username = (row.username ?? '').toString().trim();
    if (!username) {
      showError('مزامنة التفعيل', 'لا يمكن المزامنة لأن اسم المستخدم فارغ.');
      return;
    }
    if (!ftthCompareResellerId) {
      showError('مزامنة التفعيل', 'يرجى اختيار الرسيلر في نموذج المقارنة أولاً.');
      return;
    }
    setOpeningFtthCompareRowIndex(rowIndex);
    try {
      const isNewSubscriber = resolveFtthCompareIsNewSubscriber(row);
      let subscriberToRenew =
        (subscribers ?? []).find((s) => (s.username ?? '').toString().trim().toLowerCase() === username.toLowerCase()) ?? null;

      if (!subscriberToRenew && !isNewSubscriber) {
        const searchRes = await apiService.getSubscribers({ page: 1, pageSize: 20, search: username });
        subscriberToRenew =
          (searchRes.data ?? []).find((s) => (s.username ?? '').toString().trim().toLowerCase() === username.toLowerCase()) ??
          null;
      }

      if (!subscriberToRenew && !isNewSubscriber) {
        showError('مزامنة التفعيل', 'تعذر العثور على المشترك داخل النظام بهذا اسم المستخدم.');
        return;
      }

      const periodCount = resolveFtthRenewalPeriodCount(row);
      const periods = buildFtthSyncPeriods(row, periodCount);
      const syncContext: FtthCompareSyncContext = {
        row,
        rowIndex,
        isNewSubscriber,
        resellerId: ftthCompareResellerId,
        zone: ftthCompareResult?.zone,
        periodCount,
        walletSync,
      };

      setFtthCompareSyncContext(syncContext);
      setFtthSyncPeriods(periods);
      setSelectedSubscriberForRenewal(subscriberToRenew);
      setRenewalAmountFullyReceived(true);
      setRenewalData({
        subscriberId: subscriberToRenew?.id ?? '',
        newProfileId: '',
        paymentStatus: PaymentStatus.Paid,
        overrideSalePrice: 0,
        amountPaid: 0,
        notes: '',
        remainingAmount: 0,
        debtDescription: '',
        debtDueDate: '',
        serviceFeesId: '',
        serviceFeesPrice: undefined,
        serviceFeesAmountPaid: undefined,
        activationPaymentMethod: walletSync
          ? ActivationPaymentMethod.CustomerWallet
          : ActivationPaymentMethod.Cash,
        activationChannel: walletSync
          ? RenewalActivationChannel.CustomerWallet
          : RenewalActivationChannel.Normal,
        renewalDate: periods[0]?.renewalDate,
        newExpirationDate: periods[periods.length - 1]?.newExpirationDate ?? periods[0]?.newExpirationDate,
      });
      setActivationServiceFeesEnabled({});
      setRenewalViaSasTab(false);
      setPendingFtthCompareRowIndex(rowIndex);
      setShowFtthCompareModal(false);
      setShowFtthAppTransactionsModal(false);
      setShowRenewalModal(true);
    } catch (err: unknown) {
      showError('مزامنة التفعيل', ApiService.showError(err));
    } finally {
      setOpeningFtthCompareRowIndex(null);
    }
  };

  const saveSubscriberFromSyncMutation = useMutation({
    mutationFn: ({
      body,
      agentId,
      isFtth,
    }: {
      rowId?: number;
      body: SaveSubscriberFromSyncRequest;
      agentId?: string;
      isFtth?: boolean;
    }) => apiService.saveSubscriberFromSync(body, { agentId, isFtth }),
    onMutate: (variables) => {
      setSavingSubscriberRowId(variables.rowId ?? null);
    },
    onSuccess: (data, variables) => {
      if (variables.rowId != null) setSavedSubscriberRowIds((prev) => new Set(prev).add(variables.rowId!));
      showSuccess('حفظ المشترك', data?.message ?? 'تم حفظ المشترك بنجاح.');
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
    },
    onError: (err: any) => {
      showError('حفظ المشترك', ApiService.showError(err));
    },
    onSettled: () => {
      setSavingSubscriberRowId(null);
    },
  });

  const updateSubscriptionMutation = useMutation({
    mutationFn: (payload: UpdateSubscriptionRequest) =>
      apiService.updateSubscription(payload),
    onMutate: (variables) => {
      setUpdatingSubscriptionId(variables.id);
    },
    onSuccess: (data, variables) => {
      setActivatedSubscriptionIds((prev) => new Set(prev).add(variables.id));
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      queryClient.invalidateQueries({ queryKey: ['subscribers-dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['balance-detail'] });
      showSuccess('تم التفعيل', data.message ?? 'تم تفعيل المشترك بنجاح.');
    },
    onError: (err: any) => {
      showError('خطأ التفعيل', ApiService.showError(err));
    },
    onSettled: () => {
      setUpdatingSubscriptionId(null);
    },
  });

  const createSubscriberMutation = useMutation({
    mutationFn: (subscriberData: SubscriberCreateRequest) => apiService.createSubscriber(subscriberData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      setShowAddModal(false);
      setFormData({
        secruptionId: '',
        username: '',
        password: '',
        firstName: '',
        lastName: '',
        phoneNumber: '',
        noteType: SubscriberNoteType.NoResponse,
        note: '',
        profileId: '',
        activationDate: new Date().toISOString().split('T')[0],
        expirationDate: new Date().toISOString().split('T')[0],
        subscriptionType: SubscriptionType.Paid,
        fat: '',
        apartmentNumber: '',
        zone: '',
        agentResellerId: selectedOperationalResellerId || ''
      });
      showSuccess('تم الإنشاء', 'تم إنشاء المشترك بنجاح');
    },
    onError: (error: any) => {
      console.error('Error creating subscriber:', error);
      const errorMessage = ApiService.showError(error);
      showError('خطأ في الإنشاء', errorMessage);
    }
  });

  const completeRenewalSuccessFlow = async (receiptData: any, renewalData: RenewalData) => {
    const isOfflineQueued = receiptData?.receiptNumber === '(معلق للمزامنة)';
    if (isOfflineQueued) {
      showSuccess('تم الحفظ محلياً', 'سيتم رفع التجديد عند عودة الاتصال');
      await refreshPendingCount();
    }

    queryClient.invalidateQueries({ queryKey: ['subscribers'] });
    queryClient.invalidateQueries({ queryKey: ['renewal-receipts'] });
    queryClient.invalidateQueries({ queryKey: ['debts'] });
    queryClient.invalidateQueries({ queryKey: ['subscribers-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['balance-detail'] });
    queryClient.invalidateQueries({ queryKey: ['unused-pin-cards'] });
    queryClient.invalidateQueries({ queryKey: ['pin-card-activations'] });
    setShowRenewalModal(false);
    setRenewalViaSasTab(false);
    ftthDirectPanelActivateRef.current = false;
    setFtthDirectPanelActivate(false);
    setPendingConfirmUsesFtthPanel(false);
    setRenewalSource('package');
    setSelectedIds([]);

    const normalizedReceipt = {
      ...receiptData,
      subscriberId: receiptData.subscriberId ?? renewalData.subscriberId,
    };

    setLastReceipt(normalizedReceipt);
    setShowReceiptModal(true);
    setSelectedSubscriberForRenewal(null);
    setShowRenewalModal(false);

    if (pendingFtthRenewalRowIndex != null) {
      setActivatedFtthRowIndices((prev) => new Set(prev).add(pendingFtthRenewalRowIndex));
      setShowAutoSyncModal(true);
      setPendingFtthRenewalRowIndex(null);
    }
    if (pendingFtthCompareRowIndex != null) {
      setActivatedFtthCompareRowIndices((prev) => new Set(prev).add(pendingFtthCompareRowIndex));
      setShowFtthCompareModal(true);
      setPendingFtthCompareRowIndex(null);
    }

    setRenewalAmountFullyReceived(true);
    setRenewalData(emptyRenewalData());
    setMasterInvoiceFileName('');
    setMasterInvoiceUploading(false);
    setFtthPanelActivating(false);
    setActivationServiceFeesEnabled({});
    setFtthCompareSyncContext(null);
    setFtthSyncPeriods([]);
  };

  const submitFtthCompareSyncFlow = async (baseRenewal: RenewalData) => {
    if (!ftthCompareSyncContext) return;
    setFtthSyncSubmitting(true);
    try {
      const row = ftthCompareSyncContext.row;
      const username = (row.username ?? '').trim();
      if (!username) throw new Error('اسم المستخدم فارغ.');
      if (!baseRenewal.newProfileId && !baseRenewal.pinCardId) throw new Error('يرجى اختيار باقة أو كرت شحن.');

      const periods =
        ftthSyncPeriods.length > 0
          ? ftthSyncPeriods
          : [{
              label: 'الفترة 1',
              renewalDate: baseRenewal.renewalDate,
              newExpirationDate: baseRenewal.newExpirationDate,
            }];

      for (const period of periods) {
        if (!period.renewalDate || !period.newExpirationDate) {
          throw new Error(`يرجى إدخال تاريخ التفعيل وتاريخ الانتهاء لـ ${period.label}.`);
        }
      }

      let subscriberId = baseRenewal.subscriberId?.trim() ?? '';
      if (ftthCompareSyncContext.isNewSubscriber || !subscriberId) {
        const customerId = resolveFtthCompareCustomerId(row);
        const displayName = resolveFtthCompareCustomerName(row) || username;
        const { firstName, lastName } = splitFtthCustomerName(displayName);
        const created = await apiService.createSubscriber({
          username,
          password: username,
          firstName,
          lastName,
          phoneNumber: '',
          secruptionId: customerId,
          profileId: baseRenewal.newProfileId || pinPricing?.profileId || '',
          activationDate: periods[0]!.renewalDate!,
          expirationDate: periods[periods.length - 1]!.newExpirationDate!,
          subscriptionType: SubscriptionType.Paid,
          zone: ftthCompareSyncContext.zone ?? undefined,
          agentResellerId: ftthCompareSyncContext.resellerId,
        });
        subscriberId = created.id;
      }

      let lastReceipt: any = null;
      const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === baseRenewal.newProfileId);
      const salePrice = baseRenewal.pinCardId
        ? (pinPricing?.subscriberCost ?? baseRenewal.overrideSalePrice ?? 0)
        : selectedProfile?.packageType === ProfilePackageType.Extension
          ? 0
          : baseRenewal.overrideSalePrice || selectedProfile?.salePrice || 0;
      const isExtension = !baseRenewal.pinCardId && selectedProfile?.packageType === ProfilePackageType.Extension;

      for (let i = 0; i < periods.length; i += 1) {
        const period = periods[i]!;
        const periodPayload =
          periods.length > 1
            ? buildFtthPeriodRenewalPayload(
                baseRenewal,
                period,
                subscriberId,
                salePrice,
                !!isExtension,
              )
            : {
                ...baseRenewal,
                subscriberId,
                renewalDate: period.renewalDate,
                newExpirationDate: period.newExpirationDate,
              };
        if (!online) {
          await queueOperation('CreateRenewal', buildCreateRenewalPayload(periodPayload));
          lastReceipt = { receiptNumber: '(معلق للمزامنة)', subscriberId };
        } else {
          lastReceipt = await apiService.createRenewal(periodPayload);
        }
      }

      if (periods.length > 1) {
        showSuccess(
          'تمت المزامنة',
          `تم حفظ ${periods.length} فواتير تفعيل بتواريخ FTTH في سجل الحسابات والتفعيل.`,
        );
      }

      await completeRenewalSuccessFlow(lastReceipt, { ...baseRenewal, subscriberId });
    } finally {
      setFtthSyncSubmitting(false);
    }
  };

  const createRenewalMutation = useMutation({
    mutationFn: async (renewalData: RenewalData) => {
      if (!online) {
        await queueOperation('CreateRenewal', buildCreateRenewalPayload(renewalData));
        return { receiptNumber: '(معلق للمزامنة)', subscriberId: renewalData.subscriberId } as any;
      }
      return await apiService.createRenewal(renewalData);
    },
    onSuccess: async (receiptData, renewalData) => {
      await completeRenewalSuccessFlow(receiptData, renewalData);
    },
    onError: (error: any) => {
      console.error('Error creating renewal:', error);
      const errorMessage = ApiService.showError(error);
      const rawMessage = error?.response?.data?.message ?? error?.originalError?.response?.data?.message ?? '';
      const isInsufficientBalance =
        /رصيد غير كاف|insufficient balance|رصيد الوكيل غير كاف/i.test(errorMessage) ||
        (rawMessage && /insufficient|رصيد غير كاف/i.test(String(rawMessage)));
      if (isInsufficientBalance) {
        showError(
          'لا يمكن تفعيل المشترك',
          'الرصيد غير كافي. يرجى تعبئة الرصيد من صفحة الرصيد (للمنطقة المعنية) ثم المحاولة مرة أخرى.'
        );
      } else {
      showError('خطأ في التجديد', errorMessage);
      }
      if (pendingFtthRenewalRowIndex != null) {
        setShowAutoSyncModal(true);
      }
      if (pendingFtthCompareRowIndex != null) {
        setShowFtthCompareModal(true);
      }
    }
  });

  const handlePostUpdateSubscriptionSuccess = (
    data: UpdateSubscriptionResponse,
    variables: UpdateSubscriptionRequest,
    mode: 'activation' | 'details'
  ) => {
    setActivatedSubscriptionIds((prev) => new Set(prev).add(variables.id));
    queryClient.invalidateQueries({ queryKey: ['subscribers'] });
    queryClient.invalidateQueries({ queryKey: ['subscribers-dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['balance-detail'] });
    showSuccess('تم التفعيل', data.message ?? 'تم تفعيل المشترك بنجاح.');
    if (data.subscriberId) {
      setPostActivationWhatsApp({ subscriberId: data.subscriberId, mode });
    }
  };

  const renewMutation = useMutation({
    mutationFn: (ids: string[]) => apiService.renewSubscribers(ids),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      setSelectedIds([]);
    },
  });

  const updateSubscriberMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => apiService.updateSubscriber(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['subscribers'] });
      setShowEditModal(false);
      setSelectedSubscriberForEdit(null);
    },
  });
  
  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setMaxDaysUntilExpiry('');
    setAppliedMaxDaysUntilExpiry('');
    setFatFilter('');
    setApartmentNumberFilter('');
    setZoneFilter('');
    setProfileIdsFilter([]);
    setAppliedFatFilter('');
    setAppliedApartmentNumberFilter('');
    setAppliedZoneFilter('');
    setAppliedProfileIdsFilter([]);
    setNoteTypeFilter('all');
    setAppliedNoteTypeFilter('all');
    setExtensionActivationFilter(false);
    setAppliedExtensionActivationFilter(false);
    setExpirationFromDate('');
    setExpirationToDate('');
    setAppliedExpirationFromDate('');
    setAppliedExpirationToDate('');
    setCurrentPage(1);
  };

  const handleApplyAdvancedFilter = () => {
    setAppliedMaxDaysUntilExpiry(maxDaysUntilExpiry.trim());
    setAppliedFatFilter(fatFilter.trim());
    setAppliedApartmentNumberFilter(apartmentNumberFilter.trim());
    setAppliedZoneFilter(zoneFilter.trim());
    setAppliedProfileIdsFilter([...profileIdsFilter]);
    setAppliedNoteTypeFilter(noteTypeFilter);
    setAppliedExtensionActivationFilter(extensionActivationFilter);
    setCurrentPage(1);
  };

  const handleApplyMainSubscriberFilters = () => {
    applySearch();
    setAppliedExpirationFromDate(expirationFromDate.trim());
    setAppliedExpirationToDate(expirationToDate.trim());
    setCurrentPage(1);
  };

  const handleClearMainSubscriberFilters = () => {
    setSearchTerm('');
    setDebouncedSearchTerm('');
    setExpirationFromDate('');
    setExpirationToDate('');
    setAppliedExpirationFromDate('');
    setAppliedExpirationToDate('');
    setCurrentPage(1);
  };

  /** تطبيق البحث؛ للموظف بدون صلاحية عرض الكل يلزم إدخال الاسم الأول والثاني (كلمتين على الأقل) */
  const applySearch = () => {
    const term = searchTerm.trim();
    if (requireTwoWordsForSearch && term) {
      const words = term.split(/\s+/).filter(Boolean);
      if (words.length < 2) {
        showError('بحث المشتركين', 'يرجى إدخال الاسم الأول والثاني للبحث (كلمتين على الأقل).');
        return;
      }
    }
    setDebouncedSearchTerm(term);
    setCurrentPage(1);
  };

  const hasActiveAdvancedFilter =
    appliedMaxDaysUntilExpiry !== '' || appliedFatFilter !== '' || appliedApartmentNumberFilter !== '' ||
    appliedZoneFilter !== '' || appliedProfileIdsFilter.length > 0 ||
    appliedNoteTypeFilter !== 'all' || appliedExtensionActivationFilter || statusFilter !== 'all';

  const toggleProfileIdFilter = (profileId: string) => {
    setProfileIdsFilter((prev) =>
      prev.includes(profileId) ? prev.filter((id) => id !== profileId) : [...prev, profileId]
    );
  };

  useEffect(() => {
    if (showAdvancedFilter) {
      setSearchTerm(debouncedSearchTerm ?? '');
      setFatFilter(appliedFatFilter);
      setApartmentNumberFilter(appliedApartmentNumberFilter);
      setZoneFilter(appliedZoneFilter);
      setProfileIdsFilter([...appliedProfileIdsFilter]);
      setNoteTypeFilter(appliedNoteTypeFilter);
      setExtensionActivationFilter(appliedExtensionActivationFilter);
      setMaxDaysUntilExpiry(appliedMaxDaysUntilExpiry);
      setExpirationFromDate(appliedExpirationFromDate?.split('T')[0] ?? '');
      setExpirationToDate(appliedExpirationToDate?.split('T')[0] ?? '');
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAdvancedFilter]);

  const getStatusBadge = (subscriber: Subscriber) => {
    const statusConfig: Record<SubscriptionStatus, { text: string; class: string }> = {
      [SubscriptionStatus.Active]: { 
        text: 'فعال', 
        class: 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400' 
      },
      [SubscriptionStatus.ExpiringSoon]: { 
        text: 'سينتهي قريباً', 
        class: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/20 dark:text-yellow-400' 
      },
      [SubscriptionStatus.Expired]: { 
        text: 'منتهي', 
        class: 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400' 
      },
      [SubscriptionStatus.ExpiredToday]: {
        text: 'سينتهي اليوم',
        class: 'bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-300'
      },
    };

    const backendStatus = subscriber.status as SubscriptionStatus | undefined;
    const config =
      backendStatus && statusConfig[backendStatus]
        ? statusConfig[backendStatus]
        : subscriber.isSubscriptionActive === true
          ? statusConfig[SubscriptionStatus.Active]
          : subscriber.isSubscriptionActive === false
            ? statusConfig[SubscriptionStatus.Expired]
            : statusConfig[SubscriptionStatus.Active];
    return (
      <span className={`px-2 py-1 text-xs font-medium rounded-full ${config.class}`}>
        {config.text}
      </span>
    );
  };

  const _handleDelete = async (id: string) => {
    const confirmed = await confirmDelete('مشترك');
    if (confirmed) {
      deleteSubscriberMutation.mutate(id);
    }
  };
  void _handleDelete;

  const validateSubscriberData = (data: any): string | null => {
    if (!data.username || !data.password || !data.firstName || !data.lastName || !data.phoneNumber || !data.profileId) {
      return 'يرجى ملء جميع الحقول المطلوبة';
    }
    const secruptionId = (data.secruptionId ?? '').toString().trim();
    if (!secruptionId) {
      return 'معرف الاشتراك مطلوب';
    }
    if (secruptionId.length > 100) {
      return 'معرف الاشتراك يجب أن يكون أقل من 100 حرف';
    }
    if (data.username.length < 3) {
      return 'اسم المستخدم يجب أن يكون على الأقل 3 أحرف';
    }
    if (data.username.length > 100) {
      return 'اسم المستخدم يجب أن يكون أقل من 100 حرف';
    }
    if (data.password.length < 4) {
      return 'كلمة المرور يجب أن تكون على الأقل 4 أحرف';
    }
    if (data.firstName.length > 100) {
      return 'الاسم الأول يجب أن يكون أقل من 100 حرف';
    }
    if (data.lastName.length > 100) {
      return 'الاسم الأخير يجب أن يكون أقل من 100 حرف';
    }
    if (data.phoneNumber.length < 10) {
      return 'رقم الهاتف يجب أن يكون على الأقل 10 أرقام';
    }
    if (data.phoneNumber.length > 20) {
      return 'رقم الهاتف يجب أن يكون أقل من 20 رقم';
    }
    if (data.wifiCode && data.wifiCode.length > 100) {
      return 'كود الواي فاي يجب أن يكون أقل من 100 حرف';
    }
    if (data.note && data.note.length > 1000) {
      return 'الملاحظة يجب أن تكون أقل من 1000 حرف';
    }
    if (data.noteType === SubscriberNoteType.Other) {
      const noteText = (data.note ?? '').toString().trim();
      if (!noteText) {
        return 'يرجى كتابة نص الملاحظة عند اختيار "أخرى"';
      }
    }
    return null;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (isAgentOrSubAgentOrEmployee && myResellers.length > 0 && !selectedOperationalResellerId) {
      showError('المنطقة مطلوبة', 'يرجى اختيار المنطقة أولاً من قائمة المناطق قبل إضافة مشترك.');
      return;
    }
    
    const validationError = validateSubscriberData(formData);
    if (validationError) {
      showError('خطأ في التحقق', validationError);
      return;
    }
    
    const noteType = formData.noteType ?? null;
    const noteText = (formData.note ?? '').toString().trim();
    const payload: SubscriberCreateRequest = {
      ...formData,
      secruptionId: (formData.secruptionId ?? '').trim(),
      noteType,
      note: noteType === SubscriberNoteType.Other ? (noteText || undefined) : undefined,
      agentResellerId: selectedOperationalResellerId || undefined,
    };
    console.log('Submitting subscriber data:', payload);
    createSubscriberMutation.mutate(payload);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      if (name === 'noteType') {
        const nextNoteType =
          value === '' ? null : (parseInt(value, 10) as SubscriberNoteType);
        return {
      ...prev,
          noteType: nextNoteType,
          note: nextNoteType === SubscriberNoteType.Other ? prev.note : '',
        };
      }
      return {
        ...prev,
        [name]: value,
      } as any;
    });
  };

  const applyRenewalAmountsForProfile = (
    salePrice: number,
    isExtension: boolean,
    fullyReceived: boolean
  ) => {
    if (isExtension) {
      return {
        overrideSalePrice: 0,
        amountPaid: 0,
        remainingAmount: 0,
        debtDescription: '',
        debtDueDate: '',
        paymentStatus: PaymentStatus.Paid,
      };
    }
    if (fullyReceived) {
      return {
        overrideSalePrice: salePrice,
        amountPaid: salePrice,
        remainingAmount: 0,
        debtDescription: '',
        debtDueDate: '',
        paymentStatus: PaymentStatus.Paid,
      };
    }
    const remaining = salePrice;
    return {
      overrideSalePrice: salePrice,
      amountPaid: 0,
      remainingAmount: remaining,
      debtDescription: remaining > 0 ? `الباقي من المبلغ: ${formatNumber(remaining, { suffix: ' د.ع' })}` : '',
      debtDueDate: '',
      paymentStatus: PaymentStatus.Unpaid,
    };
  };

  const resolveRenewalSalePrice = () => {
    if (renewalData.pinCardId) return pinPricing?.subscriberCost ?? 0;
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    return selectedProfile?.salePrice || 0;
  };

  /** كاش/ماستر = المبلغ كامل افتراضياً؛ غير الواصل يبقى خياراً صريحاً في مرحلة التفعيل */
  const applyImmediateActivationPayment = (method: ActivationPaymentMethod.Cash | ActivationPaymentMethod.Master) => {
    setRenewalPaymentTypeChosen(true);
    setRenewalAmountFullyReceived(true);
    const salePrice = resolveRenewalSalePrice();
    if (method === ActivationPaymentMethod.Cash) {
      setMasterInvoiceFileName('');
    }
    setRenewalData((prev) => ({
      ...prev,
      activationChannel: RenewalActivationChannel.Normal,
      activationPaymentMethod: method,
      masterInvoiceImageUrl: method === ActivationPaymentMethod.Master ? prev.masterInvoiceImageUrl : undefined,
      ...applyRenewalAmountsForProfile(salePrice, false, true),
    }));
  };

  const buildFtthPeriodRenewalPayload = (
    baseRenewal: RenewalData,
    period: FtthSyncPeriodDraft,
    subscriberId: string,
    salePrice: number,
    isExtension: boolean,
  ): RenewalData => {
    const isDeferred = baseRenewal.activationPaymentMethod === ActivationPaymentMethod.Deferred;
    const isCustomerWallet =
      (baseRenewal.activationChannel ?? RenewalActivationChannel.Normal) ===
      RenewalActivationChannel.CustomerWallet;
    const subscriptionFullyPaid = period.subscriptionFullyPaid !== false;

    let amountPaid = 0;
    let remaining = 0;
    let debtDescription = '';
    if (!isExtension && !isDeferred && !isCustomerWallet) {
      if (subscriptionFullyPaid) {
        amountPaid = salePrice;
      } else {
        amountPaid = period.amountPaid ?? 0;
        remaining = Math.max(0, salePrice - amountPaid);
        debtDescription =
          period.debtDescription ||
          (remaining > 0 ? `الباقي من المبلغ: ${formatNumber(remaining, { suffix: ' د.ع' })}` : '');
      }
    }

    const serviceFeesItems = activationServiceFeesList
      .filter((fee) => period.serviceFeesEnabled?.[fee.id] !== false)
      .map((fee) => {
        const price = fee.price ?? 0;
        const feeFullyPaid = period.serviceFeesFullyPaid?.[fee.id] !== false;
        return {
          serviceFeesId: fee.id,
          serviceFeesPrice: price,
          serviceFeesAmountPaid: isDeferred || !feeFullyPaid ? 0 : price,
        };
      });
    const firstServiceFee = serviceFeesItems[0];

    return {
      ...baseRenewal,
      subscriberId,
      renewalDate: period.renewalDate,
      newExpirationDate: period.newExpirationDate,
      paymentStatus: isExtension
        ? PaymentStatus.Paid
        : isCustomerWallet
          ? PaymentStatus.Paid
          : isDeferred
            ? PaymentStatus.Unpaid
            : subscriptionFullyPaid
              ? PaymentStatus.Paid
              : remaining > 0
                ? PaymentStatus.Unpaid
                : PaymentStatus.Paid,
      overrideSalePrice: isExtension ? 0 : salePrice,
      amountPaid: isExtension || isDeferred || isCustomerWallet ? 0 : amountPaid,
      remainingAmount: isExtension || isCustomerWallet ? 0 : remaining,
      debtDescription: isExtension || isCustomerWallet ? '' : debtDescription,
      debtDueDate: '',
      serviceFeesItems: serviceFeesItems.length > 0 ? serviceFeesItems : undefined,
      serviceFeesId: firstServiceFee?.serviceFeesId,
      serviceFeesPrice: firstServiceFee?.serviceFeesPrice,
      serviceFeesAmountPaid: firstServiceFee?.serviceFeesAmountPaid,
    };
  };

  const handleRenewalFullyPaidToggle = (fullyReceived: boolean) => {
    setRenewalAmountFullyReceived(fullyReceived);
    const pinSale = renewalData.pinCardId ? (pinPricing?.subscriberCost ?? 0) : null;
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    if (pinSale == null && !selectedProfile) return;
    const salePrice = pinSale ?? (selectedProfile?.salePrice || 0);
    const isExtension = !renewalData.pinCardId && selectedProfile?.packageType === ProfilePackageType.Extension;
    setRenewalData((prev) => ({
      ...prev,
      ...applyRenewalAmountsForProfile(salePrice, isExtension, fullyReceived),
    }));
  };

  const handleActivationChannelChange = (channel: RenewalActivationChannel) => {
    setRenewalActivationTypeChosen(true);
    setRenewalPaymentTypeChosen(channel === RenewalActivationChannel.CustomerWallet);
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    const salePrice = renewalData.pinCardId
      ? (pinPricing?.subscriberCost ?? 0)
      : selectedProfile?.salePrice || 0;
    if (channel === RenewalActivationChannel.CustomerWallet) {
      setRenewalAmountFullyReceived(true);
      setRenewalData((prev) => ({
        ...prev,
        activationChannel: channel,
        activationPaymentMethod: ActivationPaymentMethod.CustomerWallet,
        overrideSalePrice: salePrice,
        amountPaid: 0,
        remainingAmount: 0,
        debtDescription: '',
        debtDueDate: '',
        paymentStatus: PaymentStatus.Paid,
      }));
      return;
    }
    setRenewalAmountFullyReceived(true);
    setRenewalData((prev) => ({
      ...prev,
      activationChannel: RenewalActivationChannel.Normal,
      activationPaymentMethod: ActivationPaymentMethod.Cash,
      ...applyRenewalAmountsForProfile(salePrice, false, true),
    }));
  };

  const applyDeferredActivationPayment = () => {
    setRenewalPaymentTypeChosen(true);
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    const salePrice = renewalData.pinCardId
      ? (pinPricing?.subscriberCost ?? 0)
      : selectedProfile?.salePrice || 0;
    if (!renewalData.pinCardId && !selectedProfile) return;
    setRenewalAmountFullyReceived(false);
    setMasterInvoiceFileName('');
    setRenewalData((prev) => ({
      ...prev,
      activationChannel: RenewalActivationChannel.Normal,
      activationPaymentMethod: ActivationPaymentMethod.Deferred,
      masterInvoiceImageUrl: undefined,
      ...applyRenewalAmountsForProfile(salePrice, false, false),
    }));
  };

  const handleRenewalInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    
    if (name.startsWith('wiFiQRCode.')) {
      const field = name.split('.')[1];
      setRenewalData(prev => ({
        ...prev,
        wiFiQRCode: {
          ...prev.wiFiQRCode!,
          [field]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value
        }
      }));
    } else {
      const newValue = type === 'number' ? Number(value) : value;
      
      setRenewalData(prev => {
        const updated = {
          ...prev,
          [name]: newValue
        };
        const selectedProfile = renewalInfo?.availableProfiles?.find(p => p.id === updated.newProfileId);
        const isExtension = selectedProfile?.packageType === ProfilePackageType.Extension;

        if (isExtension && (name === 'amountPaid' || name === 'overrideSalePrice' || name === 'debtDescription' || name === 'debtDueDate')) {
          updated.overrideSalePrice = 0;
          updated.amountPaid = 0;
          updated.remainingAmount = 0;
          updated.debtDescription = '';
          updated.debtDueDate = '';
          return updated;
        }

        if (name === 'newProfileId') {
          updated.pinCardId = undefined;
          const rawId = String(newValue ?? '');
          renewalProfileIdForAmountSyncRef.current = rawId;
          if (!rawId) {
            updated.overrideSalePrice = 0;
            updated.amountPaid = 0;
            updated.remainingAmount = 0;
            updated.debtDescription = '';
            updated.debtDueDate = '';
            return updated;
          }
          const sp = renewalInfo?.availableProfiles?.find((p) => p.id === rawId);
          const ext = sp?.packageType === ProfilePackageType.Extension;
          const salePrice = sp?.salePrice || 0;
          Object.assign(updated, applyRenewalAmountsForProfile(salePrice, !!ext, renewalAmountFullyReceived));
          return updated;
        }

        if (name === 'amountPaid') {
          const salePrice = selectedProfile?.salePrice || 0;
          const finalPrice = updated.overrideSalePrice || salePrice || 0;
          const amountPaid = Number(newValue);
          const calculatedRemaining = Math.max(0, finalPrice - amountPaid);

          updated.remainingAmount = calculatedRemaining;
          updated.paymentStatus = calculatedRemaining > 0 ? PaymentStatus.Unpaid : PaymentStatus.Paid;
          if (calculatedRemaining > 0) {
            if (!(updated.debtDescription || '').trim()) {
              updated.debtDescription = `الباقي من المبلغ: ${formatNumber(calculatedRemaining, { suffix: ' د.ع' })}`;
            }
          } else {
            updated.debtDescription = '';
            updated.debtDueDate = '';
          }
        }

        if (name === 'serviceFeesPrice') {
          updated.serviceFeesPrice = Math.max(0, Number(newValue) || 0);
        }
        
        return updated;
      });
    }
  };

  const handleRenewalProfileSelect = (profileId: string) => {
    resetRenewalLaterStepChoices();
    setRenewalData((prev) => ({
      ...prev,
      activationChannel: RenewalActivationChannel.Normal,
      activationPaymentMethod: ActivationPaymentMethod.Cash,
    }));
    handleRenewalInputChange({
      target: { name: 'newProfileId', value: profileId, type: 'text' },
    } as React.ChangeEvent<HTMLInputElement>);
  };

  const resolveNextRenewalModalStep = (
    current: number,
    skipsActivation: boolean,
    skipsPayment: boolean,
  ): number => {
    let next = current + 1;
    if (next > 4) return 4;
    if (next === 2 && skipsActivation) next = 3;
    if (next === 3 && skipsPayment) next = 4;
    return next;
  };

  const resolvePrevRenewalModalStep = (
    current: number,
    skipsActivation: boolean,
    skipsPayment: boolean,
  ): number => {
    let prev = current - 1;
    if (prev < 1) return 1;
    if (prev === 3 && skipsPayment) prev = 2;
    if (prev === 2 && skipsActivation) prev = 1;
    return prev;
  };

  const canProceedRenewalModalStep = (): boolean => {
    switch (renewalModalStep) {
      case 1:
        return renewalSource === 'pin' ? !!renewalData.pinCardId : !!renewalData.newProfileId;
      case 2:
        return renewalActivationTypeChosen;
      case 3:
        return renewalPaymentTypeChosen;
      default:
        return true;
    }
  };

  const handleRenewalModalNext = () => {
    if (!canProceedRenewalModalStep()) {
      if (renewalModalStep === 1) {
        showError(
          renewalSource === 'pin' ? 'اختيار الكرت' : 'اختيار الباقة',
          renewalSource === 'pin' ? 'يرجى اختيار كرت شحن أولاً.' : 'يرجى اختيار الباقة أولاً.'
        );
      }
      else if (renewalModalStep === 2) showError('نوع التفعيل', 'يرجى اختيار نوع التفعيل أولاً.');
      else if (renewalModalStep === 3) showError('نوع الدفع', 'يرجى اختيار نوع الدفع أولاً.');
      return;
    }
    setRenewalModalStep((step) =>
      resolveNextRenewalModalStep(step, renewalSkipsActivationTypeStep, renewalSkipsPaymentStep),
    );
  };

  const handleRenewalModalBack = () => {
    setRenewalModalStep((step) =>
      resolvePrevRenewalModalStep(step, renewalSkipsActivationTypeStep, renewalSkipsPaymentStep),
    );
  };

  const resetRenewalLaterStepChoices = () => {
    setRenewalActivationTypeChosen(false);
    setRenewalPaymentTypeChosen(false);
    setRenewalModalStep(1);
  };

  const isSubscriberFtthReseller = React.useCallback(
    (subscriber: Subscriber | null | undefined) => {
      if (!subscriber) return false;
      const resellerId = (subscriber.agentResellerId ?? '').trim();
      if (resellerId) {
        const reseller = myResellers.find((r) => r.id === resellerId);
        if (reseller) return reseller.serviceType === ServiceType.Ftth;
      }
      return myAgent?.serviceType === ServiceType.Ftth;
    },
    [myResellers, myAgent?.serviceType],
  );

  const isRenewalSubscriberFtth = isSubscriberFtthReseller(selectedSubscriber);

  const clearMasterInvoice = () => {
    setMasterInvoiceFileName('');
    setRenewalData((prev) => ({
      ...prev,
      masterInvoiceImageUrl: undefined,
      masterTransferAmount: undefined,
      masterTransferNumber: undefined,
      masterSenderName: undefined,
    }));
  };

  const handleMasterInvoiceUpload = async (file: File | null) => {
    if (!file) {
      clearMasterInvoice();
      return;
    }
    setMasterInvoiceUploading(true);
    try {
      const result = await apiService.uploadMasterInvoice(file);
      const url = (result?.url ?? '').trim();
      if (!url) throw new Error('لم يُرجع الخادم مسار الصورة.');
      setMasterInvoiceFileName(file.name);
      setRenewalData((prev) => ({
        ...prev,
        masterInvoiceImageUrl: url,
        masterTransferAmount: result.masterTransferAmount ?? undefined,
        masterTransferNumber: result.masterTransferNumber ?? undefined,
        masterSenderName: result.masterSenderName ?? undefined,
      }));
      const ocrHint = result.ocrOk
        ? ' وتم استخراج بيانات التحويل.'
        : '';
      showSuccess('فاتورة الماستر', `تم رفع صورة الفاتورة بنجاح.${ocrHint}`);
    } catch (err: unknown) {
      clearMasterInvoice();
      showError('رفع فاتورة الماستر', ApiService.showError(err));
    } finally {
      setMasterInvoiceUploading(false);
    }
  };

  const buildEnhancedRenewalData = (): RenewalData | null => {
    const isPinActivation = !!renewalData.pinCardId;
    const selectedProfile = renewalInfo?.availableProfiles?.find((p) => p.id === renewalData.newProfileId);
    if (!isPinActivation && !selectedProfile) return null;

    const isExtension = !isPinActivation && selectedProfile?.packageType === ProfilePackageType.Extension;
    const isDeferred = renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
    const isCustomerWallet =
      (renewalData.activationChannel ?? RenewalActivationChannel.Normal) === RenewalActivationChannel.CustomerWallet;
    const paymentMethod = isExtension
      ? ActivationPaymentMethod.Cash
      : isCustomerWallet
        ? ActivationPaymentMethod.CustomerWallet
        : (renewalData.activationPaymentMethod ?? ActivationPaymentMethod.Cash);

    const serviceFeesItems = enabledActivationServiceFees.map((fee) => {
      const price = fee.price ?? 0;
      const fullyPaid = isActivationServiceFeeFullyPaid(fee.id);
      return {
        serviceFeesId: fee.id,
        serviceFeesPrice: price,
        serviceFeesAmountPaid: isDeferred || !fullyPaid ? 0 : price,
      };
    });
    const firstServiceFee = serviceFeesItems[0];
    const pinSale = pinPricing?.subscriberCost ?? 0;
    const salePrice = isExtension
      ? 0
      : isPinActivation
        ? pinSale
        : Number(renewalData.overrideSalePrice || selectedProfile?.salePrice || 0);
    const isImmediatePayment =
      !isExtension &&
      !isDeferred &&
      !isCustomerWallet &&
      (paymentMethod === ActivationPaymentMethod.Cash || paymentMethod === ActivationPaymentMethod.Master);
    const collectedAmount = isImmediatePayment
      ? renewalAmountFullyReceived
        ? salePrice
        : Math.max(0, Number(renewalData.amountPaid) || 0)
      : 0;
    const collectedRemaining = isImmediatePayment ? Math.max(0, salePrice - collectedAmount) : 0;

    return {
      ...renewalData,
      newProfileId: isPinActivation ? '' : renewalData.newProfileId,
      pinCardId: isPinActivation ? renewalData.pinCardId : undefined,
      notes: '',
      paymentStatus: isExtension
        ? PaymentStatus.Paid
        : isCustomerWallet
          ? PaymentStatus.Paid
          : isDeferred
            ? PaymentStatus.Unpaid
            : collectedRemaining > 0
              ? PaymentStatus.Unpaid
              : PaymentStatus.Paid,
      overrideSalePrice: salePrice,
      amountPaid: isDeferred || isCustomerWallet ? 0 : collectedAmount,
      remainingAmount: isExtension || isCustomerWallet ? 0 : isDeferred ? salePrice : collectedRemaining,
      debtDescription:
        isExtension || isCustomerWallet
          ? ''
          : isDeferred || collectedRemaining > 0
            ? (renewalData.debtDescription || '').trim() ||
              `الباقي من المبلغ: ${formatNumber(isDeferred ? salePrice : collectedRemaining, { suffix: ' د.ع' })}`
            : '',
      debtDueDate: isExtension || isCustomerWallet || (!isDeferred && collectedRemaining === 0) ? '' : renewalData.debtDueDate,
      currentExpirationDate: renewalInfo?.expirationDate,
      renewalPeriod: isPinActivation ? 30 : selectedProfile?.renewalPeriod || 30,
      serviceFeesItems: serviceFeesItems.length > 0 ? serviceFeesItems : undefined,
      serviceFeesId: firstServiceFee?.serviceFeesId,
      serviceFeesPrice: firstServiceFee?.serviceFeesPrice,
      serviceFeesAmountPaid: firstServiceFee?.serviceFeesAmountPaid,
      activationChannel: isExtension
        ? RenewalActivationChannel.Normal
        : (renewalData.activationChannel ?? RenewalActivationChannel.Normal),
      activationPaymentMethod: paymentMethod,
      masterInvoiceImageUrl:
        paymentMethod === ActivationPaymentMethod.Master
          ? renewalData.masterInvoiceImageUrl
          : undefined,
      masterTransferAmount:
        paymentMethod === ActivationPaymentMethod.Master
          ? renewalData.masterTransferAmount
          : undefined,
      masterTransferNumber:
        paymentMethod === ActivationPaymentMethod.Master
          ? renewalData.masterTransferNumber
          : undefined,
      masterSenderName:
        paymentMethod === ActivationPaymentMethod.Master
          ? renewalData.masterSenderName
          : undefined,
      renewalDate: ftthCompareSyncContext && ftthSyncPeriods.length === 1
        ? ftthSyncPeriods[0]?.renewalDate
        : renewalData.renewalDate,
      newExpirationDate: ftthCompareSyncContext && ftthSyncPeriods.length === 1
        ? ftthSyncPeriods[0]?.newExpirationDate
        : renewalData.newExpirationDate,
    };
  };

  const executeRenewalSubmission = async (enhancedRenewalData: RenewalData) => {
    if (ftthCompareSyncContext && pendingFtthCompareRowIndex != null) {
      try {
        await submitFtthCompareSyncFlow(enhancedRenewalData);
      } catch (error: unknown) {
        const errorMessage = ApiService.showError(error);
        showError('خطأ في مزامنة التفعيل', errorMessage);
        setShowFtthCompareModal(true);
      }
      return;
    }

    createRenewalMutation.mutate(enhancedRenewalData);
  };

  const handleRenewalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (renewalModalStep !== 4) {
      handleRenewalModalNext();
      return;
    }

    const enhancedRenewalData = buildEnhancedRenewalData();
    if (!enhancedRenewalData) {
      showError('تفعيل المشترك', 'يرجى اختيار باقة أو كرت شحن.');
      return;
    }

    if (
      enhancedRenewalData.activationPaymentMethod === ActivationPaymentMethod.Master &&
      !String(enhancedRenewalData.masterInvoiceImageUrl ?? '').trim()
    ) {
      showError('فاتورة الماستر', 'يرجى رفع صورة فاتورة الماستر قبل التأكيد.');
      return;
    }

    // تُثبَّت نية التفعيل الحقيقي هنا فقط (أيقونة الجدول) — مسارات الإجراءات تتركها false
    const useFtthPanel =
      ftthDirectPanelActivateRef.current === true && ftthDirectPanelActivate === true;
    setPendingConfirmUsesFtthPanel(useFtthPanel);
    setPendingRenewalSubmit(enhancedRenewalData);
    setShowRenewalConfirmModal(true);
  };

  const handleRenewalConfirmSubmit = async () => {
    if (!pendingRenewalSubmit) return;
    const payload = pendingRenewalSubmit;
    const shouldActivateOnFtthPanel = pendingConfirmUsesFtthPanel === true;

    if (
      payload.activationPaymentMethod === ActivationPaymentMethod.Master &&
      !String(payload.masterInvoiceImageUrl ?? '').trim()
    ) {
      showError('فاتورة الماستر', 'يرجى رفع صورة فاتورة الماستر قبل التأكيد.');
      return;
    }

    setShowRenewalConfirmModal(false);

    const targetSubscriber =
      selectedSubscriber ??
      subscribers?.find((s) => s.id === payload.subscriberId) ??
      null;

    // التفعيل الحقيقي على لوحة FTTH فقط عند الفتح من أيقونة الجدول
    if (shouldActivateOnFtthPanel && isSubscriberFtthReseller(targetSubscriber) && online) {
      setFtthPanelActivating(true);
      try {
        const months = Math.max(1, Math.round((payload.renewalPeriod || 30) / 30));
        await apiService.activateSubscriberOnFtthPanel(payload.subscriberId, {
          newProfileId: payload.newProfileId || undefined,
          commitmentPeriodMonths: months,
        });
        showSuccess('تم التفعيل بنجاح', 'تم تفعيل المشترك على لوحة FTTH بنجاح.');
      } catch (err: unknown) {
        setFtthPanelActivating(false);
        setPendingRenewalSubmit(null);
        setPendingConfirmUsesFtthPanel(false);
        const msg = ApiService.showError(err);
        if (/insufficient|رصيد غير كاف/i.test(msg)) {
          showError(
            'لا يمكن تفعيل المشترك على FTTH',
            'رصيد لوحة FTTH غير كافٍ. عبّئ رصيد الرسيلر في لوحة الوطني ثم أعد المحاولة.',
          );
        } else {
          showError('تفعيل FTTH', msg);
        }
        return;
      } finally {
        setFtthPanelActivating(false);
      }
    }

    setPendingRenewalSubmit(null);
    setPendingConfirmUsesFtthPanel(false);
    await executeRenewalSubmission(payload);
  };

  const setFtthDirectPanelMode = (enabled: boolean) => {
    ftthDirectPanelActivateRef.current = enabled;
    setFtthDirectPanelActivate(enabled);
  };

  const openRenewalModalForSubscriber = (subscriber: Subscriber, options?: { ftthDirectPanel?: boolean }) => {
    setSelectedSubscriberForRenewal(subscriber);
    setRenewalData((prev) => ({
      ...prev,
      subscriberId: subscriber.id,
      masterInvoiceImageUrl: undefined,
    }));
    setMasterInvoiceFileName('');
    setRenewalViaSasTab(false);
    setFtthDirectPanelMode(!!options?.ftthDirectPanel && isSubscriberFtthReseller(subscriber));
    setShowRenewalModal(true);
  };

  // دالة لإنشاء QR Code كـ base64
  const generateQRCodeBase64 = async (text: string): Promise<string> => {
    try {
      const qrCodeDataURL = await QRCode.toDataURL(text, {
        width: 80,
        margin: 1,
        color: {
          dark: '#000000',
          light: '#FFFFFF'
        }
      });
      return qrCodeDataURL;
    } catch (error: any) {
      console.error('Error generating QR Code:', error);
      const errorMessage = ApiService.showError(error);
      console.warn('QR Code generation failed:', errorMessage);
      return '';
    }
  };

  const handlePrintReceipt = async (receipt: any) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('يرجى السماح بالنوافذ المنبثقة (Pop-ups) لطباعة الفاتورة');
      return;
    }

    // إنشاء QR Code
    let qrCodeHtml = '';
    if (receipt.wiFiQRCode || receipt.wifiCode) {
      let wifiString = '';
      if (receipt.wiFiQRCode) {
        wifiString = `WIFI:T:${receipt.wiFiQRCode.encryption === 0 ? 'WPA' : receipt.wiFiQRCode.encryption === 1 ? 'WEP' : 'nopass'};S:${receipt.wiFiQRCode.ssid};P:${receipt.wiFiQRCode.password};H:${receipt.wiFiQRCode.isHidden ? 'true' : 'false'};;`;
      } else {
        wifiString = receipt.wifiCode;
      }
      
      const qrCodeDataURL = await generateQRCodeBase64(wifiString);
      
      qrCodeHtml = `
        <div class="qrcode-block">
          <div class="qrcode-title">QR للشبكة</div>
          <div class="qrcode-wrap">
            ${qrCodeDataURL ? `<img src="${qrCodeDataURL}" alt="QR Code" class="qrcode-img" />` : '<div class="qrcode-placeholder">خطأ</div>'}
            <div class="qrcode-info">
              ${receipt.wiFiQRCode ? `
                <div>${receipt.wiFiQRCode.ssid}</div>
                ${receipt.wiFiQRCode.password ? `<div>${receipt.wiFiQRCode.password}</div>` : ''}
              ` : `<div>${receipt.wifiCode}</div>`}
            </div>
          </div>
        </div>
      `;
    }

    const printAmounts = resolveReceiptPrintAmounts(receipt);
    const printDate = formatReceiptPrintDate(locale, receipt.renewalDate);

    const printContent = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <title>فاتورة - ${receipt.receiptNumber}</title>
        <style>
          * { 
            box-sizing: border-box; 
            -webkit-print-color-adjust: exact; 
          }
          
          @page { 
            size: 80mm auto; 
            margin: 0; 
          }

          body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            margin: 0;
            padding: 0;
            width: 80mm;
            max-width: 80mm;
            background: white;
            color: #000;
            direction: rtl;
            font-size: 10px;
            line-height: 1.3;
          }

          .receipt-container {
            width: 100%;
            max-width: 80mm;
            padding: 2mm;
            display: block;
            page-break-after: always;
            page-break-inside: avoid;
          }

          .header {
            text-align: center;
            border-bottom: 1px dashed #000;
            padding-bottom: 3mm;
            margin-bottom: 3mm;
          }

          .header h1 {
            margin: 0;
            font-size: 14px; 
            text-transform: uppercase;
          }

          .header p {
            margin: 1mm 0; 
            font-size: 9px; 
          }

          .section {
            margin-bottom: 3mm; 
          }

          .section h3 {
            margin: 0 0 1.5mm 0; 
            font-size: 10px; 
            border-bottom: 0.5px solid #ccc;
            padding-bottom: 0.5mm;
          }

          .info-row {
            display: flex;
            justify-content: space-between;
            margin: 1mm 0; 
          }

          .label { font-weight: bold; }
          .value { text-align: left; }

          .pricing { 
            background: #f0f0f0 !important;
            padding: 2mm; 
            border-radius: 2px; 
            margin: 3mm 0; 
          }

          .total-row {
            border-top: 1px solid #000;
            margin-top: 1mm;
            padding-top: 1mm;
            font-weight: bold;
            font-size: 11px;
          }

          .qrcode-block { 
            text-align: center; 
            margin: 4mm 0; 
          }
          
          .qrcode-img { 
            width: 35mm; 
            height: 35mm; 
            display: inline-block; 
          }

          .footer {
            text-align: center;
            font-size: 8px; 
            margin-top: 4mm;
            border-top: 1px dashed #ccc;
            padding-top: 2mm;
          }

          @media print {
            body { width: 80mm; max-width: 80mm; }
            .no-print { display: none; }
            header, footer { display: none !important; }
          }
        </style>
      </head>
      <body>
        <div class="receipt-container">
          <div class="header">
            <h1>فاتورة التفعيل</h1>
            <p><strong>رقم الفاتورة:</strong> ${receipt.receiptNumber}</p>
            <p><strong>التاريخ:</strong> ${printDate}</p>
          </div>

          <div class="section">
            <h3>معلومات المشترك</h3>
            <div class="info-row">
              <span class="label">الاسم:</span>
              <span class="value">${receipt.subscriberName}</span>
            </div>
            <div class="info-row">
              <span class="label">الهاتف:</span>
              <span class="value">${receipt.subscriberPhone}</span>
            </div>
            <div class="info-row">
            
              <span class="label">الباقة:</span>
              <span class="value">${receipt.newProfileName}</span>
            </div>
          </div>

          <div class="qrcode-block">
            <div class="qrcode-wrap">
              ${qrCodeHtml}
            </div>
            <div style="font-size: 7px; margin-top: 1mm;">امسح الكود للتحقق</div>
          </div>

          <div class="pricing">
            ${Number(receipt?.discountAmount ?? 0) > 0 ? `
            <div class="info-row" style="color: #000;">
              <span class="label">الخصم:</span>
              <span class="value">-${Number(receipt?.discountAmount ?? 0).toLocaleString()} د.ع</span>
            </div>
            ` : ''}
            <div class="info-row">
              <span class="label">سعر الاشتراك:</span>
              <span class="value">${Number(printAmounts.subscriptionPrice).toLocaleString()} د.ع</span>
            </div>
            <div class="info-row total-row">
              <span class="label">المبلغ الواصل:</span>
              <span class="value">${Number(printAmounts.amountPaid).toLocaleString()} د.ع</span>
            </div>
            <div class="info-row" style="margin-top: 1mm;">
              <span class="label">دين الاشتراك:</span>
              <span class="value">${Number(printAmounts.debt).toLocaleString()} د.ع</span>
            </div>
          </div>

          ${receipt.notes ? `
          <div class="section">
            <p style="font-size: 8px; border: 0.5px solid #000; padding: 1mm;"><strong>ملاحظات:</strong> ${receipt.notes}</p>
          </div>
          ` : ''}

          <div class="footer">
            <p>شكراً لثقتكم بنا</p>
            <p>يرجى الاحتفاظ بالوصل لضمان حقك</p>
          </div>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(printContent);
    printWindow.document.close();
    
    let printInvoked = false;
    const doPrintOnce = () => {
      if (printInvoked) return;
      printInvoked = true;
      printWindow.focus();
      printWindow.print();
      const closeAfterPrint = () => {
      printWindow.close();
      };
      if (typeof printWindow.onafterprint !== 'undefined') {
        printWindow.onafterprint = closeAfterPrint;
    } else {
        setTimeout(closeAfterPrint, 1500);
      }
    };

    printWindow.onload = doPrintOnce;
  };

  const getWhatsAppReminderErrorMessage = (err: any): string => {
    const msg = ApiService.showError(err);
    if (/قالب|قالب لرسالة|رسالة واحدة على الأقل/.test(msg)) {
      return msg + '\n\nلإعداد قوالب الرسائل: الإعدادات ← رسالة التفعيل، رسالة تنبيه الاشتراك، رسالة الدين او التفاصيل.';
    }
    return msg;
  };

  /** فشل GET /Agents/me يمنع إرسال واتساب قبل أي طلب لإرسال الرسالة — لذلك قد لا يظهر طلب جديد في Network عند الضغط. */
  const showMyAgentFetchFailed = (title: string) => {
    const detail = myAgentError ? getWhatsAppReminderErrorMessage(myAgentError) : '';
    showError(
      title,
      `تعذّر جلب بيانات الوكيل من الخادم (طلب /Agents/me). ${detail ? `${detail} ` : ''}افتح Network وابحث عن «Agents/me» عند تحميل الصفحة، أو حدّث الصفحة ثم أعد المحاولة.`
    );
  };

  const sendWhatsAppToSelected = async (
    title: string,
    sender: (subscriberId: string) => Promise<void>
  ) => {
    if (!subscribers || selectedIds.length === 0 || !hasWhatsAppSession) return;
    const withPhone = selectedIds
      .map(id => subscribers.find(s => s.id === id))
      .filter((s): s is Subscriber => !!s && !!(s.phoneNumber?.trim()));
    if (withPhone.length === 0) {
      showError(title, 'لا يوجد لدى المشتركين المحددين رقم هاتف.');
      return;
    }

    setSendReminderLoading(true);
    showInfo(title, `جاري الإرسال إلى ${withPhone.length} مشترك...`);
    let successCount = 0;
    let lastError: string | null = null;

    for (const sub of withPhone) {
      const displayName =
        (sub.fullName || '').trim() ||
        `${sub.firstName || ''} ${sub.lastName || ''}`.trim() ||
        sub.username;
      try {
        showInfo(title, `جاري الإرسال إلى ${displayName}...`);
        await sender(sub.id);
        successCount++;
        showSuccess(title, `تم الإرسال إلى ${displayName}.`);
      } catch (err: any) {
        lastError = getWhatsAppReminderErrorMessage(err);
        showError(title, `فشل الإرسال إلى ${displayName}: ${lastError}`);
      }
    }

    setShowActionsDropdown(false);
    setSendReminderLoading(false);
    if (successCount > 0) {
      showSuccess(
        title,
        (successCount === withPhone.length
          ? 'تم الإرسال بنجاح.'
          : `تم الإرسال لـ ${successCount} من ${withPhone.length}. ${lastError ? `آخر خطأ: ${lastError}` : ''}`) +
          ' تحقق من وصولها في واتساب؛ إن لم تصل فراجع سجلات الباكند وجلسة واتساب المربوطة.'
      );
    }
    if (lastError && successCount === 0) {
      showError(title, lastError);
    }
  };

  const handleSendWhatsApp = async (receipt: any) => {
    if (myAgentLoading) {
      showInfo('إرسال واتساب', 'جاري التحقق من جلسة واتساب...');
      return;
    }
    if (myAgentError) {
      showMyAgentFetchFailed('إرسال واتساب');
      return;
    }
    if (!hasWhatsAppSession) {
      showError('إرسال واتساب', 'لم يتم حفظ معرف جلسة واتساب في Wakeel. افتح الإعدادات ← ربط واتساب ← ثم اضغط «حفظ معرف الجلسة في Wakeel».');
      return;
    }
    const subscriberId = receipt.subscriberId;
    if (!subscriberId) {
      showError('إرسال واتساب', 'معرف المشترك غير متوفر.');
      return;
    }
    try {
      try {
        const normalizeActivationTemplateForBackend = (template: string): string => {
          let out = String(template || '');
          out = out.replace(/\{\{\s*subscriberName\s*\}\}/gi, '{{SubscriberName}}');
          out = out.replace(/\{\{\s*subscriberPhone\s*\}\}/gi, '{{SubscriberPhone}}');
          out = out.replace(/\{\{\s*phoneNumber\s*\}\}/gi, '{{PhoneNumber}}');
          out = out.replace(/\{\{\s*activationDate\s*\}\}/gi, '{{ActivationDate}}');
          out = out.replace(/\{\{\s*expirationDate\s*\}\}/gi, '{{ExpirationDate}}');
          out = out.replace(/\{\{\s*daysUntilExpiry\s*\}\}/gi, '{{DaysUntilExpiry}}');
          out = out.replace(/\{\{\s*profileName\s*\}\}/gi, '{{ProfileName}}');
          out = out.replace(/\{\{\s*companyName\s*\}\}/gi, '{{AgentCompanyName}}');
          out = out.replace(/\{\{\s*agentCompanyName\s*\}\}/gi, '{{AgentCompanyName}}');
          out = out.replace(/\{\{\s*CompanyName\s*\}\}/g, '{{AgentCompanyName}}');
          out = out.replace(/\{\{\s*debtDueDate\s*\}\}/gi, '{{DebtDueDate}}');
          out = out.replace(/\{\{\s*debtAmount\s*\}\}/gi, '{{DebtAmount}}');
          return out;
        };

        const isBarePlaceholdersTemplate = (template: string): boolean => {
          const t = String(template || '');
          const withoutTokens = t.replace(/\{\{\s*[A-Za-z]+\s*\}\}/g, '');
          const withoutNoise = withoutTokens.replace(/[\s\r\n\t\-—–_,.،؛:|/\\]+/g, '');
          return withoutNoise.length === 0;
        };

        const regionId =
          (receipt as { regionId?: string })?.regionId ||
          (subscribers as { id: string; regionId?: string }[] | undefined)?.find((s) => s.id === subscriberId)?.regionId ||
          '';
        if (regionId) {
          const current = await apiService.getActivationMessage(regionId);
          const currentTpl = (current?.template || '').trim();
          if (!currentTpl) {
            await apiService.setActivationMessage(DEFAULT_ACTIVATION_TEMPLATE, regionId);
          } else if (isBarePlaceholdersTemplate(currentTpl)) {
            await apiService.setActivationMessage(DEFAULT_ACTIVATION_TEMPLATE, regionId);
          } else if (/\{\{\s*subscriber(Name|Phone)\s*\}\}|\{\{\s*activationDate\s*\}\}|\{\{\s*expirationDate\s*\}\}|\{\{\s*companyName\s*\}\}/i.test(currentTpl)) {
            await apiService.setActivationMessage(normalizeActivationTemplateForBackend(currentTpl), regionId);
          }
        }
      } catch {
        // ignore template fix errors
      }
      await apiService.sendWhatsAppActivation(subscriberId);
      showSuccess('إرسال واتساب', 'تم إرسال رسالة التفعيل/التجديد بنجاح. تحقق من وصولها في واتساب المشترك؛ إن لم تصل فراجع سجلات الباكند وجلسة واتساب المربوطة.');
    } catch (err: any) {
      showError('إرسال واتساب', getWhatsAppReminderErrorMessage(err));
    }
  };

  const handleSendSubscriberDetails = async (subscriber: Subscriber) => {
    if (myAgentLoading) {
      showInfo('إرسال دين او التفاصيل', 'جاري التحقق من جلسة واتساب...');
      return;
    }
    if (myAgentError) {
      showMyAgentFetchFailed('إرسال دين او التفاصيل');
      return;
    }
    if (!hasWhatsAppSession) {
      showError('إرسال دين او التفاصيل', 'لم يتم حفظ معرف جلسة واتساب في Wakeel. افتح الإعدادات ← ربط واتساب ← ثم اضغط «حفظ معرف الجلسة في Wakeel».');
      return;
    }
    if (!subscriber.phoneNumber?.trim()) {
      showError('إرسال دين او التفاصيل', 'رقم هاتف المشترك غير معرّف.');
      return;
    }
    try {
      await apiService.sendWhatsAppDetails(subscriber.id);
      showSuccess('إرسال تفاصيل المشترك', 'تم إرسال رسالة الدين او التفاصيل بنجاح. تحقق من وصولها في واتساب المشترك؛ إن لم تصل فراجع سجلات الباكند وجلسة واتساب المربوطة.');
    } catch (err: any) {
      const msg = ApiService.showError(err);
      if (/لا يوجد قالب لرسالة تفاصيل المشترك/.test(msg)) {
        try {
          const regionId = subscriber.regionId;
          if (!regionId) {
            showError('إرسال تفاصيل المشترك', 'المشترك غير مرتبط بمنطقة. عيّن منطقة للمشترك أولاً.');
            return;
          }
          showInfo('إرسال دين او التفاصيل', 'لا يوجد قالب تفاصيل. سيتم إنشاء القالب الافتراضي تلقائياً ثم إعادة الإرسال...');
          await apiService.setDetailsMessage(DEFAULT_DETAILS_TEMPLATE, regionId);
          await apiService.sendWhatsAppDetails(subscriber.id);
          showSuccess('إرسال تفاصيل المشترك', 'تم إنشاء القالب الافتراضي وإرسال رسالة الدين او التفاصيل بنجاح.');
          return;
        } catch (e: any) {
          showError('إرسال تفاصيل المشترك', getWhatsAppReminderErrorMessage(e));
          return;
        }
      }
      showError('إرسال تفاصيل المشترك', getWhatsAppReminderErrorMessage(err));
    }
  };

  const handleSendSubscriberDetailsById = async (subscriberId: string) => {
    if (myAgentLoading) {
      showInfo('إرسال دين او التفاصيل', 'جاري التحقق من جلسة واتساب...');
      return;
    }
    if (myAgentError) {
      showMyAgentFetchFailed('إرسال دين او التفاصيل');
      return;
    }
    if (!hasWhatsAppSession) {
      showError('إرسال دين او التفاصيل', 'لم يتم حفظ معرف جلسة واتساب في Wakeel. افتح الإعدادات ← ربط واتساب ← ثم اضغط «حفظ معرف الجلسة في Wakeel».');
      return;
    }
    try {
      await apiService.sendWhatsAppDetails(subscriberId);
      showSuccess('إرسال تفاصيل المشترك', 'تم إرسال رسالة الدين او التفاصيل بنجاح. تحقق من وصولها في واتساب المشترك؛ إن لم تصل فراجع سجلات الباكند وجلسة واتساب المربوطة.');
    } catch (err: any) {
      const msg = ApiService.showError(err);
      if (/لا يوجد قالب لرسالة تفاصيل المشترك/.test(msg)) {
        try {
          const regionId =
            (subscribers as { id: string; regionId?: string }[] | undefined)?.find((s) => s.id === subscriberId)?.regionId ||
            '';
          if (!regionId) {
            showError('إرسال تفاصيل المشترك', 'المشترك غير مرتبط بمنطقة. عيّن منطقة للمشترك أولاً.');
            return;
          }
          showInfo('إرسال دين او التفاصيل', 'لا يوجد قالب تفاصيل. سيتم إنشاء القالب الافتراضي تلقائياً ثم إعادة الإرسال...');
          await apiService.setDetailsMessage(DEFAULT_DETAILS_TEMPLATE, regionId);
          await apiService.sendWhatsAppDetails(subscriberId);
          showSuccess('إرسال تفاصيل المشترك', 'تم إنشاء القالب الافتراضي وإرسال رسالة الدين او التفاصيل بنجاح.');
          return;
        } catch (e: any) {
          showError('إرسال تفاصيل المشترك', getWhatsAppReminderErrorMessage(e));
          return;
        }
      }
      showError('إرسال تفاصيل المشترك', getWhatsAppReminderErrorMessage(err));
    }
  };

  const handleSendAlertMessage = async () => {
    if (!subscribers || selectedIds.length === 0) return;
    if (myAgentLoading) {
      showInfo('رسالة تنبيه الاشتراك', 'جاري التحقق من جلسة واتساب...');
      setShowActionsDropdown(false);
      return;
    }
    if (myAgentError) {
      showMyAgentFetchFailed('رسالة تنبيه الاشتراك');
      setShowActionsDropdown(false);
      return;
    }
    if (!hasWhatsAppSession) {
      showError('رسالة تنبيه الاشتراك', 'لم يتم حفظ معرف جلسة واتساب في Wakeel. افتح الإعدادات ← ربط واتساب ← ثم اضغط «حفظ معرف الجلسة في Wakeel».');
      setShowActionsDropdown(false);
      return;
    }
    await sendWhatsAppToSelected('رسالة تنبيه الاشتراك', (id) => apiService.sendWhatsAppAlert(id));
  };

  const handleSendCustomMessage = async (subscriber: Subscriber) => {
    if (myAgentLoading) {
      showInfo('إرسال رسالة حر', 'جاري التحقق من جلسة واتساب...');
      return;
    }
    if (myAgentError) {
      showMyAgentFetchFailed('إرسال رسالة حر');
      return;
    }
    if (!hasWhatsAppSession) {
      showError('إرسال رسالة حر', 'لم يتم حفظ معرف جلسة واتساب في Wakeel. افتح الإعدادات ← ربط واتساب ← ثم اضغط «حفظ معرف الجلسة في Wakeel».');
      return;
    }
    if (!subscriber.phoneNumber?.trim()) {
      showError('إرسال رسالة حر', 'رقم هاتف المشترك غير معرّف.');
      return;
    }
    try {
      await apiService.sendWhatsAppCustomMessage(subscriber.id);
      showSuccess('إرسال رسالة حر', 'تم إرسال قالب رسالة خاصة بنجاح. تحقق من وصولها في واتساب المشترك.');
    } catch (err: any) {
      showError('إرسال رسالة حر', ApiService.showError(err));
    }
  };

  const toggleSelectAll = () => {
    if (!subscribers) return;
    if (selectedIds.length === subscribers.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(subscribers.map(s => s.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };

  const handleBulkRenew = () => {
    // من الإجراءات: تفعيل يدوي محلي فقط — بدون استدعاء لوحة FTTH
    setFtthDirectPanelMode(false);
    setPendingConfirmUsesFtthPanel(false);
    if (selectedIds.length === 0) return;
    if (selectedIds.length === 1) {
      if (!subscribers || subscribers.length === 0) {
        showInfo('تحميل البيانات', 'جاري تحميل بيانات المشتركين، يرجى المحاولة مرة أخرى');
        return;
      }

      const subscriberToRenew = subscribers.find(s => s.id === selectedIds[0]);
      if (!subscriberToRenew) {
        showError('خطأ في البيانات', 'لم يتم العثور على بيانات المشترك المحدد');
        return;
      }

      setSelectedSubscriberForRenewal(subscriberToRenew);
      setRenewalData(prev => ({
        ...prev,
        subscriberId: selectedIds[0]
      }));
      setRenewalViaSasTab(false);
      setShowRenewalModal(true);
    } else {
      selectedIds.forEach(subscriberId => {
        const subscriber = subscribers?.find(s => s.id === subscriberId);
        const renewalData: RenewalData = {
          subscriberId: subscriberId,
          newProfileId: '',
          paymentStatus: PaymentStatus.Paid,
          overrideSalePrice: 0,
          amountPaid: 0,
          notes: '',
          remainingAmount: 0,
          debtDescription: '',
          currentExpirationDate: subscriber?.expirationDate,
          renewalPeriod: 30
        };
        createRenewalMutation.mutate(renewalData);
      });
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const confirmed = await confirmDelete('مشترك', selectedIds.length);
    if (confirmed) {
      selectedIds.forEach(id => deleteSubscriberMutation.mutate(id));
      setSelectedIds([]);
    }
  };

  /** فتح رابط التفعيل بعد اختيار الرسيلر (أو مباشرة عند رسيلر واحد). يستدعي getSasLink ويفتح الرابط ويعرض مودال التجديد. */
  const openActivationLinkWithReseller = async (subscriberId: string, resellerId?: string) => {
    // مسار الإجراءات / تفعيل عبر اللوحة: لا تفعيل API حقيقي على FTTH
    setFtthDirectPanelMode(false);
    setPendingConfirmUsesFtthPanel(false);
    const subscriberToRenew = subscribers?.find(s => s.id === subscriberId);
    if (!subscriberToRenew) {
      showError('خطأ في البيانات', 'لم يتم العثور على بيانات المشترك المحدد');
      return;
    }
    setSasLinkLoading(true);
    try {
      const data = await apiService.getSasLink(subscriberId, resellerId);
      const serviceType = data?.serviceType;
      const sasUrl = data?.url;

      if (serviceType === ServiceType.Sas && sasUrl) {
        window.open(normalizeEarthlinkActivationUrl(sasUrl) || sasUrl, '_blank');
        setSelectedSubscriberForRenewal(subscriberToRenew);
        setRenewalData(prev => ({ ...prev, subscriberId }));
        setRenewalViaSasTab(true);
        setShowRenewalModal(true);
        showInfo('تم فتح نافذة SAS', 'أتمم التفعيل في النافذة المفتوحة ثم اضغط «تم التفعيل» هنا.');
        return;
      }
      if (serviceType === ServiceType.Ftth) {
        // تفعيل يدوي فقط: فتح اللوحة للمشاهدة/التفعيل اليدوي — بدون API تفعيل من ويكيل
        const activationUrl = (data as { activationUrl?: string; ftthBaseUrl?: string })?.activationUrl;
        const subscriberIdVal = String(
          subscriberToRenew.ftthSubscriptionId ?? subscriberToRenew.secruptionId ?? ''
        ).trim();
        const urlToOpen =
          activationUrl ||
          (subscriberIdVal
            ? `${String((data as { ftthBaseUrl?: string })?.ftthBaseUrl || 'https://admin.ftth.iq').replace(/\/$/, '')}/customer-details/${encodeURIComponent(subscriberIdVal)}/details/view`
            : null);
        if (urlToOpen) {
          window.open(urlToOpen, '_blank');
        }
        setSelectedSubscriberForRenewal(subscriberToRenew);
        setRenewalData((prev) => ({
          ...prev,
          subscriberId,
          masterInvoiceImageUrl: undefined,
        }));
        setMasterInvoiceFileName('');
        setFtthDirectPanelMode(false);
        setRenewalViaSasTab(true);
        setShowRenewalModal(true);
        showInfo('FTTH', 'تم فتح صفحة تفاصيل الزبون في FTTH. أكمل الإجراء هناك يدوياً ثم اضغط «تم التفعيل» هنا (بدون تفعيل تلقائي من النظام).');
        return;
      }
      if (serviceType === ServiceType.Earthlink) {
        const earthlinkName = encodeURIComponent(String(subscriberToRenew.fullName ?? '').trim());
        const earthlinkUrl = earthlinkName
          ? `${EARTHLINK_USER_MANAGEMENT_URL}?mn=${earthlinkName}&userst=0`
          : EARTHLINK_USER_MANAGEMENT_URL;
        window.open(earthlinkUrl, '_blank');
        setSelectedSubscriberForRenewal(subscriberToRenew);
        setRenewalData(prev => ({ ...prev, subscriberId }));
        setRenewalViaSasTab(true);
        setShowRenewalModal(true);
        showInfo('Earthlink', 'تم فتح صفحة إدارة المستخدمين في Earthlink. أكمل التفعيل هناك ثم اضغط «تم التفعيل» هنا.');
        return;
      }
      if (sasUrl) {
        window.open(normalizeEarthlinkActivationUrl(sasUrl) || sasUrl, '_blank');
        setSelectedSubscriberForRenewal(subscriberToRenew);
        setRenewalData(prev => ({ ...prev, subscriberId }));
        setRenewalViaSasTab(true);
        setShowRenewalModal(true);
        showInfo('تم فتح نافذة التفعيل', 'أتمم التفعيل في النافذة المفتوحة ثم اضغط «تم التفعيل» هنا.');
        return;
      }
      showError('خطأ', 'لم يُرجَع رابط تفعيل صالح من الخادم.');
    } catch (err: any) {
      showError('لا يمكن فتح رابط التفعيل', ApiService.showError(err));
    } finally {
      setSasLinkLoading(false);
    }
  };

  const handleActivateViaSasTab = async () => {
    setFtthDirectPanelMode(false);
    setPendingConfirmUsesFtthPanel(false);
    if (selectedIds.length !== 1) {
      showError('اختر مشتركاً واحداً', 'لتفعيل عبر تاب SAS يرجى اختيار مشترك واحد فقط.');
      return;
    }
    const subscriberToRenew = subscribers?.find(s => s.id === selectedIds[0]);
    if (!subscriberToRenew) {
      showError('خطأ في البيانات', 'لم يتم العثور على بيانات المشترك المحدد');
      return;
    }


    if (myResellers.length > 1) {
      setPendingActivateSubscriberId(selectedIds[0]);
      setShowResellerPickerModal(true);
      setShowActionsDropdown(false);
      return;
    }

    // رسيلر واحد فقط: فتح التاب مباشرة دون عرض مودال الاختيار
    await openActivationLinkWithReseller(selectedIds[0], selectedOperationalResellerId || myResellers[0]?.id);
    setShowActionsDropdown(false);
  };

  const handleViewSubscriber = (id: string) => {
    navigate(`/admin/subscribers/${id}`);
  };

  const handleEditSubscriber = (id: string) => {
    const subscriber = subscribers?.find(s => s.id === id);
    if (subscriber) {
      setSelectedSubscriberForEdit(subscriber);
      setShowEditModal(true);
    }
  };

  const handleOpenNoteModal = (id: string) => {
    const subscriber = subscribers?.find(s => s.id === id);
    if (subscriber) {
      setSelectedSubscriberForNote(subscriber);
      setShowNoteModal(true);
    }
  };

  const handleSaveNote = async (id: string, noteType: SubscriberNoteType | null, note: string) => {
    const sub = selectedSubscriberForNote!;
    const noteVal = noteType === SubscriberNoteType.Other ? (note || '') : '';
    try {
      await apiService.updateSubscriberNote(id, noteType ?? 0, noteVal);
    } catch (err: any) {
      if (err?.response?.status === 404 || err?.response?.status === 405) {
        const profileId = (Array.isArray(profiles) ? profiles : []).find((p: Profile) => p.name === sub.profileName)?.id || sub.profileId || '';
        const data: SubscriberUpdateRequest = {
          secruptionId: sub.secruptionId ?? '',
          firstName: sub.firstName,
          lastName: sub.lastName,
          phoneNumber: sub.phoneNumber,
          username: sub.username,
          isActive: sub.isActive,
          activationDate: sub.activationDate,
          expirationDate: sub.expirationDate || sub.activationDate,
          profileId,
          fat: sub.fat ?? '',
          apartmentNumber: sub.apartmentNumber ?? '',
          zone: sub.zone ?? '',
          noteType,
          note: noteType === SubscriberNoteType.Other ? (noteVal || undefined) : undefined,
        };
        await updateSubscriberMutation.mutateAsync({ id, data });
      } else {
        throw err;
      }
    }
    queryClient.invalidateQueries({ queryKey: ['subscribers'] });
    setShowNoteModal(false);
    setSelectedSubscriberForNote(null);
    showSuccess('ادخال ملاحظة', 'تم حفظ الملاحظة بنجاح');
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowActionsDropdown(false);
      }
      if (columnSettingsRef.current && !columnSettingsRef.current.contains(event.target as Node)) {
        setShowColumnSettings(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);


  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
          خطأ في تحميل بيانات المشتركين
            </div>
          </div>
    );
  }

  if (createSubscriberMutation.isPending) {
    return (
      <div className="p-6 flex items-center justify-center h-screen">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          <span className="text-lg font-medium text-gray-600 dark:text-gray-400">إضافة مشترك جديد...</span>
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-screen">
        <WifiLoaderComponent
          background="transparent"
          desktopSize="150px"
          mobileSize="150px"
          text="تحميل المشتركين..."
          backColor="#E8F2FC"
          frontColor="#4645F6"
        />
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 lg:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:gap-4 mb-4 sm:mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 dark:text-white">
            إدارة المشتركين
          </h1>
          <p className="text-sm sm:text-base text-gray-600 dark:text-gray-400 mt-1">
            عرض وإدارة جميع المشتركين
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setShowActionsDropdown(!showActionsDropdown)}
              disabled={selectedIds.length === 0}
              className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-gray-600 hover:bg-gray-700 text-white rounded-lg text-sm sm:text-base transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] touch-manipulation"
            >
              <MoreHorizontal className="h-4 w-4" />
              <span>الإجراءات ({selectedIds.length})</span>
            </button>
            
            {showActionsDropdown && selectedIds.length > 0 && (
              <div className="absolute top-full right-0 mt-2 min-w-[220px] w-max max-w-[320px] bg-white dark:bg-gray-800 rounded-lg shadow-xl ring-1 ring-black/10 dark:ring-white/10 border border-gray-200 dark:border-gray-600 z-50">
                <div className="py-1.5 flex flex-col gap-0.5">
                  <button
                    onClick={() => {
                      handleBulkRenew();
                      setShowActionsDropdown(false);
                    }}
                    disabled={renewMutation.isPending}
                    className="w-full text-right px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                  >
                    <RefreshCw className="h-4 w-4" />
                    <span>تفعيل المشترك</span>
                  </button>
                  {selectedIds.length === 1 && showActivateViaTabAction && (
                    <button
                      onClick={() => {
                        handleActivateViaSasTab();
                      }}
                      disabled={sasLinkLoading}
                      className="w-full text-right px-4 py-2 text-sm text-primary-600 dark:text-primary-400 hover:bg-primary-50 dark:hover:bg-primary-900/20 flex items-center space-x-2"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>{sasLinkLoading ? 'جاري جلب الرابط...' : 'تفعيل عبر اللوحة'}</span>
                    </button>
                  )}
                  {showViewDetailsAction && (
                  <button
                    onClick={() => {
                      selectedIds.forEach(id => handleViewSubscriber(id));
                      setShowActionsDropdown(false);
                    }}
                    className="w-full text-right px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                  >
                    <Eye className="h-4 w-4" />
                    <span>عرض تفاصيل المشترك</span>
                  </button>
                  )}
                  {showEditSubscriberAction && (
                  <button
                    onClick={() => {
                      selectedIds.forEach(id => handleEditSubscriber(id));
                      setShowActionsDropdown(false);
                    }}
                    className="w-full text-right px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                  >
                    <Edit className="h-4 w-4" />
                    <span>تعديل المشترك</span>
                  </button>
                  )}
                  
                  {selectedIds.length === 1 && (
                  <button
                    onClick={() => {
                        handleOpenNoteModal(selectedIds[0]);
                        setShowActionsDropdown(false);
                      }}
                      className="w-full text-right px-4 py-2 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 flex items-center space-x-2"
                    >
                      <FileText className="h-4 w-4" />
                      <span>ادخال ملاحظة</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      if (selectedIds.length !== 1) {
                        showError('إرسال تفاصيل المشترك', 'يرجى تحديد مشترك واحد فقط لإرسال التفاصيل.');
                        setShowActionsDropdown(false);
                        return;
                      }
                      const subscriber = subscribers?.find(s => s.id === selectedIds[0]);
                      if (subscriber) handleSendSubscriberDetails(subscriber);
                      setShowActionsDropdown(false);
                    }}
                    className="w-full text-right px-4 py-2 text-sm text-green-600 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20 flex items-center space-x-2"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>إرسال دين او التفاصيل</span>
                  </button>
                  <button
                    onClick={() => handleSendAlertMessage()}
                    disabled={sendReminderLoading}
                    className="w-full text-right px-4 py-2 text-sm text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>{sendReminderLoading ? 'جاري إرسال التنبيه...' : 'رسالة تنبيه الاشتراك'}</span>
                  </button>
                  {selectedIds.length === 1 && (
                    <button
                      onClick={() => {
                        const subscriber = subscribers?.find(s => s.id === selectedIds[0]);
                        if (subscriber) handleSendCustomMessage(subscriber);
                        setShowActionsDropdown(false);
                      }}
                      className="w-full text-right px-4 py-2 text-sm text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/20 flex items-center space-x-2"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>إرسال رسالة حر</span>
                    </button>
                  )}
                  {showDeleteSubscriberAction && (
                  <button
                    onClick={() => {
                      handleBulkDelete();
                      setShowActionsDropdown(false);
                    }}
                    className="w-full text-right px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center space-x-2"
                  >
                    <Trash2 className="h-4 w-4" />
                    <span>حذف المشترك</span>
                  </button>
                  )}
                </div>
              </div>
            )}
          </div>
          
          {canSyncSas && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAutoSyncClick}
                disabled={ftthCompareMutation.isPending || ftthAppTransactionsMutation.isPending || synchronizationFtthMutation.isPending}
                className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 rounded-lg text-sm sm:text-base transition-colors min-h-[44px] touch-manipulation border border-gray-300 dark:border-gray-600"
              >
                <RefreshCw className={`h-4 w-4 ${ftthCompareMutation.isPending || ftthAppTransactionsMutation.isPending || synchronizationFtthMutation.isPending ? 'animate-spin' : ''}`} />
                <span>
                  {ftthCompareMutation.isPending || ftthAppTransactionsMutation.isPending || synchronizationFtthMutation.isPending
                    ? 'جاري المزامنة...'
                    : 'مزامنة تلقائيا'}
                </span>
              </button>
              {!ftthCompareMutation.isPending && !ftthAppTransactionsMutation.isPending && !synchronizationFtthMutation.isPending && !!ftthCompareResult && (
                <button
                  type="button"
                  onClick={() => setShowFtthCompareModal(true)}
                  className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-700 dark:text-blue-200 rounded-lg text-sm sm:text-base transition-colors min-h-[44px] touch-manipulation border border-blue-200 dark:border-blue-800"
                >
                  <Eye className="h-4 w-4" />
                  <span>
                    عرض آخر قائمة ({ftthCompareResult.count ?? ftthCompareResult.items?.length ?? 0})
                  </span>
                </button>
              )}
              {!ftthCompareMutation.isPending && !ftthAppTransactionsMutation.isPending && !synchronizationFtthMutation.isPending && !ftthCompareResult && !autoSyncFtthResult && !!ftthAppTransactionsResult && (
                <button
                  type="button"
                  onClick={() => setShowFtthAppTransactionsModal(true)}
                  className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-teal-50 dark:bg-teal-900/20 hover:bg-teal-100 dark:hover:bg-teal-900/30 text-teal-700 dark:text-teal-200 rounded-lg text-sm sm:text-base transition-colors min-h-[44px] touch-manipulation border border-teal-200 dark:border-teal-800"
                >
                  <Eye className="h-4 w-4" />
                  <span>
                    عرض محفظة الزبون ({ftthAppTransactionsResult.count ?? ftthAppTransactionsResult.totalCount ?? ftthAppTransactionsResult.items?.length ?? 0})
                  </span>
                </button>
              )}
              {!ftthCompareMutation.isPending && !ftthAppTransactionsMutation.isPending && !synchronizationFtthMutation.isPending && !ftthCompareResult && !!autoSyncFtthResult && (
                <button
                  type="button"
                  onClick={() => setShowAutoSyncModal(true)}
                  className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-700 dark:text-blue-200 rounded-lg text-sm sm:text-base transition-colors min-h-[44px] touch-manipulation border border-blue-200 dark:border-blue-800"
                >
                  <Eye className="h-4 w-4" />
                  <span>عرض آخر قائمة SAS ({autoSyncFtthResult.count ?? autoSyncFtthResult.data?.length ?? 0})</span>
                </button>
              )}
            </div>
          )}
          {canExportSubscribersExcel && (
            <button
              type="button"
              onClick={() => setShowExcelExportModal(true)}
              className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm sm:text-base transition-colors min-h-[44px] touch-manipulation"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>تصدير Excel</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            disabled={createSubscriberMutation.isPending}
            className="flex items-center gap-2 px-3 py-2.5 sm:px-4 sm:py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm sm:text-base transition-colors disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] touch-manipulation"
          >
            <Plus className="h-4 w-4" />
            <span>إضافة مشترك</span>
          </button>
        </div>
      </div>

      <ListPageWithFilters
        sidebar={
          isAgentOrSubAgentOrEmployee && (myRegions.length > 0 || myResellers.length > 0) ? (
            <OperationalFiltersSidebar
              regions={myRegions}
              resellers={filteredOperationalResellers}
              selectedRegionId={selectedOperationalRegionId}
              selectedResellerId={selectedOperationalResellerId}
              onRegionSelect={handleSubscribersRegionCardClick}
              onResellerSelect={handleSubscribersResellerCardClick}
            />
          ) : undefined
        }
      >
        <PageSearchDateFilterBar
          searchTerm={searchTerm}
          onSearchTermChange={setSearchTerm}
          searchPlaceholder={
            requireTwoWordsForSearch
              ? 'البحث بالاسم الأول والثاني (كلمتين على الأقل)...'
              : 'البحث بالاسم أو رقم الهاتف...'
          }
          fromDate={expirationFromDate}
          toDate={expirationToDate}
          onFromDateChange={setExpirationFromDate}
          onToDateChange={setExpirationToDate}
          fromLabel="انتهاء الاشتراك من"
          toLabel="انتهاء الاشتراك إلى"
          onApply={handleApplyMainSubscriberFilters}
          onClear={handleClearMainSubscriberFilters}
          showAdvancedButton
          onAdvancedClick={() => setShowAdvancedFilter((v) => !v)}
          advancedActive={showAdvancedFilter || hasActiveAdvancedFilter}
          advancedLabel="فلترة متقدمة"
        />

      {/* فلترة متقدمة */}
      {showAdvancedFilter && (
          <div className="mt-3 p-4 bg-gray-50 dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
              الحالة، رقم البناية، رقم الشقة، المنطقة، الباقات، نوع الملاحظة، ترتيب التاريخ، والأيام حتى الانتهاء.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">الحالة</label>
            <select
              value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as SubscriptionStatus | 'all')}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
            >
              <option value="all">جميع الحالات</option>
              <option value={SubscriptionStatus.Active}>نشط</option>
              <option value={SubscriptionStatus.ExpiringSoon}>سينتهي قريباً</option>
              <option value={SubscriptionStatus.Expired}>منتهي</option>
                  <option value={SubscriptionStatus.ExpiredToday}>سينتهي اليوم</option>
            </select>
          </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">ترتيب التاريخ</label>
                <select
                  value={sortDescending ? 'true' : 'false'}
                  onChange={(e) => { setSortDescending(e.target.value === 'true'); setCurrentPage(1); }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  <option value="false">تصاعدي</option>
                  <option value="true">تنازلي</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">رقم البناية</label>
                <input
                  type="text"
                  placeholder="رقم البناية"
                  maxLength={200}
                  value={fatFilter}
                  onChange={(e) => setFatFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">رقم الشقة</label>
                <input
                  type="text"
                  placeholder="مثل: 12B"
                  maxLength={200}
                  value={apartmentNumberFilter}
                  onChange={(e) => setApartmentNumberFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">المنطقة</label>
                <input
                  type="text"
                  placeholder="المنطقة"
                  maxLength={200}
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">نوع الملاحظة</label>
                <select
                  value={noteTypeFilter}
                  onChange={(e) => setNoteTypeFilter(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  <option value="all">كل الملاحظات</option>
                  <option value={SubscriberNoteType.NoResponse}>لم يتم الرد</option>
                  <option value={SubscriberNoteType.WillActivateSoon}>ستتم التفعيل قريباً</option>
                  <option value={SubscriberNoteType.DoesNotWantActivation}>لا يرغب في التفعيل</option>
                  <option value={SubscriberNoteType.BadService}>سوء خدمة</option>
                  <option value={SubscriberNoteType.NeedsMaintenance}>يحتاج صيانة</option>
                  <option value={SubscriberNoteType.Other}>أخرى</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">ينتهي خلال (يوم)</label>
                <input
                  type="number"
                  min={0}
                  placeholder="—"
                  value={maxDaysUntilExpiry}
                  onChange={(e) => setMaxDaysUntilExpiry(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3 xl:col-span-4">
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-2">الباقات</label>
                <div className="max-h-36 overflow-y-auto rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 p-2 space-y-1">
                  {activeProfiles.length === 0 ? (
                    <p className="text-xs text-gray-500 dark:text-gray-400 px-1 py-2">لا توجد باقات نشطة</p>
                  ) : (
                    activeProfiles.map((profile) => (
                      <label
                        key={profile.id}
                        className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-gray-50 dark:hover:bg-gray-600/50 cursor-pointer text-sm text-gray-800 dark:text-gray-200"
                      >
                        <input
                          type="checkbox"
                          checked={profileIdsFilter.includes(profile.id)}
                          onChange={() => toggleProfileIdFilter(profile.id)}
                          className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                        />
                        <span className="truncate">{profile.name}</span>
                      </label>
                    ))
                  )}
                </div>
                {profileIdsFilter.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setProfileIdsFilter([])}
                    className="mt-1 text-xs text-primary-600 dark:text-primary-400 hover:underline"
                  >
                    مسح اختيار الباقات
                  </button>
                )}
              </div>
              <div className="flex items-end">
                <label className="inline-flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={extensionActivationFilter}
                    onChange={(e) => setExtensionActivationFilter(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  تم تفعيل باقة تمديد
                </label>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              <button
                type="button"
                onClick={handleApplyAdvancedFilter}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-md text-sm font-medium"
              >
                <Check className="h-4 w-4" />
                تطبيق الفلتر
              </button>
              <button
                type="button"
                onClick={handleClearSearch}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-200 dark:bg-gray-600 hover:bg-gray-300 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 rounded-md text-sm font-medium"
              >
                <X className="h-4 w-4" />
                مسح الفلتر
              </button>
            </div>
          </div>
        )}

      {/* Table */}
      <div className="wakeel-table-card">
        <div className="flex items-center justify-end px-3 py-2 border-b border-gray-200 dark:border-gray-700">
          <div className="relative" ref={columnSettingsRef}>
            <button
              type="button"
              onClick={() => setShowColumnSettings((v) => !v)}
              className="p-2 rounded-md text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-700 dark:hover:text-gray-200 transition-colors"
              title="إعدادات عرض الجدول"
              aria-label="إعدادات عرض الجدول"
            >
              <Settings2 className="h-5 w-5" />
            </button>
            {showColumnSettings && (
              <div className="absolute left-0 top-full mt-1 z-20 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-2">
                <div className="px-3 py-2 border-b border-gray-200 dark:border-gray-700">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">الأعمدة الظاهرة</span>
                </div>
                <div className="max-h-64 overflow-y-auto px-2 py-1">
                  {SUBSCRIBERS_TABLE_COLUMNS.map(({ id, label }) => (
                    <label
                      key={id}
                      className="flex items-center gap-2 px-2 py-2 rounded hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns[id] !== false}
                        onChange={() => toggleColumnVisibility(id)}
                        className="rounded border-gray-300 dark:border-gray-600 text-primary-600 focus:ring-primary-500"
                      />
                      <span className="text-sm text-gray-700 dark:text-gray-300">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="wakeel-table-scroll">
          <table className="min-w-full text-right">
            <thead>
              <tr>
                <th className="px-2 sm:px-4 lg:px-6 py-2 sm:py-3">
                  <button onClick={toggleSelectAll} className="p-1" aria-label="تحديد الكل">
                    {subscribers && selectedIds.length === subscribers.length && subscribers.length > 0 ? (
                      <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4 text-primary-600" />
                    ) : (
                      <Square className="h-3 w-3 sm:h-4 sm:w-4 text-gray-400" />
                    )}
                  </button>
                </th>
                <th className={`px-2 sm:px-3 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('activation')}`}>
                  تفعيل
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('secruptionId')}`}>
                  معرف الاشتراك
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('subscriber')}`}>
                  المشترك
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('username')}`}>
                  اسم المستخدم
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('agentReseller')}`}>
                  الرسيلر
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('subscriberRegion')}`}>
                  منطقة المشترك
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('phoneNumber')}`}>
                  رقم الهاتف
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('agentCompanyName')}`}>
                  شركة الوكيل
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('fat')}`}>
                  رقم البناية
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('apartmentNumber')}`}>
                  رقم الشقة
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('zone')}`}>
                  المنطقة
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('noteType')}`}>
                  نوع الملاحظة
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('note')}`}>
                  الملاحظات
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('profile')}`}>
                  الباقة
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('paymentMethod')}`}>
                  طريقة الدفع
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('activationDate')}`}>
                  تاريخ التفعيل
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('expirationDate')}`}>
                  تاريخ الانتهاء
                </th>
                <th className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider ${col('status')}`}>
                  الحالة
                </th>
              </tr>
            </thead>
            <tbody>
              {subscribers?.map((subscriber) => (
                <tr
                  key={subscriber.id}
                  className={`hover:bg-gray-50 dark:hover:bg-gray-700 ${
                    subscriberIdsWithOverdueDebt.has(subscriber.id) ? 'bg-red-50 dark:bg-red-900/20' : ''
                  }`}
                >
                  <td className="px-2 sm:px-4 lg:px-6 py-2 sm:py-4">
                    <button onClick={() => toggleSelectOne(subscriber.id)} className="p-1" aria-label="تحديد">
                      {selectedIds.includes(subscriber.id) ? (
                        <CheckSquare className="h-3 w-3 sm:h-4 sm:w-4 text-primary-600" />
                      ) : (
                        <Square className="h-3 w-3 sm:h-4 sm:w-4 text-gray-400" />
                      )}
                    </button>
                  </td>
                  <td className={`px-2 sm:px-3 py-2 sm:py-4 whitespace-nowrap text-center ${col('activation')}`}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isSubscriberFtthReseller(subscriber)) {
                          openRenewalModalForSubscriber(subscriber, { ftthDirectPanel: true });
                        } else if (subscriber.agentResellerId) {
                          void openActivationLinkWithReseller(subscriber.id, subscriber.agentResellerId);
                        } else if (myResellers.length === 1) {
                          void openActivationLinkWithReseller(subscriber.id, myResellers[0].id);
                        } else if (myResellers.length > 1) {
                          setPendingActivateSubscriberId(subscriber.id);
                          setShowResellerPickerModal(true);
                        } else {
                          openRenewalModalForSubscriber(subscriber);
                        }
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-primary-600 text-white shadow-sm hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-1 dark:focus:ring-offset-gray-800 transition-colors"
                      title="تفعيل المشترك"
                      aria-label="تفعيل المشترك"
                    >
                      <Zap className="h-5 w-5" />
                    </button>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('secruptionId')}`}>
                    <div className="text-xs sm:text-sm font-medium text-gray-900 dark:text-white">
                      {subscriber.secruptionId || '—'}
                    </div>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('subscriber')}`}>
                    <div className="text-xs sm:text-sm font-medium text-gray-900 dark:text-white">
                      <span className="truncate max-w-[10rem] sm:max-w-[14rem] inline-block">
                        {subscriber.fullName || '—'}
                      </span>
                    </div>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm ${col('username')}`}>
                    <button
                      type="button"
                      onClick={() => navigate(`/admin/subscribers/${subscriber.id}`)}
                      className="font-medium text-primary-600 hover:text-primary-800 dark:text-primary-400 dark:hover:text-primary-300 hover:underline"
                      title="عرض تفاصيل المشترك"
                    >
                      {subscriber.username}
                    </button>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('agentReseller')}`}>
                    {getResellerBadge(subscriber)}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('subscriberRegion')}`}>
                    {(() => {
                      const region = getSubscriberRegion(subscriber);
                      return (
                        <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border ${region.badgeClass}`}>
                          {region.name}
                        </span>
                      );
                    })()}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('phoneNumber')}`}>
                    <span className="flex items-center">
                      <Phone className="h-3 w-3 mr-1 text-gray-400 flex-shrink-0" />
                      {subscriber.phoneNumber}
                    </span>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('agentCompanyName')}`}>
                    <div className="text-xs sm:text-sm text-gray-900 dark:text-white">
                      {subscriber.agentCompanyName || 'غير محدد'}
                    </div>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('fat')}`}>
                    {subscriber.fat ?? '—'}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('apartmentNumber')}`}>
                    {subscriber.apartmentNumber ?? '—'}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('zone')}`}>
                    {subscriber.zone ?? '—'}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('noteType')}`}>
                    {getSubscriberNoteTypeBadge(subscriber.noteType, subscriber.note ?? null)}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 text-xs sm:text-sm text-gray-900 dark:text-white ${col('note')}`}>
                    <div
                      className="max-w-[180px] sm:max-w-[240px] truncate"
                      title={(subscriber.note || '').toString()}
                    >
                      {(subscriber.note || '').toString().trim() || '—'}
                    </div>
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('profile')}`}>
                    {subscriber.profileName}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('paymentMethod')}`}>
                    {formatPaymentMethodLabel(subscriber.paymentMethod)}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('activationDate')}`}>
                    {formatDate(subscriber.activationDate, { year: 'numeric', month: 'numeric', day: 'numeric' })}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-900 dark:text-white ${col('expirationDate')}`}>
                    {subscriber.expirationDate
                      ? formatDate(subscriber.expirationDate, { year: 'numeric', month: 'numeric', day: 'numeric' })
                      : 'غير محدد'}
                  </td>
                  <td className={`px-2 sm:px-4 lg:px-6 py-2 sm:py-4 whitespace-nowrap ${col('status')}`}>
                    {getStatusBadge(subscriber)}
                    {subscriber.daysUntilExpiry > 0 && (
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {subscriber.daysUntilExpiry} يوم متبقي
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        
        {subscribers?.length === 0 && (
          <div className="text-center py-12">
            <UserPlus className="mx-auto h-12 w-12 text-gray-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">
              لا توجد مشتركين
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              ابدأ بإضافة مشترك جديد
            </p>
          </div>
        )}
        {subscribersResponse && (
          <Pagination
            currentPage={subscribersResponse.currentPage}
            totalPages={subscribersResponse.totalPages}
            totalItems={subscribersResponse.totalItems}
            pageSize={pageSize}
            hasNextPage={subscribersResponse.hasNextPage}
            hasPreviousPage={subscribersResponse.hasPreviousPage}
            onPageChange={handlePageChange}
            pageSizeOptions={[...STANDARD_PAGE_SIZE_OPTIONS]}
            onPageSizeChange={handlePageSizeChange}
          />
        )}
      </div>
      </ListPageWithFilters>

      {/* Add Subscriber Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-white">
                إضافة مشترك جديد
              </h2>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-1.5 sm:p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
              >
                <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* معرف الاشتراك */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    معرف الاشتراك *
                  </label>
                  <input
                    type="text"
                    name="secruptionId"
                    value={formData.secruptionId ?? ''}
                    onChange={handleInputChange}
                    required
                    maxLength={100}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="معرف الاشتراك"
                  />
                </div>

                {/* Username */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    اسم المستخدم *
                  </label>
                  <input
                    type="text"
                    name="username"
                    value={formData.username}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="اسم المستخدم"
                  />
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    كلمة المرور *
                  </label>
                  <input
                    type="password"
                    name="password"
                    value={formData.password}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="كلمة المرور"
                  />
                </div>

                {/* First Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    الاسم الأول *
                  </label>
                  <input
                    type="text"
                    name="firstName"
                    value={formData.firstName}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="الاسم الأول"
                  />
                </div>

                {/* Last Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    اسم العائلة 
                  </label>
                  <input
                    type="text"
                    name="lastName"
                    value={formData.lastName}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="اسم العائلة"
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    رقم الهاتف *
                  </label>
                  <input
                    type="tel"
                    name="phoneNumber"
                    value={formData.phoneNumber}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="رقم الهاتف"
                  />
                </div>

                {/* Profile — قائمة مع بحث */}
                <div ref={profileDropdownAddRef}>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    الباقة *
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowProfileDropdownAdd((v) => !v)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-right flex items-center justify-between"
                    >
                      <span className="truncate">
                        {formData.profileId && Array.isArray(activeProfiles)
                          ? (activeProfiles.find((p) => p.id === formData.profileId)?.name ?? 'اختر الباقة')
                          : 'اختر الباقة'}
                        {formData.profileId && Array.isArray(activeProfiles) && (() => {
                          const p = activeProfiles.find((x) => x.id === formData.profileId);
                          return p ? ` - ${formatNumber(p.salePrice || 0, { suffix: ' د.ع' })}` : '';
                        })()}
                      </span>
                      <Search className="h-4 w-4 text-gray-400 flex-shrink-0 mr-2" />
                    </button>
                    {showProfileDropdownAdd && (
                      <div className="absolute z-20 mt-1 w-full rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 shadow-lg max-h-64 flex flex-col">
                        <div className="p-2 border-b border-gray-200 dark:border-gray-600 sticky top-0 bg-white dark:bg-gray-700">
                          <div className="relative">
                            <Search className="absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                              type="text"
                              value={profileSearchInAdd}
                              onChange={(e) => setProfileSearchInAdd(e.target.value)}
                              placeholder="البحث عن الباقة..."
                              className="w-full pl-3 pr-8 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm dark:bg-gray-600 dark:text-white"
                              autoFocus
                            />
                          </div>
                        </div>
                        <ul className="overflow-y-auto py-1 max-h-48">
                          {filteredProfilesForAdd.length === 0 ? (
                            <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">لا توجد نتائج</li>
                          ) : (
                            filteredProfilesForAdd.map((profile) => (
                              <li key={profile.id}>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormData((prev) => ({ ...prev, profileId: profile.id }));
                                    setShowProfileDropdownAdd(false);
                                    setProfileSearchInAdd('');
                                  }}
                                  className={`w-full text-right px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-600 ${
                                    formData.profileId === profile.id ? 'bg-primary-50 dark:bg-primary-900/20 text-primary-700 dark:text-primary-300' : 'text-gray-700 dark:text-gray-300'
                                  }`}
                                >
                        {profile.name} - {formatNumber(profile.salePrice || 0, { suffix: ' د.ع' })}
                                </button>
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                <input type="hidden" name="activationDate" value={formData.activationDate} />
                <input type="hidden" name="expirationDate" value={formData.expirationDate} />
                
                {/* Info message */}
                <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-md p-4">
                  <div className="flex">
                    <div className="flex-shrink-0">
                      <svg className="h-5 w-5 text-blue-400" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <div className="ml-3">
                      <p className="text-sm text-blue-700 dark:text-blue-300">
                        <strong>ملاحظة:</strong> المشترك الجديد سيتم إنشاؤه بحالة منتهي تلقائياً. يمكنك تفعيله لاحقاً من خلال عملية التجديد.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Subscription Type */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    نوع المشترك *
                  </label>
                  <select
                    name="subscriptionType"
                    value={formData.subscriptionType}
                    onChange={handleInputChange}
                    required
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value={SubscriptionType.Paid}>اعتيادي</option>
                    <option value={SubscriptionType.Free}>مجاني</option>
                  </select>
                </div>
              </div>

              {/* Notes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    نوع الملاحظة
                  </label>
                  <select
                    name="noteType"
                    value={formData.noteType ?? ''}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                  >
                    <option value={SubscriberNoteType.NoResponse}>لم يتم الرد</option>
                    <option value={SubscriberNoteType.WillActivateSoon}>ستتم التفعيل قريباً</option>
                    <option value={SubscriberNoteType.DoesNotWantActivation}>لا يرغب في التفعيل</option>
                    <option value={SubscriberNoteType.BadService}>سوء خدمة</option>
                    <option value={SubscriberNoteType.NeedsMaintenance}>يحتاج صيانة</option>
                    <option value={SubscriberNoteType.Other}>أخرى</option>
                  </select>
                </div>

                {formData.noteType === SubscriberNoteType.Other && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      نص الملاحظة
                </label>
                <textarea
                  name="note"
                  value={formData.note}
                  onChange={handleInputChange}
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                      placeholder="اكتب الملاحظة..."
                    />
                  </div>
                )}
              </div>

              {/* رقم البناية ورقم الشقة والمنطقة */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    رقم البناية
                  </label>
                  <input
                    type="text"
                    name="fat"
                    value={formData.fat ?? ''}
                    onChange={handleInputChange}
                    maxLength={200}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="رقم البناية (اختياري)"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    رقم الشقة
                  </label>
                  <input
                    type="text"
                    name="apartmentNumber"
                    value={formData.apartmentNumber ?? ''}
                    onChange={handleInputChange}
                    maxLength={200}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="مثل: 12B (اختياري)"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    المنطقة
                  </label>
                  <input
                    type="text"
                    name="zone"
                    value={formData.zone ?? ''}
                    onChange={handleInputChange}
                    maxLength={200}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    placeholder="المنطقة (اختياري)"
                  />
                </div>
              </div>

              {/* Form Actions */}
              <div className="flex items-center justify-end space-x-3 pt-6 border-t border-gray-200 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={createSubscriberMutation.isPending}
                  className="flex items-center space-x-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {createSubscriberMutation.isPending ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      <span>جاري الحفظ...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>حفظ المشترك</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renewal Modal */}
      {showRenewalModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                <span>تفعيل المشترك</span>
                {(renewalInfo?.subscriberName || selectedSubscriber?.fullName) && (
                  <span className="text-base font-medium text-primary-600 dark:text-primary-400">
                    {renewalInfo?.subscriberName || selectedSubscriber?.fullName}
                  </span>
                )}
              </h2>
              <button
                onClick={() => { setSelectedSubscriberForRenewal(null); setShowRenewalModal(false); setRenewalViaSasTab(false); setFtthDirectPanelMode(false); setPendingConfirmUsesFtthPanel(false); setRenewalAmountFullyReceived(true); }}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
              >
                <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            {renewalViaSasTab && (
              <div className="mx-6 mb-4 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg">
                <p className="text-amber-800 dark:text-amber-200 text-sm">
                  تم فتح نافذة SAS. بعد إتمام التفعيل واضغط الزر في SAS يُغلق التاب ويرجعك للنظام تلقائياً. ثم أدخل بيانات التجديد هنا واضغط «تم التفعيل» أو «طباعة» أدناه.
                </p>
              </div>
            )}

            {!renewalInfo ? (
              <div className="p-6 text-center">
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                  <p className="text-red-600 dark:text-red-400 font-medium">
                    خطأ في تحميل بيانات المشترك
                  </p>
                  <p className="text-red-500 dark:text-red-500 text-sm mt-2">
                    لم يتم العثور على بيانات المشترك المحدد. تأكد من أن المشترك موجود في القائمة.
                  </p>
                  <button
                    onClick={() => { setSelectedSubscriberForRenewal(null); setShowRenewalModal(false); setRenewalViaSasTab(false); setFtthDirectPanelMode(false); setPendingConfirmUsesFtthPanel(false); setRenewalAmountFullyReceived(true); }}
                    className="mt-3 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleRenewalSubmit} className="p-6 space-y-6">
              {/* مراحل التفعيل */}
              <nav aria-label="مراحل التفعيل" className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-4">
                <ol className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {RENEWAL_MODAL_STEPS.map((step) => {
                    const isActive = renewalModalStep === step.id;
                    const isCompleted = renewalModalStep > step.id;
                    const isSkipped =
                      (step.id === 2 && renewalSkipsActivationTypeStep) ||
                      (step.id === 3 && renewalSkipsPaymentStep);
                    return (
                      <li
                        key={step.id}
                        className={`rounded-lg border px-3 py-2 text-center text-xs sm:text-sm transition-colors ${
                          isActive
                            ? 'border-primary-500 bg-primary-50 text-primary-800 dark:border-primary-400 dark:bg-primary-950/40 dark:text-primary-200 font-semibold'
                            : isCompleted
                              ? 'border-green-300 bg-green-50 text-green-800 dark:border-green-700 dark:bg-green-950/30 dark:text-green-200'
                              : isSkipped
                                ? 'border-gray-200 bg-gray-100 text-gray-400 dark:border-gray-700 dark:bg-gray-800/50 dark:text-gray-500'
                                : 'border-gray-200 bg-white text-gray-500 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-400'
                        }`}
                      >
                        <span className="block font-bold tabular-nums">{step.id}</span>
                        <span className="block mt-0.5 leading-snug">{step.label}</span>
                        {isSkipped && renewalModalStep >= 4 && (
                          <span className="block mt-1 text-[10px] opacity-80">تخطي</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </nav>

              {renewalModalStep === 1 && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">المرحلة 1 — باقة أو كرت شحن</h3>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setRenewalSource('package');
                      setRenewalData((prev) => ({ ...prev, pinCardId: undefined }));
                    }}
                    className={`rounded-xl border-2 px-4 py-3 text-sm font-semibold ${
                      renewalSource === 'package'
                        ? 'border-primary-600 bg-primary-600 text-white'
                        : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    باقة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRenewalSource('pin');
                      setRenewalData((prev) => ({ ...prev, newProfileId: '', pinCardId: undefined }));
                      resetRenewalLaterStepChoices();
                    }}
                    className={`rounded-xl border-2 px-4 py-3 text-sm font-semibold ${
                      renewalSource === 'pin'
                        ? 'border-primary-600 bg-primary-600 text-white'
                        : 'border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    كرت شحن PIN
                  </button>
                </div>

                {renewalSource === 'pin' ? (
                  <div className="space-y-3">
                    {!pinPricing && (
                      <p className="text-sm text-amber-700 dark:text-amber-300">لم يُحفظ تسعير كروت الشحن بعد.</p>
                    )}
                    {unusedPinCards.length === 0 ? (
                      <p className="text-sm text-gray-500">لا توجد كروت غير مستخدمة.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {unusedPinCards.map((card) => (
                          <button
                            key={card.id}
                            type="button"
                            onClick={() => {
                              const sale = pinPricing?.subscriberCost ?? 0;
                              setRenewalAmountFullyReceived(true);
                              setRenewalData((prev) => ({
                                ...prev,
                                pinCardId: card.id,
                                newProfileId: '',
                                ...applyRenewalAmountsForProfile(sale, false, true),
                              }));
                              resetRenewalLaterStepChoices();
                            }}
                            className={`rounded-xl border-2 px-4 py-3 text-right ${
                              renewalData.pinCardId === card.id
                                ? 'border-primary-600 bg-primary-50 dark:bg-primary-900/20'
                                : 'border-gray-200 dark:border-gray-600'
                            }`}
                          >
                            <span className="block font-mono font-bold text-gray-900 dark:text-white">{card.pin}</span>
                            <span className="block text-xs text-gray-500 mt-1">
                              {card.series} — SN {card.serialNumber}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                <>
                <div className={customProfilesForRenewal.length > 0 ? 'grid grid-cols-1 md:grid-cols-2 gap-4' : ''}>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      {customProfilesForRenewal.length > 0 ? 'الباقة الاعتيادية' : 'الباقة الجديدة *'}
                    </label>
                    <select
                      value={isRenewalProfileCustom ? '' : renewalData.newProfileId}
                      onChange={(e) => handleRenewalProfileSelect(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                    >
                      <option value="">
                        {customProfilesForRenewal.length > 0 ? 'اختر باقة اعتيادية' : 'اختر الباقة'}
                      </option>
                      {normalProfilesForRenewal.map((profile) => (
                        <option key={profile.id} value={profile.id}>
                          {formatRenewalProfileOptionLabel(profile, formatNumber)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {customProfilesForRenewal.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-red-600 dark:text-red-400 mb-2">
                        الباقة المخصصة *
                      </label>
                      <select
                        value={isRenewalProfileCustom ? renewalData.newProfileId : ''}
                        onChange={(e) => handleRenewalProfileSelect(e.target.value)}
                        className="w-full px-3 py-2 border border-red-300 dark:border-red-700 rounded-md shadow-sm focus:outline-none focus:ring-red-500 focus:border-red-500 dark:bg-gray-700 dark:text-white"
                      >
                        <option value="">اختر باقة مخصصة</option>
                        {customProfilesForRenewal.map((profile) => (
                          <option key={profile.id} value={profile.id}>
                            {formatRenewalProfileOptionLabel(profile, formatNumber)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {renewalData.newProfileId && (
                  <div className="flex items-start justify-end pt-1">
                    <div className="group relative inline-flex">
                      <button
                        type="button"
                        className="rounded-full p-1.5 text-blue-600 outline-none ring-offset-2 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-500 dark:text-blue-400 dark:hover:bg-blue-900/30 dark:ring-offset-gray-900"
                        aria-label="معلومات التجديد والتفعيل"
                      >
                        <Info className="h-5 w-5 shrink-0" aria-hidden />
                      </button>
                      <div
                        role="tooltip"
                        className="pointer-events-none invisible absolute bottom-full left-1/2 z-50 mb-2 w-[min(18rem,calc(100vw-2rem))] -translate-x-1/2 rounded-md border border-gray-200 bg-white p-3 text-start text-xs leading-relaxed text-gray-700 opacity-0 shadow-lg transition-opacity duration-150 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200"
                      >
                        {(() => {
                          const p = renewalInfo.availableProfiles?.find((pr) => pr.id === renewalData.newProfileId);
                          const period = p?.renewalPeriod || 30;
                          const isExt = p?.packageType === ProfilePackageType.Extension;
                          return (
                            <div className="space-y-1.5">
                              <p>
                                <strong>فترة التجديد:</strong> {period} يوم
                              </p>
                              <p>
                                <strong>نوع التفعيل:</strong> {isExt ? 'تمديد' : 'اشتراك'}
                              </p>
                              <p>
                                <strong>تاريخ الانتهاء الجديد:</strong> سيتم إضافة فترة التجديد إلى تاريخ انتهاء المشترك الحالي
                              </p>
                            </div>
                          );
                        })()}
                      </div>
                    </div>
                  </div>
                )}

                {isRenewalExtensionProfile && renewalData.newProfileId && (
                  <p className="text-sm text-amber-700 dark:text-amber-300 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3">
                    باقة تمديد — سيتم تخطي مرحلتي نوع التفعيل ونوع الدفع والانتقال مباشرة إلى مرحلة التفعيل.
                  </p>
                )}
                </>
                )}
              </div>
              )}

              {renewalModalStep === 2 && !renewalSkipsActivationTypeStep && (renewalData.newProfileId || renewalData.pinCardId) && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">المرحلة 2 — نوع التفعيل</h3>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    طريقة التفعيل *
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => handleActivationChannelChange(RenewalActivationChannel.Normal)}
                      className={`rounded-xl border-2 px-4 py-4 text-sm font-semibold transition-all duration-200 ${
                        renewalActivationChannel === RenewalActivationChannel.Normal
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-lg shadow-indigo-500/30'
                          : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-indigo-300 dark:hover:border-indigo-500'
                      }`}
                    >
                      اعتيادي
                    </button>
                    <button
                      type="button"
                      onClick={() => handleActivationChannelChange(RenewalActivationChannel.CustomerWallet)}
                      className={`rounded-xl border-2 px-4 py-4 text-sm font-semibold transition-all duration-200 ${
                        isRenewalCustomerWalletChannel
                          ? 'border-indigo-600 bg-indigo-600 text-white shadow-lg shadow-indigo-500/30'
                          : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-indigo-300 dark:hover:border-indigo-500'
                      }`}
                    >
                      محفظة الزبون
                    </button>
                  </div>
                </div>
                {isRenewalCustomerWalletChannel && (
                  <p className="text-sm text-blue-700 dark:text-blue-300 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/30 px-4 py-3">
                    محفظة الزبون — سيتم تخطي مرحلة نوع الدفع والانتقال إلى مرحلة التفعيل.
                  </p>
                )}
              </div>
              )}

              {renewalModalStep === 3 && !renewalSkipsPaymentStep && (renewalData.newProfileId || renewalData.pinCardId) && (
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-gray-900 dark:text-white">المرحلة 3 — نوع الدفع</h3>
                {(() => {
                  const isDeferredPayment =
                    renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
                  return (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                        طريقة الدفع *
                      </label>
                      <div className="grid grid-cols-3 gap-3">
                        <button
                          type="button"
                          onClick={() => applyImmediateActivationPayment(ActivationPaymentMethod.Cash)}
                          className={`rounded-xl border-2 px-3 py-4 text-sm font-semibold transition-all duration-200 ${
                            (renewalData.activationPaymentMethod ?? ActivationPaymentMethod.Cash) ===
                              ActivationPaymentMethod.Cash && !isDeferredPayment
                              ? 'border-purple-600 bg-purple-600 text-white shadow-lg shadow-purple-500/30'
                              : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-purple-300 dark:hover:border-purple-500'
                          }`}
                        >
                          كاش
                        </button>
                        <button
                          type="button"
                          onClick={() => applyImmediateActivationPayment(ActivationPaymentMethod.Master)}
                          className={`rounded-xl border-2 px-3 py-4 text-sm font-semibold transition-all duration-200 ${
                            renewalData.activationPaymentMethod === ActivationPaymentMethod.Master
                              ? 'border-purple-600 bg-purple-600 text-white shadow-lg shadow-purple-500/30'
                              : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-purple-300 dark:hover:border-purple-500'
                          }`}
                        >
                          ماستر
                        </button>
                        <button
                          type="button"
                          onClick={applyDeferredActivationPayment}
                          className={`rounded-xl border-2 px-3 py-4 text-sm font-semibold transition-all duration-200 ${
                            isDeferredPayment
                              ? 'border-purple-600 bg-purple-600 text-white shadow-lg shadow-purple-500/30'
                              : 'border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:border-purple-300 dark:hover:border-purple-500'
                          }`}
                        >
                          آجل
                        </button>
                      </div>
                      {renewalData.activationPaymentMethod === ActivationPaymentMethod.Master && (
                        <div className="mt-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
                          <label className="block text-sm font-medium text-gray-800 dark:text-gray-200">
                            صورة فاتورة الماستر *
                          </label>
                          <div className="flex flex-wrap items-center gap-3">
                            <label className={`inline-flex items-center gap-2 px-3 py-2 rounded-md text-sm font-medium cursor-pointer transition-colors ${
                              masterInvoiceUploading
                                ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                                : 'bg-primary-600 hover:bg-primary-700 text-white'
                            }`}>
                              <Upload className="h-4 w-4" />
                              {masterInvoiceUploading ? 'جاري الرفع...' : 'رفع الصورة'}
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                className="hidden"
                                disabled={masterInvoiceUploading}
                                onChange={(e) => {
                                  const file = e.target.files?.[0] ?? null;
                                  void handleMasterInvoiceUpload(file);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                            {renewalData.masterInvoiceImageUrl ? (
                              <span className="text-sm text-green-700 dark:text-green-400 truncate max-w-[16rem]">
                                ✓ {masterInvoiceFileName || 'تم الرفع'}
                              </span>
                            ) : (
                              <span className="text-sm text-gray-500 dark:text-gray-400">
                                ارفع الفاتورة ثم أكمل التفعيل
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              )}

              {renewalModalStep === 4 && (
              <div className="space-y-6">
              <h3 className="text-base font-semibold text-gray-900 dark:text-white">المرحلة 4 — تفعيل</h3>
              <div className="rounded-lg border border-primary-200 dark:border-primary-800 bg-primary-50/60 dark:bg-primary-950/20 px-4 py-3 text-sm space-y-1">
                <p className="font-semibold text-gray-900 dark:text-white">ملخص الاختيارات</p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">{renewalData.pinCardId ? 'PIN:' : 'الباقة:'}</span>{' '}
                  {renewalData.pinCardId ? (selectedPinCard?.pin ?? '—') : (selectedRenewalProfile?.name ?? '—')}
                </p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">نوع التفعيل:</span>{' '}
                  {isRenewalExtensionProfile
                    ? 'تمديد (اعتيادي)'
                    : isRenewalCustomerWalletChannel
                      ? 'محفظة الزبون'
                      : 'اعتيادي'}
                </p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">نوع الدفع:</span>{' '}
                  {isRenewalExtensionProfile
                    ? 'كاش'
                    : isRenewalCustomerWalletChannel
                      ? 'محفظة زبون'
                      : renewalData.activationPaymentMethod === ActivationPaymentMethod.Master
                        ? 'ماستر'
                        : renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred
                          ? 'آجل'
                          : 'كاش'}
                </p>
                {renewalData.activationPaymentMethod === ActivationPaymentMethod.Master && (
                  <p className={renewalData.masterInvoiceImageUrl ? 'text-green-700 dark:text-green-400' : 'text-amber-700 dark:text-amber-300'}>
                    فاتورة الماستر: {renewalData.masterInvoiceImageUrl ? 'تم الرفع' : 'مطلوب رفع الصورة من مرحلة نوع الدفع'}
                  </p>
                )}
                {ftthDirectPanelActivate && isRenewalSubscriberFtth && (
                  <p className="text-blue-700 dark:text-blue-300">
                    بعد التأكيد سيتم التفعيل مباشرة على لوحة FTTH.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {ftthCompareSyncContext && (
                  <div className="md:col-span-2 space-y-3">
                    {ftthCompareSyncContext.isNewSubscriber && (
                      <div className="rounded-lg border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
                        مشترك جديد — سيتم إضافته للنظام عند إتمام المزامنة بتواريخ FTTH المحددة أدناه.
                      </div>
                    )}
                    {ftthSyncPeriods.length > 1 ? (
                      <div className="space-y-3">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">
                          فترات التفعيل ({ftthSyncPeriods.length} فواتير منفصلة)
                        </p>
                        {ftthSyncPeriods.map((period, periodIndex) => {
                          const isDeferredPayment =
                            renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
                          const isCustomerWalletChannel =
                            (renewalData.activationChannel ?? RenewalActivationChannel.Normal) ===
                            RenewalActivationChannel.CustomerWallet;
                          const subscriptionFullyPaid = period.subscriptionFullyPaid !== false;
                          const periodSalePrice = renewalSubscriptionPrice;
                          return (
                          <div
                            key={`${period.label}-${periodIndex}`}
                            className="rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 p-4 space-y-4"
                          >
                            <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                              {period.label} — فاتورة منفصلة
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                تاريخ التفعيل
                              </label>
                              <input
                                type="date"
                                value={period.renewalDate ?? ''}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setFtthSyncPeriods((prev) =>
                                    prev.map((p, i) => (i === periodIndex ? { ...p, renewalDate: value } : p)),
                                  );
                                }}
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                تاريخ الانتهاء
                              </label>
                              <input
                                type="date"
                                value={period.newExpirationDate ?? ''}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setFtthSyncPeriods((prev) =>
                                    prev.map((p, i) => (i === periodIndex ? { ...p, newExpirationDate: value } : p)),
                                  );
                                }}
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                              />
                            </div>
                            </div>

                            {!isCustomerWalletChannel && !isDeferredPayment && renewalData.newProfileId && (
                              <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 p-3 space-y-3">
                                <div className="flex items-center justify-between gap-4">
                                  <div>
                                    <p className="text-sm font-medium text-gray-900 dark:text-white">
                                      واصل الاشتراك
                                      <span className="text-xs text-gray-500 dark:text-gray-400 ms-2 tabular-nums">
                                        ({formatNumber(periodSalePrice, { suffix: ' د.ع' })})
                                      </span>
                                    </p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                      {subscriptionFullyPaid ? 'واصل — يُحفظ في الحسابات' : 'غير واصل — يُسجَّل دين اشتراك'}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={subscriptionFullyPaid}
                                    aria-label={`واصل اشتراك ${period.label}`}
                                    onClick={() => {
                                      const nextFullyPaid = !subscriptionFullyPaid;
                                      setFtthSyncPeriods((prev) =>
                                        prev.map((p, i) => {
                                          if (i !== periodIndex) return p;
                                          const amountPaid = nextFullyPaid ? periodSalePrice : 0;
                                          const remaining = nextFullyPaid ? 0 : periodSalePrice;
                                          return {
                                            ...p,
                                            subscriptionFullyPaid: nextFullyPaid,
                                            amountPaid,
                                            remainingAmount: remaining,
                                            debtDescription: remaining > 0
                                              ? `الباقي من المبلغ: ${formatNumber(remaining, { suffix: ' د.ع' })}`
                                              : '',
                                          };
                                        }),
                                      );
                                    }}
                                    className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                      subscriptionFullyPaid ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                                    }`}
                                  >
                                    <span
                                      aria-hidden
                                      className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                        subscriptionFullyPaid ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                      }`}
                                    />
                                  </button>
                                </div>
                                {!subscriptionFullyPaid && (
                                  <div>
                                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                      المبلغ الواصل (د.ع)
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      value={period.amountPaid ?? 0}
                                      onChange={(e) => {
                                        const amountPaid = Math.max(0, Number(e.target.value) || 0);
                                        const remaining = Math.max(0, periodSalePrice - amountPaid);
                                        setFtthSyncPeriods((prev) =>
                                          prev.map((p, i) =>
                                            i === periodIndex
                                              ? {
                                                  ...p,
                                                  amountPaid,
                                                  remainingAmount: remaining,
                                                  debtDescription: remaining > 0
                                                    ? `الباقي من المبلغ: ${formatNumber(remaining, { suffix: ' د.ع' })}`
                                                    : '',
                                                }
                                              : p,
                                          ),
                                        );
                                      }}
                                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                                    />
                                  </div>
                                )}
                              </div>
                            )}

                            {activationServiceFeesList.length > 0 && (
                              <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 p-3 space-y-2">
                                <p className="text-sm font-medium text-gray-900 dark:text-white">أجور الخدمة — {period.label}</p>
                                {isDeferredPayment && (
                                  <p className="text-xs text-amber-700 dark:text-amber-300">
                                    طريقة الدفع آجل — تُسجَّل أجور هذا الشهر كدين على المشترك
                                  </p>
                                )}
                                {activationServiceFeesList.map((fee) => {
                                  const isEnabled = period.serviceFeesEnabled?.[fee.id] !== false;
                                  const feeFullyPaid = period.serviceFeesFullyPaid?.[fee.id] !== false;
                                  const feePrice = fee.price ?? 0;
                                  return (
                                    <div
                                      key={`${periodIndex}-${fee.id}`}
                                      className="rounded-lg border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 px-3 py-2.5 space-y-2"
                                    >
                                      <div className="flex items-center justify-between gap-4">
                                        <div className="min-w-0 flex-1">
                                          <p className="text-sm font-medium text-gray-900 dark:text-white">{fee.name}</p>
                                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                                            {formatNumber(feePrice, { suffix: ' د.ع' })}
                                            {isEnabled
                                              ? feeFullyPaid
                                                ? ' — مفعّل (واصل)'
                                                : ' — مفعّل (دين)'
                                              : ' — غير مفعّل'}
                                          </p>
                                        </div>
                                        <button
                                          type="button"
                                          role="switch"
                                          aria-checked={isEnabled}
                                          aria-label={`تفعيل ${fee.name} — ${period.label}`}
                                          onClick={() => {
                                            const nextEnabled = !isEnabled;
                                            setFtthSyncPeriods((prev) =>
                                              prev.map((p, i) => {
                                                if (i !== periodIndex) return p;
                                                const enabled = { ...(p.serviceFeesEnabled ?? {}) };
                                                const fullyPaid = { ...(p.serviceFeesFullyPaid ?? {}) };
                                                enabled[fee.id] = nextEnabled;
                                                if (nextEnabled && fullyPaid[fee.id] === undefined) {
                                                  fullyPaid[fee.id] = true;
                                                }
                                                return { ...p, serviceFeesEnabled: enabled, serviceFeesFullyPaid: fullyPaid };
                                              }),
                                            );
                                          }}
                                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                            isEnabled ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                                          }`}
                                        >
                                          <span
                                            aria-hidden
                                            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                              isEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                            }`}
                                          />
                                        </button>
                                      </div>
                                      {isEnabled && !isCustomerWalletChannel && (
                                        <div className="flex items-center justify-between gap-4">
                                          <p className="text-xs text-gray-500 dark:text-gray-400">
                                            {feeFullyPaid ? 'واصل — يُحفظ في الحسابات' : 'غير واصل — دين أجور على المشترك'}
                                          </p>
                                          <button
                                            type="button"
                                            role="switch"
                                            aria-checked={feeFullyPaid}
                                            aria-label={`واصل ${fee.name} — ${period.label}`}
                                            onClick={() => {
                                              setFtthSyncPeriods((prev) =>
                                                prev.map((p, i) => {
                                                  if (i !== periodIndex) return p;
                                                  const fullyPaid = { ...(p.serviceFeesFullyPaid ?? {}) };
                                                  fullyPaid[fee.id] = !feeFullyPaid;
                                                  return { ...p, serviceFeesFullyPaid: fullyPaid };
                                                }),
                                              );
                                            }}
                                            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                              feeFullyPaid ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                                            }`}
                                          >
                                            <span
                                              aria-hidden
                                              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                                feeFullyPaid ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                              }`}
                                            />
                                          </button>
                                        </div>
                                      )}
                                      {isEnabled && isCustomerWalletChannel && !feeFullyPaid && (
                                        <p className="text-xs text-amber-700 dark:text-amber-300">
                                          غير واصل — يُحفظ كدين أجور على المشترك
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          );
                        })}
                        {renewalData.newProfileId && (
                          <div className="rounded-lg border border-primary-200 dark:border-primary-800 bg-primary-50/80 dark:bg-primary-950/30 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-base font-bold">
                            <span className="text-gray-900 dark:text-white">إجمالي الفواتير ({ftthSyncPeriods.length})</span>
                            <span className="text-primary-700 dark:text-primary-300 tabular-nums">
                              {formatNumber(renewalInvoiceTotalWithServiceFees, { suffix: ' د.ع' })}
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 p-4">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            تاريخ التفعيل (FTTH)
                          </label>
                          <input
                            type="date"
                            value={ftthSyncPeriods[0]?.renewalDate ?? renewalData.renewalDate ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setFtthSyncPeriods([
                                createFtthSyncPeriodDraft(
                                  'الفترة 1',
                                  value,
                                  ftthSyncPeriods[0]?.newExpirationDate,
                                ),
                              ]);
                              setRenewalData((prev) => ({ ...prev, renewalDate: value }));
                            }}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            تاريخ الانتهاء (FTTH)
                          </label>
                          <input
                            type="date"
                            value={ftthSyncPeriods[0]?.newExpirationDate ?? renewalData.newExpirationDate ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setFtthSyncPeriods([
                                createFtthSyncPeriodDraft(
                                  'الفترة 1',
                                  ftthSyncPeriods[0]?.renewalDate,
                                  value,
                                ),
                              ]);
                              setRenewalData((prev) => ({ ...prev, newExpirationDate: value }));
                            }}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                          />
                        </div>
                      </div>
                    )}
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      تُحفظ سجلات التفعيل والحسابات بتاريخ التفعيل المحدد (وليس تاريخ اليوم).
                    </p>
                  </div>
                )}

                {(() => {
                  const selectedProfile = renewalInfo.availableProfiles?.find(
                    (p) => p.id === renewalData.newProfileId
                  );
                  const isExtension = selectedProfile?.packageType === ProfilePackageType.Extension;
                  const isCustomerWalletChannel =
                    (renewalData.activationChannel ?? RenewalActivationChannel.Normal) ===
                    RenewalActivationChannel.CustomerWallet;
                  const isDeferredPayment =
                    renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
                  if (isExtension || !renewalData.newProfileId || isCustomerWalletChannel || isDeferredPayment || ftthMultiPeriodBilling)
                    return null;
                  return (
                    <>
                      <div className="md:col-span-2 flex items-center justify-between gap-4 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">واصل</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {renewalAmountFullyReceived
                              ? 'المبلغ كامل — لا حاجة لإدخال المبلغ الواصل'
                              : 'غير واصل — أدخل المبلغ الواصل أدناه'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={renewalAmountFullyReceived}
                          aria-label="واصل"
                          onClick={() => handleRenewalFullyPaidToggle(!renewalAmountFullyReceived)}
                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                            renewalAmountFullyReceived ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                          }`}
                        >
                          <span
                            aria-hidden
                            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              renewalAmountFullyReceived ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      {!renewalAmountFullyReceived && (
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            المبلغ الواصل (د.ع)
                          </label>
                          <input
                            type="number"
                            name="amountPaid"
                            value={renewalData.amountPaid}
                            onChange={handleRenewalInputChange}
                            min="0"
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                          />
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>

              {(() => {
                const selectedProfileForDebt = renewalInfo?.availableProfiles?.find(
                  (p) => p.id === renewalData.newProfileId
                );
                const isExtensionForDebt =
                  selectedProfileForDebt?.packageType === ProfilePackageType.Extension;
                const isDeferredPayment =
                  renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
                const isCustomerWalletChannel =
                  (renewalData.activationChannel ?? RenewalActivationChannel.Normal) ===
                  RenewalActivationChannel.CustomerWallet;
                const hasSubscriptionDebt =
                  !isExtensionForDebt &&
                  !isCustomerWalletChannel &&
                  !isDeferredPayment &&
                  !renewalAmountFullyReceived &&
                  (renewalData.remainingAmount || 0) > 0;
                const hasDeferredSubscriptionDebt =
                  !isExtensionForDebt && isDeferredPayment && (renewalData.remainingAmount || 0) > 0;
                const hasServiceFeesDebt =
                  !isExtensionForDebt &&
                  ((isDeferredPayment && enabledActivationServiceFees.length > 0) ||
                    hasActivationServiceFeesDebt);
                const showDebtSection =
                  hasSubscriptionDebt || hasDeferredSubscriptionDebt || hasServiceFeesDebt;
                if (!renewalData.newProfileId || !showDebtSection || ftthMultiPeriodBilling) {
                  return null;
                }
                return (
                  <>
                    {(hasSubscriptionDebt || hasDeferredSubscriptionDebt) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            مبلغ الدين (د.ع) <span className="text-xs text-gray-500">(محسوب تلقائياً)</span>
                          </label>
                          <input
                            type="number"
                            name="remainingAmount"
                            value={renewalData.remainingAmount || 0}
                            onChange={handleRenewalInputChange}
                            min="0"
                            readOnly
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-gray-50 dark:bg-gray-800 cursor-not-allowed dark:text-gray-300"
                            placeholder="مبلغ الدين"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                            ملاحظات الدين
                          </label>
                          <input
                            type="text"
                            name="debtDescription"
                            value={renewalData.debtDescription || ''}
                            onChange={handleRenewalInputChange}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white"
                            placeholder="ملاحظات الدين"
                          />
                        </div>
                      </div>
                    )}
                    {hasServiceFeesDebt && (
                      <p className="text-sm text-amber-700 dark:text-amber-300">
                        دين أجور الخدمة:{' '}
                        <span className="font-semibold tabular-nums">
                          {formatNumber(
                            isDeferredPayment ? activationServiceFeesTotal : activationServiceFeesDebtTotal,
                            { suffix: ' د.ع' }
                          )}
                        </span>
                      </p>
                    )}
                  </>
                );
              })()}

              {/* أجور الخدمة */}
              {activationServiceFeesList.length > 0 && !ftthMultiPeriodBilling && (
                <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-gray-900 dark:text-white">أجور الخدمة</h3>
                  <div className="space-y-2">
                    {activationServiceFeesList.map((fee) => {
                      const isDeferredFee =
                        renewalData.activationPaymentMethod === ActivationPaymentMethod.Deferred;
                      const isCustomerWalletChannel =
                        (renewalData.activationChannel ?? RenewalActivationChannel.Normal) ===
                        RenewalActivationChannel.CustomerWallet;
                      const isEnabled = activationServiceFeesEnabled[fee.id] !== false;
                      const feeFullyPaid = isActivationServiceFeeFullyPaid(fee.id);
                      const feePrice = fee.price ?? 0;
                      return (
                        <div
                          key={fee.id}
                          className="rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 px-4 py-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-gray-900 dark:text-white">{fee.name}</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                                {formatNumber(feePrice, { suffix: ' د.ع' })}
                                {isEnabled
                                  ? isDeferredFee
                                    ? ' — مفعّل (دين — آجل)'
                                    : feeFullyPaid
                                      ? ' — مفعّل (واصل)'
                                      : ' — مفعّل (دين)'
                                  : ' — غير مفعّل'}
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={isEnabled}
                              aria-label={`تفعيل ${fee.name}`}
                              onClick={() => {
                                const nextEnabled = !isEnabled;
                                setActivationServiceFeesEnabled((prev) => ({
                                  ...prev,
                                  [fee.id]: nextEnabled,
                                }));
                                if (nextEnabled) {
                                  setActivationServiceFeesFullyPaid((prev) => ({
                                    ...prev,
                                    [fee.id]: prev[fee.id] ?? true,
                                  }));
                                }
                              }}
                              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                isEnabled ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                              }`}
                            >
                              <span
                                aria-hidden
                                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  isEnabled ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                          {isEnabled && isDeferredFee && (
                            <p className="text-xs text-amber-700 dark:text-amber-300 px-1">
                              طريقة الدفع آجل — يُسجَّل هذا الأجر كدين على المشترك
                            </p>
                          )}
                          {isEnabled && !isDeferredFee && (
                            <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 px-3 py-2.5">
                              <div>
                                <p className="text-sm font-medium text-gray-900 dark:text-white">حالة الأجر</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                  {feeFullyPaid
                                    ? 'واصل — يُحفظ في الحسابات'
                                    : isCustomerWalletChannel
                                      ? 'غير واصل — دين أجور على المشترك'
                                      : 'غير واصل — يُسجَّل كدين على المشترك'}
                                </p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={feeFullyPaid}
                                aria-label={`واصل ${fee.name}`}
                                onClick={() => {
                                  setActivationServiceFeesFullyPaid((prev) => ({
                                    ...prev,
                                    [fee.id]: !feeFullyPaid,
                                  }));
                                }}
                                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                  feeFullyPaid ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                                }`}
                              >
                                <span
                                  aria-hidden
                                  className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                    feeFullyPaid ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                  }`}
                                />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {enabledActivationServiceFees.length > 0 && (
                    <div className="rounded-lg border border-primary-200 dark:border-primary-800 bg-primary-50/80 dark:bg-primary-950/30 px-4 py-3 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-gray-600 dark:text-gray-400">سعر الاشتراك:</span>
                        <span className="font-medium tabular-nums">
                          {formatNumber(renewalSubscriptionPrice, { suffix: ' د.ع' })}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <span className="text-gray-600 dark:text-gray-400">مجموع أجور الخدمة:</span>
                        <span className="font-medium tabular-nums text-gray-900 dark:text-white">
                          {formatNumber(activationServiceFeesTotal, { suffix: ' د.ع' })}
                        </span>
                      </div>
                      {(renewalData.activationChannel ?? RenewalActivationChannel.Normal) ===
                        RenewalActivationChannel.CustomerWallet &&
                        activationServiceFeesDebtTotal > 0 && (
                        <p className="text-xs text-amber-700 dark:text-amber-300">
                          دين أجور غير واصل:{' '}
                          <span className="font-semibold tabular-nums">
                            {formatNumber(activationServiceFeesDebtTotal, { suffix: ' د.ع' })}
                          </span>
                          {' '}— يُحفظ كدين على المشترك
                        </p>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-base font-bold pt-2 mt-1 border-t border-primary-200/70 dark:border-primary-800/70">
                        <span className="text-gray-900 dark:text-white">إجمالي الفاتورة:</span>
                        <span className="text-primary-700 dark:text-primary-300 tabular-nums">
                          {formatNumber(renewalInvoiceTotalWithServiceFees, { suffix: ' د.ع' })}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              </div>
              )}

              {/* Form Actions */}
              <div className="flex items-center justify-between gap-3 pt-6 border-t border-gray-200 dark:border-gray-700">
                <div>
                  {renewalModalStep > 1 && (
                    <button
                      type="button"
                      onClick={handleRenewalModalBack}
                      className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
                    >
                      السابق
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-3">
                <button
                  type="button"
                    onClick={() => { setSelectedSubscriberForRenewal(null); setShowRenewalModal(false); setRenewalViaSasTab(false); setFtthDirectPanelMode(false); setPendingConfirmUsesFtthPanel(false); setRenewalAmountFullyReceived(true); }}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
                >
                  إلغاء
                </button>
                {renewalModalStep < 4 ? (
                  <button
                    type="button"
                    onClick={handleRenewalModalNext}
                    disabled={!canProceedRenewalModalStep()}
                    className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    التالي
                  </button>
                ) : (
                <button
                  type="submit"
                  disabled={createRenewalMutation.isPending || ftthSyncSubmitting}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {(createRenewalMutation.isPending || ftthSyncSubmitting) ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      <span>جاري التفعيل...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                        <span>{renewalViaSasTab ? 'تم التفعيل' : 'تفعيل المشترك'}</span>
                    </>
                  )}
                </button>
                )}
                </div>
              </div>
            </form>
            )}
          </div>
        </div>
      )}

      {/* تأكيد التفعيل */}
      {showRenewalConfirmModal && pendingRenewalSubmit && (
        <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-[60]">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">تأكيد التفعيل</h2>
              <button
                type="button"
                onClick={() => {
                  setShowRenewalConfirmModal(false);
                  setPendingRenewalSubmit(null);
                  setPendingConfirmUsesFtthPanel(false);
                }}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
              >
                <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-sm font-medium text-gray-900 dark:text-white">هل أنت متأكد من تنفيذ التفعيل؟</p>

              <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-900/40 p-4 space-y-2 text-sm">
                <p>
                  <span className="text-gray-500 dark:text-gray-400">المشترك:</span>{' '}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {renewalInfo?.subscriberName || selectedSubscriber?.fullName || '—'}
                  </span>
                </p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">{pendingRenewalSubmit.pinCardId ? 'PIN:' : 'الباقة:'}</span>{' '}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {pendingRenewalSubmit.pinCardId ? (selectedPinCard?.pin ?? '—') : (selectedRenewalProfile?.name ?? '—')}
                  </span>
                </p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">نوع التفعيل:</span>{' '}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {isRenewalExtensionProfile
                      ? 'تمديد (اعتيادي)'
                      : isRenewalCustomerWalletChannel
                        ? 'محفظة الزبون'
                        : 'اعتيادي'}
                  </span>
                </p>
                <p>
                  <span className="text-gray-500 dark:text-gray-400">نوع الدفع:</span>{' '}
                  <span className="font-medium text-gray-900 dark:text-white">
                    {isRenewalExtensionProfile
                      ? 'كاش'
                      : isRenewalCustomerWalletChannel
                        ? 'محفظة زبون'
                        : pendingRenewalSubmit.activationPaymentMethod === ActivationPaymentMethod.Master
                          ? 'ماستر'
                          : pendingRenewalSubmit.activationPaymentMethod === ActivationPaymentMethod.Deferred
                            ? 'آجل'
                            : 'كاش'}
                  </span>
                </p>
                {pendingRenewalSubmit.activationPaymentMethod === ActivationPaymentMethod.Master && (
                  <p>
                    <span className="text-gray-500 dark:text-gray-400">فاتورة الماستر:</span>{' '}
                    <span className="font-medium text-green-700 dark:text-green-400">
                      {pendingRenewalSubmit.masterInvoiceImageUrl ? 'تم الرفع' : 'غير مرفوعة'}
                    </span>
                  </p>
                )}
                {pendingConfirmUsesFtthPanel && (
                  <p className="text-xs text-blue-700 dark:text-blue-300 pt-1">
                    سيتم التفعيل مباشرة على لوحة FTTH بعد التأكيد.
                  </p>
                )}
                {!isRenewalExtensionProfile && (
                  <>
                    <p>
                      <span className="text-gray-500 dark:text-gray-400">سعر الاشتراك:</span>{' '}
                      <span className="font-medium tabular-nums text-gray-900 dark:text-white">
                        {formatNumber(renewalSubscriptionPrice, { suffix: ' د.ع' })}
                      </span>
                    </p>
                    {!isRenewalCustomerWalletChannel &&
                      pendingRenewalSubmit.activationPaymentMethod !== ActivationPaymentMethod.Deferred && (
                      <p>
                        <span className="text-gray-500 dark:text-gray-400">حالة الواصل:</span>{' '}
                        <span className="font-medium text-gray-900 dark:text-white">
                          {renewalAmountFullyReceived
                            ? 'واصل — المبلغ كامل'
                            : `غير واصل — ${formatNumber(pendingRenewalSubmit.amountPaid ?? 0, { suffix: ' د.ع' })}`}
                        </span>
                      </p>
                    )}
                    {(pendingRenewalSubmit.remainingAmount ?? 0) > 0 && (
                      <p>
                        <span className="text-gray-500 dark:text-gray-400">دين الاشتراك:</span>{' '}
                        <span className="font-medium tabular-nums text-amber-700 dark:text-amber-300">
                          {formatNumber(pendingRenewalSubmit.remainingAmount ?? 0, { suffix: ' د.ع' })}
                        </span>
                      </p>
                    )}
                    {enabledActivationServiceFees.length > 0 && (
                      <p>
                        <span className="text-gray-500 dark:text-gray-400">أجور الخدمة:</span>{' '}
                        <span className="font-medium tabular-nums text-gray-900 dark:text-white">
                          {formatNumber(activationServiceFeesTotal, { suffix: ' د.ع' })}
                        </span>
                      </p>
                    )}
                    <p>
                      <span className="text-gray-500 dark:text-gray-400">إجمالي الفاتورة:</span>{' '}
                      <span className="font-bold tabular-nums text-primary-700 dark:text-primary-300">
                        {formatNumber(renewalInvoiceTotalWithServiceFees, { suffix: ' د.ع' })}
                      </span>
                    </p>
                  </>
                )}
                {ftthCompareSyncContext && ftthSyncPeriods.length > 0 && (
                  <div className="pt-2 border-t border-gray-200 dark:border-gray-600 space-y-1">
                    <p className="font-medium text-gray-800 dark:text-gray-200">فترات FTTH:</p>
                    {ftthSyncPeriods.map((period, idx) => (
                      <p key={`${period.label}-${idx}`} className="text-xs text-gray-600 dark:text-gray-400">
                        {period.label}: {period.renewalDate || '—'} → {period.newExpirationDate || '—'}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 p-5 border-t border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={() => {
                  setShowRenewalConfirmModal(false);
                  setPendingRenewalSubmit(null);
                  setPendingConfirmUsesFtthPanel(false);
                }}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
              >
                لا
              </button>
              <button
                type="button"
                onClick={() => void handleRenewalConfirmSubmit()}
                disabled={createRenewalMutation.isPending || ftthSyncSubmitting || ftthPanelActivating || masterInvoiceUploading}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {(createRenewalMutation.isPending || ftthSyncSubmitting || ftthPanelActivating) ? 'جاري التفعيل...' : 'نعم، تأكيد'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Receipt Modal */}
      {showReceiptModal && lastReceipt && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-md mx-4">
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                فاتورة التفعيل
              </h2>
              <button
                onClick={() => setShowReceiptModal(false)}
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-md transition-colors"
              >
                <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Receipt Header */}
              <div className="text-center border-b border-gray-200 dark:border-gray-700 pb-4">
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  {(() => {
                    console.log('Modal displaying receiptNumber:', lastReceipt.receiptNumber);
                    console.log('Modal lastReceipt object:', lastReceipt);
                    return lastReceipt.receiptNumber;
                  })()}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formatDate(lastReceipt.renewalDate)} - {new Date(lastReceipt.renewalDate).toLocaleTimeString(locale)}
                </p>
              </div>

              {/* Subscriber Info */}
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">المشترك:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{lastReceipt.subscriberName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">رقم الهاتف:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{lastReceipt.subscriberPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">الباقة:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{lastReceipt.newProfileName}</span>
                </div>
              </div>

              {/* Pricing Details */}
              <div className="bg-gray-50 dark:bg-gray-700 rounded-lg p-4 space-y-2">
                {(lastReceipt.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">الخصم:</span>
                    <span className="text-red-600 dark:text-red-400">-{formatNumber(lastReceipt.discountAmount ?? 0, { suffix: ' د.ع' })} ({(lastReceipt.discountPercent ?? 0).toFixed(1)}%)</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-lg border-t border-gray-200 dark:border-gray-600 pt-2">
                  <span className="text-gray-900 dark:text-white">سعر الاشتراك:</span>
                  <span className="text-primary-600 dark:text-primary-400">{formatNumber(lastReceipt.finalPrice ?? 0, { suffix: ' د.ع' })}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">المبلغ الواصل:</span>
                  <span className="text-green-600 dark:text-green-400">{formatNumber(lastReceipt.amountPaid ?? 0, { suffix: ' د.ع' })}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">دين الاشتراك:</span>
                  <span className="text-red-600 dark:text-red-400">
                    {formatNumber(lastReceipt.remainingAmount ?? Math.max(0, (lastReceipt.finalPrice ?? 0) - (lastReceipt.amountPaid ?? 0)), { suffix: ' د.ع' })}
                  </span>
                </div>
                {((lastReceipt.serviceFeesPrice ?? 0) > 0
                  || (lastReceipt.serviceFeesAmountPaid ?? 0) > 0
                  || !!lastReceipt.serviceFeesName
                  || !!lastReceipt.serviceFeesId) && (
                  <>
                    <div className="border-t border-gray-200 dark:border-gray-600 pt-2 mt-2 space-y-2">
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">أجور الخدمة:</span>
                        <span className="font-medium text-gray-900 dark:text-white">{lastReceipt.serviceFeesName || 'أجور الخدمة'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">سعر الخدمة:</span>
                        <span className="text-primary-600 dark:text-primary-400">{formatNumber(lastReceipt.serviceFeesPrice ?? 0, { suffix: ' د.ع' })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">الواصل (خدمة):</span>
                        <span className="text-green-600 dark:text-green-400">{formatNumber(lastReceipt.serviceFeesAmountPaid ?? 0, { suffix: ' د.ع' })}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-600 dark:text-gray-400">دين أجور الخدمة:</span>
                        <span className="text-red-600 dark:text-red-400">{formatNumber(lastReceipt.serviceFeesRemainingAmount ?? 0, { suffix: ' د.ع' })}</span>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Renewal Details */}
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">تاريخ الانتهاء الجديد:</span>
                  <span className="font-medium text-gray-900 dark:text-white">{formatDate(lastReceipt.newExpirationDate)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">ملاحظات الدين:</span>
                  <span className="font-medium text-gray-900 dark:text-white">
                    {((lastReceipt.finalPrice ?? 0) - (lastReceipt.amountPaid ?? 0)) > 0
                      ? `الباقي من المبلغ: ${formatNumber((lastReceipt.finalPrice ?? 0) - (lastReceipt.amountPaid ?? 0), { suffix: ' د.ع' })}`
                      : 'لا يوجد دين'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600 dark:text-gray-400">حالة الدفع:</span>
                  <span className={`font-medium ${
                    lastReceipt.paymentStatus === 1 ? 'text-green-600 dark:text-green-400' :
                    lastReceipt.paymentStatus === 2 ? 'text-red-600 dark:text-red-400' :
                    'text-yellow-600 dark:text-yellow-400'
                  }`}>
                    {lastReceipt.paymentStatus === 1 ? 'مدفوع' :
                     lastReceipt.paymentStatus === 2 ? 'غير مدفوع' : 'معلق'}
                  </span>
                </div>
              </div>

              {lastReceipt.notes && (
                <div className="bg-blue-50 dark:bg-blue-900/20 rounded-lg p-3">
                  <p className="text-sm text-blue-800 dark:text-blue-200">
                    <span className="font-medium">ملاحظات:</span> {lastReceipt.notes}
                  </p>
                </div>
              )}

              {/* Actions */}
              {!hasWhatsAppSession && (
                <p className="text-sm text-amber-600 dark:text-amber-400 pt-2">لإرسال رسائل واتساب أضف معرف جلسة واتساب في الإعدادات.</p>
              )}
              <div className="flex items-center justify-end space-x-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  onClick={() => setShowReceiptModal(false)}
                  className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md transition-colors"
                >
                  إغلاق
                </button>
                <button
                  onClick={() => handleSendWhatsApp(lastReceipt)}
                  disabled={!hasWhatsAppSession || !lastReceipt.subscriberId}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>إرسال واتساب</span>
                </button>
                <button
                  onClick={() => handlePrintReceipt(lastReceipt)}
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md transition-colors"
                >
                  طباعة
                </button>
              </div>
            </div>
          </div>
        </div>
      )}


      {/* مودال جلب من SAS — معاينة ثم موافقة ثم مزامنة */}
      {showSasCredentialsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className={`bg-white dark:bg-gray-800 rounded-lg shadow-xl ${
            (sasSyncStep === 'sync_subscribers_list' || sasSyncStep === 'transactions_list')
              ? 'max-w-6xl w-full max-h-[90vh] flex flex-col'
              : 'max-w-md w-full'
          }`}>
            <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-gray-700">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                {sasSyncStep === 'form' && 'جلب قائمة المزامنة'}
                {sasSyncStep === 'failed' && 'فشل الجلب'}
                {sasSyncStep === 'sync_subscribers_loading' && 'جاري جلب القائمة…'}
                {sasSyncStep === 'sync_subscribers_list' && 'قائمة المزامنة'}
                {sasSyncStep === 'transactions_loading' && 'جاري جلب المعاملات…'}
                {sasSyncStep === 'transactions_list' && 'قائمة المعاملات'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowSasCredentialsModal(false);
                  setSasSyncStep('form');
                  setSyncSubscribersList(null);
                  setSyncTransactionsList(null);
                  setActivatedSubscriptionIds(new Set());
                  setSavedSubscriberRowIds(new Set());
                  setSasPreviewError('');
                  setUnpaidActivationRowId(null);
                  setUnpaidDebtAmountInput('');
                  setSelectedSyncResellerId(null);
                }}
                disabled={syncSubscribersMutation.isPending}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 disabled:opacity-50"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {sasSyncStep === 'form' && (
              <div className="p-4 space-y-4">
                {myResellers.length === 0 ? (
                  <>
                    <p className="text-sm text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 p-2 rounded">
                      لا يوجد رسيلرز. أضف رسيلر من إعدادات الوكيل أو أدخل الاعتماديات أدناه.
                    </p>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">رابط اللوحة (SAS/FTTH) *</label>
                      <input
                        type="url"
                        value={sasCredsBaseUrl}
                        onChange={(e) => setSasCredsBaseUrl(e.target.value)}
                        placeholder="مثال: https://admin.ftth.iq"
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                        autoComplete="off"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">اسم المستخدم *</label>
                      <input
                        type="text"
                        value={sasCredsUsername}
                        onChange={(e) => setSasCredsUsername(e.target.value)}
                        placeholder="اسم المستخدم"
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                        autoComplete="username"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">كلمة المرور *</label>
                      <input
                        type="password"
                        value={sasCredsPassword}
                        onChange={(e) => setSasCredsPassword(e.target.value)}
                        placeholder="كلمة المرور"
                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                        autoComplete="current-password"
                      />
                    </div>
                  </>
                ) : myResellers.length === 1 ? (
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    سيتم استخدام الرسيلر: <strong>{myResellers[0].name}</strong>. لا حاجة لإدخال اعتماديات.
                  </p>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">اختر الرسيلر</label>
                    <select
                      value={selectedSyncResellerId ?? ''}
                      onChange={(e) => setSelectedSyncResellerId(e.target.value || null)}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-700 dark:text-white"
                    >
                      <option value="">— اختر رسيلراً —</option>
                      {myResellers.map((r) => (
                        <option key={r.id} value={r.id}>{r.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center justify-end gap-2 pt-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => { setShowSasCredentialsModal(false); setSasSyncStep('form'); setSyncSubscribersList(null); setSyncTransactionsList(null); setActivatedSubscriptionIds(new Set()); setSavedSubscriberRowIds(new Set()); setSasPreviewError(''); setUnpaidActivationRowId(null); setUnpaidDebtAmountInput(''); setSelectedSyncResellerId(null); }}
                    disabled={syncSubscribersMutation.isPending}
                    className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    disabled={syncSubscribersMutation.isPending}
                    onClick={() => {
                      if (myResellers.length === 0) {
                        const baseUrl = sasCredsBaseUrl.trim();
                        const username = sasCredsUsername.trim();
                        const password = sasCredsPassword;
                        if (!baseUrl) { showError('خطأ', 'رابط اللوحة (SAS/FTTH) مطلوب.'); return; }
                        if (!username) { showError('خطأ', 'اسم المستخدم مطلوب.'); return; }
                        if (password === '') { showError('خطأ', 'كلمة المرور مطلوبة.'); return; }
                        syncSubscribersMutation.mutate({ baseUrl, username, password, agentId: myAgent?.id });
                      } else if (myResellers.length === 1) {
                        syncSubscribersMutation.mutate({ agentId: myAgent?.id });
                      } else {
                        if (!selectedSyncResellerId) { showError('خطأ', 'اختر رسيلراً للمزامنة.'); return; }
                        syncSubscribersMutation.mutate({ agentId: myAgent?.id, resellerId: selectedSyncResellerId });
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {syncSubscribersMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : null}
                    <span>{syncSubscribersMutation.isPending ? 'جاري جلب القائمة...' : 'بدأ المزامنة'}</span>
                  </button>
                </div>
              </div>
            )}

            {sasSyncStep === 'sync_subscribers_loading' && (
              <div className="p-6 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="h-10 w-10 animate-spin text-primary-500" />
                <p className="text-sm text-gray-600 dark:text-gray-400">جار المزامنة...</p>
              </div>
            )}

            {sasSyncStep === 'transactions_loading' && (
              <div className="p-6 flex flex-col items-center justify-center gap-3">
                <RefreshCw className="h-10 w-10 animate-spin text-indigo-500" />
                <p className="text-sm text-gray-600 dark:text-gray-400">جاري جلب المعاملات...</p>
              </div>
            )}

            {sasSyncStep === 'transactions_list' && syncTransactionsList && (
              <div className="p-4 flex flex-col flex-1 min-h-0">
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-3">
                  معاينة المعاملات من FTTH حسب نوع العملية (شراء / تجديد / تجريبي).
                </p>
                <div className="wakeel-table-scroll flex-1 mb-4 min-h-0">
                  <table className="min-w-full text-right">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">رقم الزبون (Customer ID)</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">اسم المستخدم</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">اسم الزبون</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">تاريخ الانتهاء</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">الباقة</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">المنطقة (Zone)</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">طريقة الدفع</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">نوع المعاملة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {syncTransactionsList.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-3 py-4 text-sm text-center text-gray-500 dark:text-gray-400">لا توجد معاملات</td>
                        </tr>
                      ) : (
                        syncTransactionsList.map((row, idx) => (
                          <tr key={`${row.customer_id ?? row.username ?? 'row'}-${idx}`}>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.customer_id ?? '—'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.username}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.customer_name ?? '—'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.expiration ?? '—'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.profile_name ?? '—'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.zone ?? '—'}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{formatTransactionPaymentDisplay(row)}</td>
                            <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.type_ar ?? '—'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {sasSyncStep === 'sync_subscribers_list' && syncSubscribersList && (
              <div className="p-4 flex flex-col flex-1 min-h-0">
                {effectiveSyncServiceFeesList.length > 0 && (
                  <div className="rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 p-4 mb-4 space-y-3">
                    <h3 className="text-sm font-semibold text-gray-900 dark:text-white">أجور الخدمة عند الحفظ (اختياري)</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">نوع الخدمة</label>
                        <select
                          value={syncSaveServiceFeesId}
                          onChange={(e) => {
                            const feeId = e.target.value;
                            setSyncSaveServiceFeesId(feeId);
                            if (feeId) {
                              const fee = effectiveSyncServiceFeesList.find((f) => f.id === feeId);
                              setSyncSaveServiceFeesPrice(fee?.price ?? 0);
                              setSyncSaveServiceFeesFullyPaid(true);
                            } else {
                              setSyncSaveServiceFeesPrice(undefined);
                            }
                          }}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                        >
                          <option value="">بدون أجور خدمة</option>
                          {effectiveSyncServiceFeesList.map((fee) => (
                            <option key={fee.id} value={fee.id}>
                              {fee.name} — {formatNumber(fee.price, { suffix: ' د.ع' })}
                            </option>
                          ))}
                        </select>
                      </div>
                      {selectedSyncSaveServiceFee && (
                        <>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">سعر الخدمة (د.ع)</label>
                            <input
                              type="number"
                              min={0}
                              value={syncSaveServiceFeesPrice ?? ''}
                              onChange={(e) => setSyncSaveServiceFeesPrice(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 px-4 py-3">
                            <div>
                              <p className="text-sm font-medium text-gray-900 dark:text-white">واصل</p>
                              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                {syncSaveServiceFeesFullyPaid ? 'المبلغ كامل — يُسجَّل مدفوعاً' : 'غير واصل — يُسجَّل كدين'}
                              </p>
                            </div>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={syncSaveServiceFeesFullyPaid}
                              aria-label="واصل أجور الخدمة"
                              onClick={() => setSyncSaveServiceFeesFullyPaid((v) => !v)}
                              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                                syncSaveServiceFeesFullyPaid ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                              }`}
                            >
                              <span
                                aria-hidden
                                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                  syncSaveServiceFeesFullyPaid ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                                }`}
                              />
                            </button>
                          </div>
                          <p className="md:col-span-2 text-sm text-gray-600 dark:text-gray-400">
                            المبلغ عند الحفظ:{' '}
                            <span className={`font-medium tabular-nums ${syncSaveServiceFeesFullyPaid ? 'text-gray-900 dark:text-white' : 'text-amber-700 dark:text-amber-300'}`}>
                              {formatNumber(syncSaveServiceFeesFullyPaid ? syncSaveServiceFeesPriceValue : 0, { suffix: ' د.ع' })}
                              {!syncSaveServiceFeesFullyPaid ? ' (دين)' : ''}
                            </span>
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                )}
                <div className="wakeel-table-scroll flex-1 mb-4 min-h-0">
                  <table className="min-w-full text-right">
                    <thead className="sticky top-0 z-10">
                      <tr>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">اسم المستخدم</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">الاسم</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">انتهاء الصلاحية</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">الباقة</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">المنطقة</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">معرف المشترك</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">طريقة الدفع</th>
                        <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 dark:text-gray-300">إجراء</th>
                      </tr>
                    </thead>
                    <tbody>
                      {syncSubscribersList.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-3 py-4 text-sm text-center text-gray-500 dark:text-gray-400">لا يوجد مشتركون في القائمة</td>
                        </tr>
                      ) : (
                        syncSubscribersList.map((row) => {
                          const isActivated = activatedSubscriptionIds.has(row.id);
                          const isSaved = savedSubscriberRowIds.has(row.id);
                          const isUpdating = updatingSubscriptionId === row.id;
                          const profileName = row.profile_details?.name ?? '—';
                          const isPlanPurchase = row.type_ar != null && String(row.type_ar).trim() === 'شراء اشتراك';
                          const isRowDone = isActivated || isSaved;
                          return (
                            <tr key={row.id} className={isRowDone ? 'bg-green-50 dark:bg-green-900/20' : isPlanPurchase ? 'bg-green-50 dark:bg-green-900/20' : undefined}>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.username}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{[row.firstname, row.lastname].filter(Boolean).join(' ') || '—'}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.expiration || '—'}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{profileName}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.zone ?? '—'}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">{row.customer_id ?? '—'}</td>
                              <td className="px-3 py-2 text-sm text-gray-900 dark:text-white">
                                {formatSyncWalletOrPaymentDisplay(row)}
                              </td>
                              <td className="px-3 py-2 text-sm">
                                {isActivated ? (
                                  <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                                    <Check className="h-4 w-4" /> تم
                                  </span>
                                ) : isSaved ? (
                                  <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400">
                                    <Check className="h-4 w-4" /> تم الحفظ
                                  </span>
                                ) : unpaidActivationRowId === row.id ? (
                                  <div className="inline-flex flex-wrap items-center gap-2">
                                    <input
                                      type="number"
                                      min={1}
                                      value={unpaidDebtAmountInput}
                                      onChange={(e) => setUnpaidDebtAmountInput(e.target.value)}
                                      placeholder="مبلغ الدين (اختياري)"
                                      className="w-28 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded dark:bg-gray-700 dark:text-white text-xs"
                                    />
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => {
                                        const debtAmount = unpaidDebtAmountInput.trim() ? Number(unpaidDebtAmountInput) : undefined;
                                        if (debtAmount !== undefined && (Number.isNaN(debtAmount) || debtAmount <= 0)) {
                                          showError('خطأ', 'مبلغ الدين يجب أن يكون رقماً أكبر من صفر.');
                                          return;
                                        }
                                        updateSubscriptionMutation.mutate(
                                          {
                                            id: row.id,
                                            username: row.username,
                                            firstname: row.firstname,
                                            lastname: row.lastname ?? '',
                                            expiration: row.expiration,
                                            phone: row.phone ?? null,
                                            profileName,
                                            isPaid: false,
                                            ...(debtAmount != null && debtAmount > 0 ? { debtAmount } : {}),
                                          },
                                          {
                                            onSuccess: (data, variables) => {
                                              setUnpaidActivationRowId(null);
                                              setUnpaidDebtAmountInput('');
                                              handlePostUpdateSubscriptionSuccess(data, variables as UpdateSubscriptionRequest, 'details');
                                            },
                                          }
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs disabled:opacity-50"
                                    >
                                      {isUpdating ? <RefreshCw className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                                      تأكيد
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => { setUnpaidActivationRowId(null); setUnpaidDebtAmountInput(''); }}
                                      className="inline-flex px-2 py-1 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded text-xs"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <div className="inline-flex items-center gap-1 flex-wrap">
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => {
                                        updateSubscriptionMutation.mutate(
                                          {
                                            id: row.id,
                                            username: row.username,
                                            firstname: row.firstname,
                                            lastname: row.lastname ?? '',
                                            expiration: row.expiration,
                                            phone: row.phone ?? null,
                                            profileName,
                                          },
                                          {
                                            onSuccess: (data, variables) => {
                                              handlePostUpdateSubscriptionSuccess(data, variables as UpdateSubscriptionRequest, 'activation');
                                            },
                                          }
                                        );
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 bg-primary-600 hover:bg-primary-700 text-white rounded text-xs disabled:opacity-50"
                                    >
                                      {isUpdating ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                      تفعيل
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating}
                                      onClick={() => { setUnpaidActivationRowId(row.id); setUnpaidDebtAmountInput(''); }}
                                      className="inline-flex items-center gap-1 px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs disabled:opacity-50"
                                    >
                                      تفعيل (دين)
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isUpdating || savingSubscriberRowId === row.id}
                                      onClick={() => {
                                        const customerName =
                                          row.customer_name?.trim() ||
                                          [row.firstname, row.lastname].filter(Boolean).join(' ').trim() ||
                                          undefined;
                                        const body: SaveSubscriberFromSyncRequest = {
                                          username: row.username,
                                          customerName,
                                          expiration: row.expiration,
                                          profileName: row.profile_details?.name ?? undefined,
                                          customer_id: row.customer_id ?? undefined,
                                          zone: row.zone ?? undefined,
                                          type_ar: row.type_ar ?? undefined,
                                          ...(syncSaveServiceFeesId
                                            ? {
                                                serviceFeesId: syncSaveServiceFeesId,
                                                serviceFeesAmountPaid: syncSaveServiceFeesFullyPaid
                                                  ? syncSaveServiceFeesPriceValue
                                                  : 0,
                                              }
                                            : {}),
                                        };
                                        const isFtth = autoSyncReseller?.serviceType === ServiceType.Ftth;
                                        saveSubscriberFromSyncMutation.mutate({
                                          rowId: row.id,
                                          body,
                                          agentId: myAgent?.id,
                                          isFtth,
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 bg-gray-600 hover:bg-gray-700 text-white rounded text-xs disabled:opacity-50"
                                    >
                                      {savingSubscriberRowId === row.id ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                      حفظ
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSasSyncStep('form');
                      setSyncSubscribersList(null);
                      resetSyncServiceFeesState();
                      setActivatedSubscriptionIds(new Set());
                      setSavedSubscriberRowIds(new Set());
                      setUnpaidActivationRowId(null);
                      setUnpaidDebtAmountInput('');
                      setSelectedSyncResellerId(null);
                    }}
                    className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md"
                  >
                    رجوع
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSasCredentialsModal(false);
                      setSasSyncStep('form');
                      setSyncSubscribersList(null);
                      resetSyncServiceFeesState();
                      setActivatedSubscriptionIds(new Set());
                      setSavedSubscriberRowIds(new Set());
                      setUnpaidActivationRowId(null);
                      setUnpaidDebtAmountInput('');
                      setSelectedSyncResellerId(null);
                    }}
                    className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md"
                  >
                    إغلاق
                  </button>
                </div>
              </div>
            )}

            {sasSyncStep === 'failed' && (
              <div className="p-4">
                <p className="text-sm text-red-600 dark:text-red-400 mb-4">{sasPreviewError || 'فشل الجلب'}</p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => { setShowSasCredentialsModal(false); setSasSyncStep('form'); setSasPreviewError(''); }}
                    className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md"
                  >
                    إغلاق
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSasSyncStep('form'); setSasPreviewError(''); }}
                    className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-md"
                  >
                    إعادة المحاولة
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* نافذة اختيار الرسيلر عند التفعيل عبر تاب (عند وجود أكثر من رسيلر) */}
      {showResellerPickerModal && pendingActivateSubscriberId && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">اختر الرسيلر للتفعيل</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              قد يكون المشترك موجوداً في أكثر من مصدر. اختر الرسيلر الذي تريد فتح رابط التفعيل منه.
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {[...myResellers].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    openActivationLinkWithReseller(pendingActivateSubscriberId, r.id);
                    setShowResellerPickerModal(false);
                    setPendingActivateSubscriberId(null);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-right rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
                >
                  <span className="font-medium text-gray-900 dark:text-white">{r.name}</span>
                  <span className="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                    {r.serviceType === 1 ? 'FTTH' : r.serviceType === 2 ? 'SAS' : 'Earthlink'}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowResellerPickerModal(false);
                  setPendingActivateSubscriberId(null);
                }}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {showFtthSyncTypeModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">نوع مزامنة FTTH</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-5">
              اختر مصدر التفعيلات التي تريد جلبها ومزامنتها.
            </p>
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setShowFtthSyncTypeModal(false);
                  openFtthCompareForm({
                    regionId: ftthCompareRegionId || undefined,
                    resellerId: ftthCompareResellerId || undefined,
                  });
                }}
                className="w-full text-right px-4 py-4 rounded-xl border border-gray-200 dark:border-gray-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-300 transition-colors"
              >
                <span className="block font-semibold text-gray-900 dark:text-white">مزامنة تفعيلات من الرصيد</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">
                  مقارنة اشتراكات FTTH المدفوعة من رصيد الوكيل مع النظام المحلي.
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowFtthSyncTypeModal(false);
                  openFtthWalletForm({
                    regionId: ftthCompareRegionId || undefined,
                    resellerId: ftthCompareResellerId || undefined,
                  });
                }}
                className="w-full text-right px-4 py-4 rounded-xl border border-teal-200 dark:border-teal-800 hover:bg-teal-50 dark:hover:bg-teal-900/20 transition-colors"
              >
                <span className="block font-semibold text-gray-900 dark:text-white">مزامنة تفعيلات من محفظة الزبون</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">
                  مقارنة معاملات محفظة المشترك/التطبيق مع النظام المحلي.
                </span>
              </button>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFtthSyncTypeModal(false)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {showFtthWalletFormModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">محفظة الزبون — مقارنة التفعيلات</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              اختر المنطقة والرسيلر وعدد الأيام لمقارنة تفعيلات محفظة المشترك/التطبيق مع النظام.
            </p>
            <div className="space-y-4">
              {myRegions.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">المنطقة</label>
                  <select
                    value={ftthCompareRegionId}
                    onChange={(e) => {
                      const nextRegion = e.target.value;
                      setFtthCompareRegionId(nextRegion);
                      const nextResellers = filterResellersByRegion(ftthResellersForCompare, nextRegion);
                      setFtthCompareResellerId((prev) =>
                        nextResellers.some((r) => r.id === prev) ? prev : nextResellers[0]?.id ?? '',
                      );
                    }}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                  >
                    <option value="">كل المناطق</option>
                    {myRegions.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">الرسيلر</label>
                <select
                  value={ftthCompareResellerId}
                  onChange={(e) => setFtthCompareResellerId(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  <option value="">اختر الرسيلر</option>
                  {ftthCompareResellersFiltered.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.regionName ? ` — ${r.regionName}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">عدد الأيام</label>
                <select
                  value={ftthCompareDays}
                  onChange={(e) => setFtthCompareDays(Number(e.target.value) || 7)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  {[3, 7, 14, 21, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} يوم
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFtthWalletFormModal(false)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!ftthCompareResellerId || ftthAppTransactionsMutation.isPending}
                onClick={() => ftthAppTransactionsMutation.mutate()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg disabled:opacity-60"
              >
                {ftthAppTransactionsMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : null}
                بدء المقارنة
              </button>
            </div>
          </div>
        </div>
      )}

      {showFtthCompareFormModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">مزامنة FTTH — مقارنة الاشتراكات</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              اختر المنطقة والرسيلر وعدد الأيام. أدخل معرف الشريك FTTH (partnerId) — يُملأ تلقائياً من الرسيلر إن وُجد ويمكن تعديله.
            </p>
            <div className="space-y-4">
              {myRegions.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">المنطقة</label>
                  <select
                    value={ftthCompareRegionId}
                    onChange={(e) => {
                      const nextRegion = e.target.value;
                      setFtthCompareRegionId(nextRegion);
                      const nextResellers = filterResellersByRegion(ftthResellersForCompare, nextRegion);
                      setFtthCompareResellerId((prev) => {
                        const nextId = nextResellers.some((r) => r.id === prev) ? prev : nextResellers[0]?.id ?? '';
                        setFtthComparePartnerId(resolveFtthComparePartnerId(ftthResellersForCompare, nextId));
                        return nextId;
                      });
                    }}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                  >
                    <option value="">كل المناطق</option>
                    {myRegions.map((region) => (
                      <option key={region.id} value={region.id}>
                        {region.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">الرسيلر</label>
                <select
                  value={ftthCompareResellerId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setFtthCompareResellerId(nextId);
                    setFtthComparePartnerId(resolveFtthComparePartnerId(ftthResellersForCompare, nextId));
                  }}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  <option value="">اختر الرسيلر</option>
                  {ftthCompareResellersFiltered.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                      {r.regionName ? ` — ${r.regionName}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  معرف الشريك FTTH (partnerId)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={ftthComparePartnerId}
                  readOnly
                  placeholder="يُعبّأ من إعدادات رسيلر FTTH"
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm bg-gray-50 dark:bg-gray-800 focus:outline-none dark:text-white text-sm"
                />
                {!ftthComparePartnerId.trim() && ftthCompareResellerId && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                    أضف partnerId لرسيلر FTTH من الإعدادات ← الرسيلرز والروابط.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">عدد الأيام</label>
                <select
                  value={ftthCompareDays}
                  onChange={(e) => setFtthCompareDays(Number(e.target.value) || 7)}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                >
                  {[3, 7, 14, 21, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} يوم
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFtthCompareFormModal(false)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={!ftthCompareResellerId || !ftthComparePartnerId.trim() || ftthCompareMutation.isPending}
                onClick={() => ftthCompareMutation.mutate()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg disabled:opacity-60"
              >
                {ftthCompareMutation.isPending ? <RefreshCw className="h-4 w-4 animate-spin" /> : null}
                بدء المقارنة
              </button>
            </div>
          </div>
        </div>
      )}

      {showFtthCompareModal && ftthCompareResult && (
        <div className="fixed inset-0 z-50 bg-black/60 flex flex-col p-0">
          <div className="w-full h-full bg-white dark:bg-gray-800 shadow-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">مقارنة اشتراكات FTTH</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {ftthCompareResult.count ?? ftthCompareResult.items?.length ?? 0} مشترك
                  {ftthCompareResult.zone ? ` · Zone: ${ftthCompareResult.zone}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFtthCompareModal(false)}
                className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>

            <div className="overflow-auto bg-gray-50/40 dark:bg-gray-900/20 flex-1 min-h-0">
              <table className="w-full min-w-full text-sm text-right border-separate border-spacing-0">
                <thead className="bg-white/95 dark:bg-gray-800/95 sticky top-0 z-10 backdrop-blur-sm">
                  <tr>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">اسم المشترك</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">اسم المستخدم</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">باقة المشترك</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">سعر الباقة</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-red-600 dark:text-red-400 whitespace-nowrap font-bold">مبلغ الاستقطاع</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">نوع العملية</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">عدد مرات التفعيل</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">تفعيل FTTH</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">انتهاء FTTH</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">انتهاء محلي</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">طريقة الدفع</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">الحالة</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap min-w-[100px]">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {(ftthCompareResult.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={13} className="px-4 py-10 text-center text-gray-500 dark:text-gray-400">
                        لا توجد نتائج للعرض.
                      </td>
                    </tr>
                  ) : (
                    (ftthCompareResult.items ?? []).map((row, idx) => {
                      const mismatch = ftthCompareRowHasMismatch(row);
                      const username = (row.username ?? '').trim();
                      const renewalCount = resolveFtthRenewalPeriodCount(row);
                      const isOpeningSync = openingFtthCompareRowIndex === idx;
                      const isSynced = activatedFtthCompareRowIndices.has(idx);
                      return (
                        <tr
                          key={`${username || row.customerName || 'r'}-${idx}`}
                          className={`border-t border-gray-100 dark:border-gray-700 even:bg-white odd:bg-gray-50/70 dark:even:bg-gray-800/40 dark:odd:bg-gray-800/20 transition-colors ${
                            mismatch ? 'bg-amber-50/80 dark:bg-amber-900/15' : 'hover:bg-primary-50/50 dark:hover:bg-primary-900/15'
                          }`}
                        >
                          <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100 align-top whitespace-normal break-words leading-relaxed">
                            {row.customerName || '—'}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words">
                            {username ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200 whitespace-normal break-all">
                                {username}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words">
                            {row.packageName ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200 whitespace-normal break-words">
                                {row.packageName}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words text-gray-900 dark:text-gray-100">
                            {(() => {
                              const localPrice = resolveFtthCompareLocalPackagePrice(row, ftthCompareProfiles);
                              return localPrice != null
                                ? formatNumber(localPrice, { suffix: ' د.ع' })
                                : '—';
                            })()}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words font-bold text-red-600 dark:text-red-400">
                            {(() => {
                              const amount = resolveFtthTransactionAmountValue(row);
                              return amount != null
                                ? formatNumber(Math.abs(amount), { suffix: ' د.ع' })
                                : '—';
                            })()}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words">
                            {row.operationType ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200 whitespace-normal break-words">
                                {row.operationType}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <span
                              className={`inline-flex items-center justify-center min-w-8 px-2.5 py-1 rounded-full text-xs font-bold ${
                                renewalCount > 1
                                  ? 'bg-red-100 text-red-700 dark:bg-red-900/45 dark:text-red-200 ring-1 ring-red-400/50'
                                  : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200'
                              }`}
                            >
                              {Number.isFinite(renewalCount) ? renewalCount : 0}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-top">
                            {row.ftthActivation ? formatDate(row.ftthActivation, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-top">
                            {row.ftthExpiration ? formatDate(row.ftthExpiration, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap align-top">
                            {row.localExpiration ? formatDate(row.localExpiration, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 align-top whitespace-normal break-words">
                            {row.paymentType ? (
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold whitespace-normal break-words ${ftthComparePaymentBadgeClass(row.paymentType)}`}
                              >
                                {ftthComparePaymentLabel(row.paymentType)}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {!mismatch ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
                                متطابق
                              </span>
                            ) : resolveFtthCompareIsNewSubscriber(row) ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
                                مشترك جديد
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                                اختلاف تواريخ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 align-top">
                            <div className="inline-flex flex-col items-stretch gap-1.5">
                              <button
                                type="button"
                                disabled={isOpeningSync || !username}
                                onClick={() => openRenewalModalForFtthCompareRow(row, idx)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-60"
                              >
                                {isOpeningSync ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                مزامنة
                              </button>
                              {isSynced && (
                                <span className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
                                  <Check className="h-3 w-3" />
                                  تمت المزامنة
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFtthCompareModal(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md text-gray-700 dark:text-gray-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {showFtthAppTransactionsModal && ftthAppTransactionsResult && (
        <div className="fixed inset-0 z-50 bg-black/60 flex flex-col p-0">
          <div className="w-full h-full bg-white dark:bg-gray-800 shadow-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">مقارنة محفظة الزبون / التطبيق</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {ftthAppTransactionsResult.count ?? ftthAppTransactionsResult.totalCount ?? ftthAppTransactionsResult.items?.length ?? 0} تفعيل
                  {ftthAppTransactionsResult.name ? ` · ${ftthAppTransactionsResult.name}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFtthAppTransactionsModal(false)}
                className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>

            <div className="overflow-auto bg-gray-50/40 dark:bg-gray-900/20 flex-1 min-h-0">
              <table className="w-full min-w-full text-sm text-right border-separate border-spacing-0">
                <thead className="bg-white/95 dark:bg-gray-800/95 sticky top-0 z-10 backdrop-blur-sm">
                  <tr>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">اسم المشترك</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">اسم المستخدم</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">الباقة</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-red-600 dark:text-red-400 whitespace-nowrap font-bold">مبلغ الاستقطاع</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">تفعيل التطبيق</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">انتهاء التطبيق</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">تفعيل محلي</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">انتهاء محلي</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">طريقة الدفع</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap">عدد التفعيلات</th>
                    <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200 whitespace-nowrap min-w-[100px]">إجراءات</th>
                  </tr>
                </thead>
                <tbody>
                  {(ftthAppTransactionsResult.items ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-gray-500">
                        لا توجد تفعيلات في هذه الفترة.
                      </td>
                    </tr>
                  ) : (
                    (ftthAppTransactionsResult.items ?? []).map((item, idx) => {
                      const compareRow = mapFtthAppTransactionToCompareItem(item);
                      const mismatch = ftthCompareRowHasMismatch(compareRow);
                      const username = (item.username ?? '').trim();
                      const isOpeningSync = openingFtthCompareRowIndex === idx;
                      const isSynced = activatedFtthCompareRowIndices.has(idx);
                      return (
                        <tr
                          key={`${username || item.customerId}-${idx}`}
                          className={`border-t even:bg-white odd:bg-gray-50/70 dark:even:bg-gray-800/40 ${
                            mismatch ? 'bg-amber-50/80 dark:bg-amber-900/15' : ''
                          }`}
                        >
                          <td className="px-4 py-3">{item.customerName || '—'}</td>
                          <td className="px-4 py-3 font-mono text-xs">{username || '—'}</td>
                          <td className="px-4 py-3">{item.packageName || '—'}</td>
                          <td className="px-4 py-3 font-bold text-red-600 dark:text-red-400">
                            {(() => {
                              const amount = resolveFtthTransactionAmountValue(item);
                              return amount != null
                                ? formatNumber(Math.abs(amount), { suffix: ' د.ع' })
                                : '—';
                            })()}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.startsAt ? formatDate(item.startsAt, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.endsAt ? formatDate(item.endsAt, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.localActivation ? formatDate(item.localActivation, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {item.localExpiration ? formatDate(item.localExpiration, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3">
                            {item.paymentType ? (
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold ${ftthComparePaymentBadgeClass(item.paymentType)}`}>
                                {ftthComparePaymentLabel(item.paymentType)}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="px-4 py-3 text-center">{item.activationCount ?? 1}</td>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              disabled={isOpeningSync || !username}
                              onClick={() =>
                                openRenewalModalForFtthCompareRow(
                                  compareRow,
                                  idx,
                                  { walletSync: true },
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white disabled:opacity-60"
                            >
                              {isOpeningSync ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                              مزامنة
                            </button>
                            {isSynced && (
                              <span className="block mt-1 text-[11px] text-emerald-600">تمت المزامنة</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowFtthAppTransactionsModal(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md text-gray-700 dark:text-gray-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {showAutoSyncModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-6xl bg-white dark:bg-gray-800 rounded-lg shadow-xl border border-gray-200 dark:border-gray-700 max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {autoSyncReseller?.serviceType === ServiceType.Sas
                    ? 'مزامنة SAS — اختلافات تاريخ الانتهاء'
                    : `نتائج المزامنة التلقائية ${String(autoSyncFtthResult?.provider || '').toUpperCase() || 'FTTH'}`}
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAutoSyncModal(false)}
                className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700"
                aria-label="إغلاق"
              >
                <X className="h-5 w-5 text-gray-500" />
              </button>
            </div>

            <div className="px-5 py-3 text-sm text-gray-700 dark:text-gray-300 border-b border-gray-100 dark:border-gray-700 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div>
                  اختلافات تاريخ الانتهاء:{' '}
                  <strong>{autoSyncFtthResult?.count ?? autoSyncFtthResult?.data?.length ?? 0}</strong>
                </div>
                {(autoSyncFtthResult?.externalRowCount != null ||
                  autoSyncFtthResult?.matchedPairCount != null) && (
                  <div className="text-xs text-gray-500 dark:text-gray-400">
                    {autoSyncFtthResult?.externalRowCount != null && (
                      <span>خارجي: {autoSyncFtthResult.externalRowCount}</span>
                    )}
                    {autoSyncFtthResult?.matchedPairCount != null && (
                      <span className="mr-3">مطابقة: {autoSyncFtthResult.matchedPairCount}</span>
                    )}
                    {autoSyncFtthResult?.localSubscriberCount != null && (
                      <span>محلي: {autoSyncFtthResult.localSubscriberCount}</span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {effectiveAutoSyncServiceFeesList.length > 0 && autoSyncReseller?.serviceType !== ServiceType.Sas && (
              <div className="mx-5 mt-4 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/40 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-gray-900 dark:text-white">أجور الخدمة عند الحفظ (اختياري)</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">نوع الخدمة</label>
                    <select
                      value={autoSyncSaveServiceFeesId}
                      onChange={(e) => {
                        const feeId = e.target.value;
                        setAutoSyncSaveServiceFeesId(feeId);
                        if (feeId) {
                          const fee = effectiveAutoSyncServiceFeesList.find((f) => f.id === feeId);
                          setAutoSyncSaveServiceFeesPrice(fee?.price ?? 0);
                          setAutoSyncSaveServiceFeesFullyPaid(true);
                        } else {
                          setAutoSyncSaveServiceFeesPrice(undefined);
                        }
                      }}
                      className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                    >
                      <option value="">بدون أجور خدمة</option>
                      {effectiveAutoSyncServiceFeesList.map((fee) => (
                        <option key={fee.id} value={fee.id}>
                          {fee.name} — {formatNumber(fee.price, { suffix: ' د.ع' })}
                        </option>
                      ))}
                    </select>
                  </div>
                  {selectedAutoSyncSaveServiceFee && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">سعر الخدمة (د.ع)</label>
                        <input
                          type="number"
                          min={0}
                          value={autoSyncSaveServiceFeesPrice ?? ''}
                          onChange={(e) => setAutoSyncSaveServiceFeesPrice(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-primary-500 focus:border-primary-500 dark:bg-gray-700 dark:text-white text-sm"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-4 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800/60 px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">واصل</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {autoSyncSaveServiceFeesFullyPaid ? 'المبلغ كامل — يُسجَّل مدفوعاً' : 'غير واصل — يُسجَّل كدين'}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={autoSyncSaveServiceFeesFullyPaid}
                          aria-label="واصل أجور الخدمة"
                          onClick={() => setAutoSyncSaveServiceFeesFullyPaid((v) => !v)}
                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2 dark:focus:ring-offset-gray-800 ${
                            autoSyncSaveServiceFeesFullyPaid ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'
                          }`}
                        >
                          <span
                            aria-hidden
                            className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                              autoSyncSaveServiceFeesFullyPaid ? 'translate-x-5 rtl:-translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="overflow-auto bg-gray-50/40 dark:bg-gray-900/20">
              <table className="min-w-[980px] w-full text-sm text-right border-separate border-spacing-0">
                <thead className="bg-white/95 dark:bg-gray-800/95 sticky top-0 z-10 backdrop-blur-sm">
                  {autoSyncReseller?.serviceType === ServiceType.Sas ? (
                    <tr>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">اسم المشترك</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">اسم المستخدم</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">باقة SAS</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">باقة محلية</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">تفعيل محلي</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">انتهاء SAS</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">انتهاء محلي</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">الحالة</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">إجراءات</th>
                    </tr>
                  ) : (
                    <tr>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">اسم المشترك</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">الباقة</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">انتهاء الاشتراك</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">المنطقة</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">اسم المستخدم</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">طريقة التفعيل</th>
                      <th className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 font-semibold text-gray-700 dark:text-gray-200">إجراءات</th>
                    </tr>
                  )}
                </thead>
                <tbody>
                  {(autoSyncFtthResult?.data ?? []).length === 0 ? (
                    <tr>
                      <td colSpan={autoSyncReseller?.serviceType === ServiceType.Sas ? 9 : 7} className="px-4 py-10 text-center text-gray-500 dark:text-gray-400">
                        لا توجد اختلافات في تاريخ انتهاء الاشتراك.
                      </td>
                    </tr>
                  ) : autoSyncReseller?.serviceType === ServiceType.Sas ? (
                    (autoSyncFtthResult?.data ?? []).map((row: CashbackSynchronizationFtthRow, idx: number) => {
                      const isOpeningRenewalThisRow = openingRenewalFtthRowIndex === idx;
                      const isActivated = activatedFtthRowIndices.has(idx);
                      const subscriberName = row.subscriberName ?? row.customerName ?? row.firstname ?? null;
                      const username = resolveAutoSyncRowUsername(row);
                      const externalOffer = row.externalOfferName ?? row.offerName ?? row.subscriptionName ?? null;
                      const localOffer = row.localProfileName ?? null;
                      const externalEnd = row.externalEndDate ?? row.expirationDate ?? row.subscriptionEndsAt ?? null;
                      const localEnd = row.localExpirationDate ?? row.localSubscriptionEndsAt ?? null;
                      const mismatch = sasSyncRowHasMismatch(row);
                      return (
                        <tr
                          key={`${username || subscriberName || 'r'}-${idx}`}
                          className={`border-t border-gray-100 dark:border-gray-700 even:bg-white odd:bg-gray-50/70 dark:even:bg-gray-800/40 dark:odd:bg-gray-800/20 transition-colors ${
                            mismatch ? 'bg-amber-50/80 dark:bg-amber-900/15' : 'hover:bg-primary-50/50 dark:hover:bg-primary-900/15'
                          }`}
                        >
                          <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{subscriberName || '—'}</td>
                          <td className="px-4 py-3">
                            {username ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200 break-all">
                                {username}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {externalOffer ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200">
                                {externalOffer}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            {localOffer ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-200">
                                {localOffer}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {row.localActivationDate ? formatDate(row.localActivationDate, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium text-amber-700 dark:text-amber-300">
                            {externalEnd ? formatDate(externalEnd, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            {localEnd ? formatDate(localEnd, FTTH_COMPARE_DATE_OPTIONS) : '—'}
                          </td>
                          <td className="px-4 py-3">
                            {!mismatch ? (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
                                متطابق
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                                اختلاف تواريخ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="inline-flex flex-col items-stretch gap-1.5">
                              <button
                                type="button"
                                disabled={isOpeningRenewalThisRow || !username}
                                onClick={() => openRenewalModalForFtthSyncRow(row, idx)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-60"
                              >
                                {isOpeningRenewalThisRow ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                مزامنة
                              </button>
                              {isActivated && (
                                <span className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
                                  <Check className="h-3 w-3" />
                                  تمت المزامنة
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    (autoSyncFtthResult?.data ?? []).map((row: CashbackSynchronizationFtthRow, idx: number) => {
                      const isSavingThisRow = savingFtthRowIndex === idx;
                      const isOpeningRenewalThisRow = openingRenewalFtthRowIndex === idx;
                      const isSaved = savedFtthRowIndices.has(idx);
                      const isActivated = activatedFtthRowIndices.has(idx);
                      const customerName = row.customerName ?? row.firstname ?? null;
                      const packageName = row.subscriptionName ?? row.profile_details?.name ?? null;
                      const expirationAt = row.subscriptionEndsAt ?? row.new_expiration ?? null;
                      const zoneOrParent = row.zoneId ?? row.parent_username ?? null;
                      const deviceOrUsername = (row.deviceUsername ?? row.username ?? '').toString().trim();
                      const rawActivationMethod = (row.activationType ?? row.activation_method ?? '').toString().trim();
                      const activationMethod = (() => {
                        const normalized = rawActivationMethod.toLowerCase();
                        if (normalized === 'user_credit') return 'بطاقة ائتمان المشترك';
                        if (normalized === 'voucher') return 'محفظة الوكيل';
                        if (normalized === 'credit') return 'قسيمة';
                        return rawActivationMethod || null;
                      })();
                      return (
                        <tr
                          key={`${deviceOrUsername || customerName || 'r'}-${idx}`}
                          className="border-t border-gray-100 dark:border-gray-700 even:bg-white odd:bg-gray-50/70 dark:even:bg-gray-800/40 dark:odd:bg-gray-800/20 hover:bg-primary-50/70 dark:hover:bg-primary-900/20 transition-colors"
                        >
                        <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{customerName || '—'}</td>
                        <td className="px-4 py-3">
                          {packageName ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-200">
                              {packageName}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-gray-700 dark:text-gray-300">{expirationAt ? formatDate(expirationAt) : '—'}</td>
                        <td className="px-4 py-3">
                          {zoneOrParent ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-200">
                              {zoneOrParent}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {deviceOrUsername ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200">
                              {deviceOrUsername}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200">
                              (مشترك جديد)
                            </span>
                          )}
                        </td>
                          <td className="px-4 py-3">
                            {activationMethod ? (
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                  activationMethod.includes('الوكيل') || activationMethod.includes('قسيمة')
                                    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-200'
                                    : 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-200'
                                }`}
                              >
                                {activationMethod}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isSavingThisRow || isOpeningRenewalThisRow}
                                onClick={() => saveFtthSyncItemMutation.mutate({ row, rowIndex: idx })}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-gray-700 hover:bg-gray-800 text-white disabled:opacity-60"
                              >
                                {isSavingThisRow ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                حفظ
                              </button>
                              <button
                                type="button"
                                disabled={isSavingThisRow || isOpeningRenewalThisRow}
                                onClick={() => openRenewalModalForFtthSyncRow(row, idx)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-primary-600 hover:bg-primary-700 text-white disabled:opacity-60"
                              >
                                {isOpeningRenewalThisRow ? <RefreshCw className="h-3 w-3 animate-spin" /> : null}
                                تفعيل
                              </button>
                              {(isSaved || isActivated) && (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-200">
                                  <Check className="h-3 w-3" />
                                  {isActivated ? 'تم التفعيل' : 'تم الحفظ'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-4 border-t border-gray-200 dark:border-gray-700 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAutoSyncModal(false)}
                className="px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md text-gray-700 dark:text-gray-200"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {showAutoSyncResellerPickerModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-md w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">اختر الرسيلر للمزامنة</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
              لديك أكثر من رسيلر بأنواع مختلفة. اختر الرسيلر ليتم استدعاء API المزامنة الصحيح حسب النوع.
            </p>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {[...myResellers].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0)).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setShowAutoSyncResellerPickerModal(false);
                    if (r.serviceType === ServiceType.Sas) {
                      synchronizationFtthMutation.mutate(r);
                    } else {
                      setFtthCompareRegionId(r.regionId || '');
                      setFtthCompareResellerId(r.id);
                      setFtthComparePartnerId(resolveFtthComparePartnerId(ftthResellersForCompare, r.id));
                      setShowFtthSyncTypeModal(true);
                    }
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-right rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-primary-50 dark:hover:bg-primary-900/20 hover:border-primary-300 dark:hover:border-primary-700 transition-colors"
                >
                  <span className="font-medium text-gray-900 dark:text-white">{r.name}</span>
                  <span className="text-xs px-2 py-1 rounded bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">
                    {r.serviceType === 1 ? 'FTTH' : r.serviceType === 2 ? 'SAS' : 'Earthlink'}
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowAutoSyncResellerPickerModal(false)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {postActivationWhatsApp && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl max-w-sm w-full p-6">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
              {postActivationWhatsApp.mode === 'activation' ? 'إرسال رسالة التفعيل بالواتساب؟' : 'إرسال رسالة الدين/التفاصيل بالواتساب؟'}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
              تم تفعيل المشترك بنجاح. يمكنك الآن اختيار إرسال رسالة واتساب أو إغلاق هذه النافذة.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPostActivationWhatsApp(null)}
                className="px-4 py-2 text-gray-700 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-md text-sm"
              >
                إلغاء
              </button>
              {postActivationWhatsApp.mode === 'activation' ? (
                <button
                  type="button"
                  onClick={async () => {
                    const id = postActivationWhatsApp.subscriberId;
                    setPostActivationWhatsApp(null);
                    await apiService.sendWhatsAppActivation(id);
                  }}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md text-sm"
                >
                  إرسال رسالة التفعيل
                </button>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    const id = postActivationWhatsApp.subscriberId;
                    setPostActivationWhatsApp(null);
                    await handleSendSubscriberDetailsById(id);
                  }}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md text-sm"
                >
                  إرسال رسالة الدين/التفاصيل
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Subscriber Modal */}
      {selectedSubscriberForEdit && (
        <EditSubscriberModal
          isOpen={showEditModal}
          onClose={() => {
            setShowEditModal(false);
            setSelectedSubscriberForEdit(null);
          }}
          subscriber={selectedSubscriberForEdit}
          profiles={Array.isArray(profiles) ? profiles : []}
          onUpdate={async (id, data) => {
            await updateSubscriberMutation.mutateAsync({ id, data });
          }}
        />
      )}

      {/* Add Note Modal */}
      {selectedSubscriberForNote && (
        <AddNoteModal
          isOpen={showNoteModal}
          onClose={() => {
            setShowNoteModal(false);
            setSelectedSubscriberForNote(null);
          }}
          subscriber={selectedSubscriberForNote}
          onSave={handleSaveNote}
        />
      )}

      <SubscriberRegionExcelExport
        open={showExcelExportModal}
        onClose={() => setShowExcelExportModal(false)}
        regionId={selectedOperationalRegionId}
        resellerId={selectedOperationalResellerId}
        regionName={myRegions.find((r) => r.id === selectedOperationalRegionId)?.name}
        resellerName={myResellers.find((r) => r.id === selectedOperationalResellerId)?.name}
        agentId={user?.role === UserRole.Admin ? myAgent?.id : undefined}
      />
    </div>
  );
};

export default SubscribersPage;