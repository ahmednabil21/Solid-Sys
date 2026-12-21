import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, CreditCard, HandCoins } from 'lucide-react';
import { apiService } from '../services/api';
import { Agent, MasterTransferDisbursement, UserRole } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useDigits } from '../contexts/DigitsContext';
import Pagination from '../components/Pagination';
import PageSearchDateFilterBar from '../components/filters/PageSearchDateFilterBar';
import { STANDARD_PAGE_SIZE_OPTIONS } from '../constants/pagination';

const MASTER_TRANSFERS_AGENT_KEY = 'wakeel_master_transfers_agentId';

const MasterTransferDisbursementsPage: React.FC = () => {
  const { user } = useAuth();
  const { formatNumber, formatDate } = useDigits();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isAdmin = user?.role === UserRole.Admin;

  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(STANDARD_PAGE_SIZE_OPTIONS[0]);
  const [selectedAgentId, setSelectedAgentId] = useState(() => {
    const fromQuery = searchParams.get('agentId') || '';
    if (fromQuery) return fromQuery;
    if (typeof window === 'undefined') return '';
    return sessionStorage.getItem(MASTER_TRANSFERS_AGENT_KEY) || '';
  });

  const { data: agentsResponse } = useQuery({
    queryKey: ['agents', 'master-transfer-disbursements', 1, 200],
    queryFn: () => apiService.getAllAgents({ page: 1, pageSize: 200 }),
    enabled: isAdmin,
  });
  const agents = useMemo(() => agentsResponse?.data ?? [], [agentsResponse]);

  const effectiveAgentId = isAdmin ? selectedAgentId : undefined;
  const canFetch = !isAdmin || !!effectiveAgentId;

  const { data, isLoading, error } = useQuery({
    queryKey: [
      'master-transfer-disbursements',
      effectiveAgentId ?? 'me',
      page,
      pageSize,
      appliedSearch,
      appliedFromDate,
      appliedToDate,
    ],
    queryFn: () =>
      apiService.getMasterTransferDisbursements({
        page,
        pageSize,
        searchTerm: appliedSearch || undefined,
        fromDate: appliedFromDate || undefined,
        toDate: appliedToDate || undefined,
        agentId: effectiveAgentId || undefined,
      }),
    enabled: canFetch,
  });

  const rows = useMemo<MasterTransferDisbursement[]>(() => data?.data ?? [], [data?.data]);
  const totalItems = data?.totalItems ?? 0;
  const totalPages = data?.totalPages ?? 0;
  const totalDisbursed = data?.totalMasterDisbursementAmount ?? data?.totalAmount ?? 0;
  const grossTransfers = data?.grossMasterTransferAmount ?? 0;
  const netTransfers = data?.totalMasterTransferAmount ?? 0;

  const applyFilters = () => {
    setAppliedSearch(searchTerm.trim());
    setAppliedFromDate(fromDate);
    setAppliedToDate(toDate);
    setPage(1);
  };

  const transfersPath = `/admin/master-transfers`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <HandCoins className="h-7 w-7 text-amber-600" />
            سجل مصروفات الماستر
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            صرفيات تُطرح من إجمالي تحويلات الماستر
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(transfersPath)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-100"
        >
          <ArrowRight className="h-4 w-4" />
          العودة للتحويلات
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => navigate(transfersPath)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100"
        >
          <CreditCard className="h-4 w-4" />
          التحويلات
        </button>
        <button
          type="button"
          className="px-4 py-2 rounded-md text-sm font-medium bg-amber-600 text-white"
        >
          سجل المصروفات
        </button>
      </div>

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
              if (value) {
                sessionStorage.setItem(MASTER_TRANSFERS_AGENT_KEY, value);
                setSearchParams({ agentId: value });
              } else {
                sessionStorage.removeItem(MASTER_TRANSFERS_AGENT_KEY);
                setSearchParams({});
              }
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

      {canFetch && !isLoading && !error && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">عدد سجلات الصرف</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(totalItems)}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4">
            <p className="text-xs text-amber-700 dark:text-amber-300">إجمالي المصروف</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(totalDisbursed, { suffix: ' د.ع' })}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">إجمالي التحويلات</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(grossTransfers, { suffix: ' د.ع' })}
            </p>
          </div>
          <div className="rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <p className="text-xs text-gray-500 dark:text-gray-400">الصافي بعد الصرف</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900 dark:text-white">
              {formatNumber(netTransfers, { suffix: ' د.ع' })}
            </p>
          </div>
        </div>
      )}

      <PageSearchDateFilterBar
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        fromDate={fromDate}
        toDate={toDate}
        onFromDateChange={setFromDate}
        onToDateChange={setToDate}
        fromLabel="تاريخ الصرف من"
        toLabel="تاريخ الصرف إلى"
        onApply={applyFilters}
        searchPlaceholder="بحث باسم المستلم أو السبب..."
      />

      <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
        {!canFetch ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">
            يرجى اختيار الوكيل لعرض سجلات الصرف.
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">جاري التحميل...</div>
        ) : error ? (
          <div className="p-8 text-center text-red-600 dark:text-red-400">تعذر تحميل البيانات.</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-gray-500 dark:text-gray-400">لا توجد سجلات صرف.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900/40">
                <tr>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    التاريخ
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    اسم المستلم
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    السبب
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    مبلغ الصرف
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {formatDate(row.disbursementDate)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-white">
                      {row.recipientName}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-white">{row.reason}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                      {formatNumber(row.amount, { suffix: ' د.ع' })}
                    </td>
                  </tr>
                ))}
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
    </div>
  );
};

export default MasterTransferDisbursementsPage;
