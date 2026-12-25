import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiService, ApiService } from '../services/api';
import { StatCard } from '../components/StatCard';
import WifiLoaderComponent from '../components/WifiLoaderComponent';
import OperationalFiltersSidebar from '../components/filters/OperationalFiltersSidebar';
import ListPageWithFilters from '../components/layout/ListPageWithFilters';
import { useOperationalFilters } from '../hooks/useOperationalFilters';
import { useAuth } from '../contexts/AuthContext';
import { useDigits } from '../contexts/DigitsContext';
import { employeeCanAccessAdminPath, employeeCanAccessExpenseFeatures } from '../utils/employeePermissions';
import { buildRegionResellerFilterParams } from '../utils/operationalFilters';
import { showError, showSuccess } from '../utils/notifications';
import {
  AccountingPeriodRow,
  AccountingReconciliationResponse,
  ActivationPaymentMethod,
  Agent,
  UserRole,
} from '../types';
import {
  AlertTriangle,
  CalendarDays,
  Coins,
  CreditCard,
  FileSpreadsheet,
  Gift,
  Receipt,
  RefreshCw,
  Wallet,
} from 'lucide-react';

type TabKey = 'days' | 'paid' | 'master' | 'outflows' | 'courtesies';

function baghdadMonthRange(): { from: string; to: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Baghdad',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const year = Number(parts.find((p) => p.type === 'year')?.value);
  const month = Number(parts.find((p) => p.type === 'month')?.value);
  const lastDay = new Date(year, month, 0).getDate();
  const mm = String(month).padStart(2, '0');
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function dayKey(value?: string | null): string {
  if (!value) return '';
  return value.slice(0, 10);
}

const AccountingPage: React.FC = () => {
  const { user, isAuthenticated } = useAuth();
  const { formatNumber, formatDate } = useDigits();
  const defaults = useMemo(() => baghdadMonthRange(), []);

  const isAdmin = user?.role === UserRole.Admin;
  const canAccessAccounts =
    user?.role !== UserRole.Employee || employeeCanAccessAdminPath(user, '/admin/accounting');
  const canViewOutflows =
    user?.role !== UserRole.Employee || employeeCanAccessExpenseFeatures(user);

  const isAgentOrSubAgentOrEmployee =
    user?.role === UserRole.Agent ||
    user?.role === UserRole.SubAgent ||
    user?.role === UserRole.Employee;

  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [fromDate, setFromDate] = useState(defaults.from);
  const [toDate, setToDate] = useState(defaults.to);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [groupBy, setGroupBy] = useState<'day' | 'month'>('day');
  const [appliedFrom, setAppliedFrom] = useState(defaults.from);
  const [appliedTo, setAppliedTo] = useState(defaults.to);
  const [appliedPaymentMethod, setAppliedPaymentMethod] = useState('');
  const [appliedGroupBy, setAppliedGroupBy] = useState<'day' | 'month'>('day');
  const [tab, setTab] = useState<TabKey>('days');
  const [selectedPeriod, setSelectedPeriod] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const {
    myRegions,
    myResellers,
    filteredOperationalResellers,
    selectedOperationalRegionId,
    selectedOperationalResellerId,
    handleRegionSelect,
    handleResellerSelect,
    showOperationalFilters,
  } = useOperationalFilters(isAuthenticated && !!isAgentOrSubAgentOrEmployee);

  const regionResellerFilter = useMemo(
    () =>
      buildRegionResellerFilterParams(
        selectedOperationalRegionId,
        selectedOperationalResellerId,
        myResellers
      ),
    [selectedOperationalRegionId, selectedOperationalResellerId, myResellers]
  );

  const { data: allAgentsResponse } = useQuery({
    queryKey: ['allAgents', 'accounting-admin'],
    queryFn: () => apiService.getAllAgents({ page: 1, pageSize: 5000 }),
    enabled: isAuthenticated && isAdmin,
    retry: false,
  });
  const adminAgents = (allAgentsResponse?.data ?? []) as Agent[];

  const queryParams = {
    agentId: isAdmin ? selectedAgentId || undefined : undefined,
    fromDate: appliedFrom,
    toDate: appliedTo,
    paymentMethod: appliedPaymentMethod ? Number(appliedPaymentMethod) : undefined,
    groupBy: appliedGroupBy,
    ...regionResellerFilter,
  };

  const { data: report, error, refetch, isLoading, isFetching } = useQuery<AccountingReconciliationResponse>({
    queryKey: [
      'accountingReconciliation',
      queryParams.agentId ?? null,
      queryParams.fromDate,
      queryParams.toDate,
      queryParams.paymentMethod ?? null,
      queryParams.groupBy,
      queryParams.regionId ?? null,
      queryParams.resellerId ?? null,
    ],
    queryFn: () => apiService.getAccountingReconciliation(queryParams),
    enabled: isAuthenticated && canAccessAccounts && (!isAdmin || !!selectedAgentId),
    retry: 1,
    refetchOnWindowFocus: false,
  });

  const kpis = report?.kpis;
  const showOutflows = !!report?.canViewOutflows && canViewOutflows;

  const paidRows = useMemo(() => {
    const rows = report?.paidActivations ?? [];
    if (!selectedPeriod) return rows;
    return rows.filter((row) => {
      const payment = dayKey(row.paymentDate);
      const activation = dayKey(row.activationDate);
      return payment.startsWith(selectedPeriod) || activation.startsWith(selectedPeriod);
    });
  }, [report?.paidActivations, selectedPeriod]);

  const debtRows = useMemo(() => {
    const rows = report?.debtCollections ?? [];
    if (!selectedPeriod) return rows;
    return rows.filter((row) => dayKey(row.paymentDate).startsWith(selectedPeriod));
  }, [report?.debtCollections, selectedPeriod]);

  const outflowRows = useMemo(() => {
    const rows = report?.outflows ?? [];
    if (!selectedPeriod) return rows;
    return rows.filter((row) => dayKey(row.date).startsWith(selectedPeriod));
  }, [report?.outflows, selectedPeriod]);

  const masterRows = useMemo(() => {
    const rows = report?.masterMatches ?? [];
    if (!selectedPeriod) return rows;
    return rows.filter((row) => dayKey(row.eventDate).startsWith(selectedPeriod));
  }, [report?.masterMatches, selectedPeriod]);

  const courtesyRows = useMemo(() => {
    const rows = report?.courtesies ?? [];
    if (!selectedPeriod) return rows;
    return rows.filter((row) => dayKey(row.activationDate).startsWith(selectedPeriod));
  }, [report?.courtesies, selectedPeriod]);

  const handleApply = () => {
    setAppliedFrom(fromDate);
    setAppliedTo(toDate);
    setAppliedPaymentMethod(paymentMethod);
    setAppliedGroupBy(groupBy);
    setSelectedPeriod(null);
  };

  const handleExportExcel = async () => {
    if (isAdmin && !selectedAgentId) return;
    try {
      setIsExporting(true);
      const blob = await apiService.exportAccountingReconciliationToExcel(queryParams);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `accounting_${appliedFrom}_${appliedTo}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      showSuccess('تم التصدير', 'تم تنزيل كشف المحاسبة بنفس فلاتر الصفحة.');
    } catch (err: unknown) {
      showError('خطأ في التصدير', ApiService.showError(err));
    } finally {
      setIsExporting(false);
    }
  };

  const openPeriod = (row: AccountingPeriodRow) => {
    setSelectedPeriod(row.label);
    setTab('paid');
  };

  if (!canAccessAccounts) {
    return (
      <div className="p-6">
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 text-red-800 dark:text-red-200">
          ليس لديك صلاحية الوصول إلى المحاسبة.
        </div>
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; hidden?: boolean }> = [
    { key: 'days', label: appliedGroupBy === 'month' ? 'التسوية الشهرية' : 'التسوية اليومية' },
    { key: 'paid', label: 'الوارد المسدد' },
    { key: 'master', label: 'مطابقة الماستر' },
    { key: 'outflows', label: 'السحوبات والصرفيات', hidden: !showOutflows },
    { key: 'courtesies', label: 'المجاملات' },
  ];

  return (
    <div className="p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">المحاسبة</h1>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            القبض حسب تاريخ التسديد، والمستقطع حسب تاريخ التفعيل، والصرف حسب مصدر السحب
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || (isAdmin && !selectedAgentId)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {isExporting ? 'جاري التصدير...' : 'تصدير اكسل'}
          </button>
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
            تحديث
          </button>
        </div>
      </div>

      {isAdmin && (
        <div className="mb-4">
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">الوكيل</label>
          <select
            value={selectedAgentId}
            onChange={(e) => setSelectedAgentId(e.target.value)}
            className="w-full max-w-md px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm"
          >
            <option value="">اختر وكيلاً...</option>
            {adminAgents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.companyName || a.fullName || a.username}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">من تاريخ</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">إلى تاريخ</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">طريقة الدفع</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm min-w-[140px]"
          >
            <option value="">الكل</option>
            <option value={ActivationPaymentMethod.Cash}>كاش</option>
            <option value={ActivationPaymentMethod.Master}>ماستر</option>
            <option value={ActivationPaymentMethod.Deferred}>آجل</option>
            <option value={ActivationPaymentMethod.CustomerWallet}>محفظة الزبون</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-600 dark:text-gray-400 mb-1">التجميع</label>
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value as 'day' | 'month')}
            className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg dark:bg-gray-700 dark:text-white text-sm"
          >
            <option value="day">يومي</option>
            <option value="month">شهري</option>
          </select>
        </div>
        <button
          type="button"
          onClick={handleApply}
          disabled={isAdmin && !selectedAgentId}
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm disabled:opacity-50"
        >
          <CalendarDays className="h-4 w-4" />
          عرض الفترة
        </button>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 text-sm text-red-800 dark:text-red-200">
          {ApiService.showError(error)}
        </div>
      )}

      {isAdmin && !selectedAgentId ? (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 text-sm text-amber-800 dark:text-amber-200 mb-6">
          يرجى اختيار وكيل لعرض المحاسبة.
        </div>
      ) : (
        <ListPageWithFilters
          sidebar={
            showOperationalFilters ? (
              <OperationalFiltersSidebar
                regions={myRegions}
                resellers={filteredOperationalResellers}
                selectedRegionId={selectedOperationalRegionId}
                selectedResellerId={selectedOperationalResellerId}
                onRegionSelect={handleRegionSelect}
                onResellerSelect={handleResellerSelect}
              />
            ) : undefined
          }
        >
          {isLoading ? (
            <WifiLoaderComponent />
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <StatCard title="المستقطع من الرصيد" value={kpis?.balanceDeductionTotal ?? 0} icon={Wallet} color="blue" isAmount glass />
                <StatCard title="الأجور المحصلة" value={kpis?.serviceFeesCollected ?? 0} icon={Coins} color="teal" isAmount glass />
                <StatCard title="كاش باك الباقة المستحق" value={kpis?.cashbackAccrued ?? 0} icon={Gift} color="purple" isAmount glass />
                <StatCard title="الربح الكلي" value={kpis?.grossProfit ?? 0} icon={Receipt} color="green" isAmount glass />
                <StatCard title="وارد الكاش" value={kpis?.cashIncoming ?? 0} icon={Wallet} color="green" isAmount glass />
                <StatCard title="وارد الماستر" value={kpis?.masterIncoming ?? 0} icon={CreditCard} color="indigo" isAmount glass />
                <StatCard title="محفظة الزبون" value={kpis?.customerWalletIncoming ?? 0} icon={Wallet} color="orange" isAmount glass />
                <StatCard title="الآجل غير المسدد" value={kpis?.unpaidDeferredTotal ?? 0} icon={AlertTriangle} color="red" isAmount glass />
                <StatCard title="تحصيل الديون" value={kpis?.debtCollectionsTotal ?? 0} icon={Coins} color="yellow" isAmount glass />
                <StatCard title="ربح الاشتراك" value={kpis?.subscriptionProfit ?? 0} icon={Receipt} color="blue" isAmount glass />
                <StatCard title="كاش باك FiberX" value={kpis?.cashbackFiberxRecorded ?? 0} icon={Gift} color="teal" isAmount glass />
                <StatCard
                  title="الصافي بعد الصرف التشغيلي"
                  value={kpis?.netProfitAfterOperatingOutflows ?? 0}
                  icon={Wallet}
                  color="green"
                  isAmount
                  glass
                />
              </div>

              <div className="mb-4 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-gray-500 dark:text-gray-400">وارد مسدد حسب تاريخ التفعيل</div>
                  <div className="font-semibold text-gray-900 dark:text-white mt-1">
                    {formatNumber(kpis?.paidByActivationDateCount ?? 0)} تفعيل — اشتراك {formatNumber(kpis?.paidByActivationDateSubscription ?? 0)} — أجور {formatNumber(kpis?.paidByActivationDateFees ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-gray-500 dark:text-gray-400">مقارنة المستقطع مع السعر الأصلي</div>
                  <div className="font-semibold text-gray-900 dark:text-white mt-1">
                    أصلي {formatNumber(kpis?.originalPriceTotal ?? 0)} — فرق {formatNumber(kpis?.balanceDeductionOriginalPriceDiff ?? 0)}
                  </div>
                </div>
                <div className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
                  <div className="text-gray-500 dark:text-gray-400">شحن الرصيد خارج المصروف التشغيلي</div>
                  <div className="font-semibold text-gray-900 dark:text-white mt-1">
                    {formatNumber(kpis?.balanceTopUps ?? 0)} — صرف تشغيلي {formatNumber(kpis?.operatingOutflows ?? 0)}
                  </div>
                </div>
              </div>

              {(report?.alerts?.length ?? 0) > 0 && (
                <div className="mb-4 space-y-2">
                  {report?.alerts.map((alert) => (
                    <div
                      key={alert.code}
                      className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 text-sm text-amber-900 dark:text-amber-100"
                    >
                      {alert.message} ({formatNumber(alert.count)}
                      {alert.amount ? ` — ${formatNumber(alert.amount)}` : ''})
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-2 mb-4">
                {tabs.filter((item) => !item.hidden).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setTab(item.key)}
                    className={`px-3 py-2 rounded-lg text-sm ${
                      tab === item.key
                        ? 'bg-primary-600 text-white'
                        : 'border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
                {selectedPeriod && (
                  <button
                    type="button"
                    onClick={() => setSelectedPeriod(null)}
                    className="px-3 py-2 rounded-lg text-sm border border-amber-300 text-amber-800 dark:text-amber-200"
                  >
                    إلغاء يوم {selectedPeriod}
                  </button>
                )}
              </div>

              {tab === 'days' && (
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-right">الفترة</th>
                        <th className="px-3 py-2 text-right">التفعيلات</th>
                        <th className="px-3 py-2 text-right">المستقطع</th>
                        <th className="px-3 py-2 text-right">الأجور</th>
                        <th className="px-3 py-2 text-right">الكاش باك</th>
                        <th className="px-3 py-2 text-right">الاشتراك المقبوض</th>
                        <th className="px-3 py-2 text-right">ماستر مطابق</th>
                        <th className="px-3 py-2 text-right">تحصيل الديون</th>
                        <th className="px-3 py-2 text-right">الصرف المعتمد</th>
                        <th className="px-3 py-2 text-right">الصافي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(report?.periods ?? []).map((row) => (
                        <tr
                          key={row.label}
                          onClick={() => openPeriod(row)}
                          className="border-t border-gray-100 dark:border-gray-800 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/60"
                        >
                          <td className="px-3 py-2">{row.label}</td>
                          <td className="px-3 py-2">{formatNumber(row.activationCount)}</td>
                          <td className="px-3 py-2">{formatNumber(row.balanceDeduction)}</td>
                          <td className="px-3 py-2">{formatNumber(row.serviceFeesCollected)}</td>
                          <td className="px-3 py-2">{formatNumber(row.cashbackAccrued)}</td>
                          <td className="px-3 py-2">{formatNumber(row.paidSubscription)}</td>
                          <td className="px-3 py-2">{formatNumber(row.masterMatchedIncoming)}</td>
                          <td className="px-3 py-2">{formatNumber(row.debtCollections)}</td>
                          <td className="px-3 py-2">{formatNumber(row.approvedOutflows)}</td>
                          <td className="px-3 py-2 font-medium">{formatNumber(row.net)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'paid' && (
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                    <table className="min-w-full text-sm">
                      <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                        <tr>
                          <th className="px-3 py-2 text-right">المجمع</th>
                          <th className="px-3 py-2 text-right">الرسيلر</th>
                          <th className="px-3 py-2 text-right">المشترك</th>
                          <th className="px-3 py-2 text-right">اسم المستخدم</th>
                          <th className="px-3 py-2 text-right">سعر الوكيل</th>
                          <th className="px-3 py-2 text-right">مبلغ الاشتراك</th>
                          <th className="px-3 py-2 text-right">الأجور</th>
                          <th className="px-3 py-2 text-right">تاريخ التفعيل</th>
                          <th className="px-3 py-2 text-right">تاريخ التسديد</th>
                          <th className="px-3 py-2 text-right">الدفع</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paidRows.map((row) => (
                          <tr key={row.renewalId} className="border-t border-gray-100 dark:border-gray-800">
                            <td className="px-3 py-2">{row.regionName}</td>
                            <td className="px-3 py-2">{row.resellerName}</td>
                            <td className="px-3 py-2">{row.subscriberName}</td>
                            <td className="px-3 py-2">{row.username}</td>
                            <td className="px-3 py-2">{formatNumber(row.agentCost)}</td>
                            <td className="px-3 py-2">{formatNumber(row.subscriptionAmount)}</td>
                            <td className="px-3 py-2">{formatNumber(row.serviceFeesAmount)}</td>
                            <td className="px-3 py-2">{formatDate(row.activationDate)}</td>
                            <td className="px-3 py-2">
                              {row.paymentDate ? formatDate(row.paymentDate) : '—'}
                              {row.paymentOutsideFilter && (
                                <span className="mr-2 text-xs text-amber-700 dark:text-amber-300">تسديد خارج الفلتر</span>
                              )}
                              {row.activationOutsideFilter && (
                                <span className="mr-2 text-xs text-amber-700 dark:text-amber-300">تفعيل خارج الفلتر</span>
                              )}
                            </td>
                            <td className="px-3 py-2">{row.paymentMethodLabel}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {debtRows.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                      <div className="px-3 py-2 text-sm font-medium bg-gray-50 dark:bg-gray-800">تحصيل الديون</div>
                      <table className="min-w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                          <tr>
                            <th className="px-3 py-2 text-right">المشترك</th>
                            <th className="px-3 py-2 text-right">التصنيف</th>
                            <th className="px-3 py-2 text-right">المبلغ</th>
                            <th className="px-3 py-2 text-right">تاريخ القبض</th>
                            <th className="px-3 py-2 text-right">الدفع</th>
                          </tr>
                        </thead>
                        <tbody>
                          {debtRows.map((row) => (
                            <tr key={row.paymentId} className="border-t border-gray-100 dark:border-gray-800">
                              <td className="px-3 py-2">{row.subscriberName || row.username}</td>
                              <td className="px-3 py-2">{row.category}</td>
                              <td className="px-3 py-2">{formatNumber(row.amount)}</td>
                              <td className="px-3 py-2">
                                {formatDate(row.paymentDate)}
                                {row.activationOutsideFilter && (
                                  <span className="mr-2 text-xs text-amber-700 dark:text-amber-300">تفعيل خارج الفلتر</span>
                                )}
                              </td>
                              <td className="px-3 py-2">{row.paymentMethodLabel}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {tab === 'master' && (
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-right">المصدر</th>
                        <th className="px-3 py-2 text-right">المشترك</th>
                        <th className="px-3 py-2 text-right">المسجل</th>
                        <th className="px-3 py-2 text-right">مبلغ التحويل</th>
                        <th className="px-3 py-2 text-right">رقم الحركة</th>
                        <th className="px-3 py-2 text-right">المحول</th>
                        <th className="px-3 py-2 text-right">الصورة</th>
                        <th className="px-3 py-2 text-right">المطابقة</th>
                      </tr>
                    </thead>
                    <tbody>
                      {masterRows.map((row) => (
                        <tr key={`${row.source}-${row.sourceId}`} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{row.source}</td>
                          <td className="px-3 py-2">{row.subscriberName || row.username}</td>
                          <td className="px-3 py-2">{formatNumber(row.recordedAmount)}</td>
                          <td className="px-3 py-2">{row.transferAmount != null ? formatNumber(row.transferAmount) : '—'}</td>
                          <td className="px-3 py-2">{row.transferNumber || '—'}</td>
                          <td className="px-3 py-2">{row.senderName || '—'}</td>
                          <td className="px-3 py-2">
                            {row.invoiceImageUrl ? (
                              <a href={row.invoiceImageUrl} target="_blank" rel="noreferrer" className="text-primary-600">
                                عرض
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-3 py-2">{row.matched ? 'مطابق' : row.mismatchReason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'outflows' && showOutflows && (
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-right">النوع</th>
                        <th className="px-3 py-2 text-right">المصدر</th>
                        <th className="px-3 py-2 text-right">المجمع</th>
                        <th className="px-3 py-2 text-right">البيان</th>
                        <th className="px-3 py-2 text-right">المبلغ</th>
                        <th className="px-3 py-2 text-right">التاريخ</th>
                        <th className="px-3 py-2 text-right">الحالة</th>
                        <th className="px-3 py-2 text-right">يدخل الصافي</th>
                      </tr>
                    </thead>
                    <tbody>
                      {outflowRows.map((row, index) => (
                        <tr key={`${row.kind}-${row.date}-${index}`} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{row.kindLabel}</td>
                          <td className="px-3 py-2">{row.source}</td>
                          <td className="px-3 py-2">{row.regionName || '—'}</td>
                          <td className="px-3 py-2">{row.description}</td>
                          <td className="px-3 py-2">{formatNumber(row.amount)}</td>
                          <td className="px-3 py-2">{formatDate(row.date)}</td>
                          <td className="px-3 py-2">
                            {row.status}
                            {row.whatsAppSent ? ' — واتساب' : ''}
                          </td>
                          <td className="px-3 py-2">{row.countsInNet ? 'نعم' : 'لا'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {tab === 'courtesies' && (
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                      <tr>
                        <th className="px-3 py-2 text-right">المشترك</th>
                        <th className="px-3 py-2 text-right">اسم المستخدم</th>
                        <th className="px-3 py-2 text-right">المجمع</th>
                        <th className="px-3 py-2 text-right">الرسيلر</th>
                        <th className="px-3 py-2 text-right">الباقة</th>
                        <th className="px-3 py-2 text-right">تاريخ التفعيل</th>
                        <th className="px-3 py-2 text-right">ملاحظات</th>
                      </tr>
                    </thead>
                    <tbody>
                      {courtesyRows.map((row) => (
                        <tr key={row.renewalId} className="border-t border-gray-100 dark:border-gray-800">
                          <td className="px-3 py-2">{row.subscriberName}</td>
                          <td className="px-3 py-2">{row.username}</td>
                          <td className="px-3 py-2">{row.regionName}</td>
                          <td className="px-3 py-2">{row.resellerName}</td>
                          <td className="px-3 py-2">{row.profileName || '—'}</td>
                          <td className="px-3 py-2">{formatDate(row.activationDate)}</td>
                          <td className="px-3 py-2">{row.notes || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </ListPageWithFilters>
      )}
    </div>
  );
};

export default AccountingPage;
