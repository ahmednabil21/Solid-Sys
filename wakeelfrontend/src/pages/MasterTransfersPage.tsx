import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CreditCard, Image as ImageIcon, X } from 'lucide-react';
import { apiService } from '../services/api';
import { Agent, MasterTransferItem, UserRole } from '../types';
import { useAuth } from '../contexts/AuthContext';
import { useDigits } from '../contexts/DigitsContext';
import Pagination from '../components/Pagination';
import PageSearchDateFilterBar from '../components/filters/PageSearchDateFilterBar';
import { STANDARD_PAGE_SIZE_OPTIONS } from '../constants/pagination';

function resolveImageUrl(url?: string | null): string {
  if (!url) return '';
  const u = url.trim();
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('/wakeel/')) return u;
  if (u.startsWith('/uploads/')) return `/wakeel${u}`;
  return u.startsWith('/') ? `/wakeel${u}` : `/wakeel/uploads/${u}`;
}

function isPdfUrl(url: string): boolean {
  return /\.pdf($|\?)/i.test(url);
}

const MasterTransfersPage: React.FC = () => {
  const { user } = useAuth();
  const { formatNumber, formatDate } = useDigits();
  const isAdmin = user?.role === UserRole.Admin;

  const [searchTerm, setSearchTerm] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [appliedFromDate, setAppliedFromDate] = useState('');
  const [appliedToDate, setAppliedToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(STANDARD_PAGE_SIZE_OPTIONS[0]);
  const [selectedAgentId, setSelectedAgentId] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');

  const { data: agentsResponse } = useQuery({
    queryKey: ['agents', 'master-transfers', 1, 200],
    queryFn: () => apiService.getAllAgents({ page: 1, pageSize: 200 }),
    enabled: isAdmin,
  });
  const agents = useMemo(() => agentsResponse?.data ?? [], [agentsResponse]);

  const effectiveAgentId = isAdmin ? selectedAgentId : undefined;
  const canFetch = !isAdmin || !!effectiveAgentId;

  const { data, isLoading, error } = useQuery({
    queryKey: [
      'master-transfers',
      effectiveAgentId ?? 'me',
      page,
      pageSize,
      appliedSearch,
      appliedFromDate,
      appliedToDate,
    ],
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

  const rows: MasterTransferItem[] = data?.data ?? [];
  const totalItems = data?.totalItems ?? 0;
  const totalPages = data?.totalPages ?? 0;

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <CreditCard className="h-7 w-7 text-primary-600" />
            تحويلات الماستر
          </h1>
          <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
            تفعيلات طريقة الدفع ماستر مع صورة فاتورة التحويل
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
            الوكيل
          </label>
          <select
            value={selectedAgentId}
            onChange={(e) => {
              setSelectedAgentId(e.target.value);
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
        onApply={applyFilters}
        searchPlaceholder="بحث بالاسم أو المستخدم أو رقم الإيصال..."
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
                    تاريخ التفعيل
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    تاريخ الانتهاء
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    صورة الماستر
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
                    مبلغ التحويل (الاشتراك)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {rows.map((row) => {
                  const imgUrl = resolveImageUrl(row.masterInvoiceImageUrl);
                  return (
                    <tr key={row.renewalId} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {row.subscriberName || '—'}
                        </div>
                        {row.username && (
                          <div className="text-xs text-gray-500 dark:text-gray-400">{row.username}</div>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {formatDate(row.renewalDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                        {formatDate(row.newExpirationDate)}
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
                              />
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400">لا توجد صورة</span>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900 dark:text-white">
                        {formatNumber(row.transferAmount ?? 0, { suffix: ' د.ع' })}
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
                <iframe title="فاتورة الماستر" src={previewUrl} className="w-full h-[70vh] rounded" />
              ) : (
                <img
                  src={previewUrl}
                  alt={previewName}
                  className="max-w-full max-h-[75vh] object-contain rounded"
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
