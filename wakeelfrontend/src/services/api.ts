import axios, { AxiosInstance, AxiosResponse } from 'axios';

import { 
  LoginRequest, 
  LoginResponse, 
  User, 
  UserCreateRequest, 
  UserUpdateRequest,
  Agent,
  AgentCreateRequest,
  AgentUpdateRequest,
  UpdateMyCredentialsRequest,
  SasActivationLinkResponse,
  PaginatedResponse,
  AgentsListResponse,
  PaginationParams,
  DebtsListParams,
  Profile,
  ProfileCreateRequest,
  ProfileUpdateRequest,
  ProfileListParams,
  Material,
  MaterialCreateRequest,
  MaterialUpdateRequest,
  MaterialDisburseRequest,
  MaterialDisbursement,
  MaterialDisbursementsResponse,
  MaterialReturnRequest,
  Subscriber,
  SubscriberCreateRequest,
  SubscriberUpdateRequest,
  SubscriberInfo,
  SubscriberAppLoginResponse,
  SubscriberAppMeResponse,
  SubscriberAppRenewalDto,
  SubscriberMaintenanceRequestCreate,
  SubscriberMaintenanceRequestDto,
  AgentSubscriberMaintenanceRequestDto,
  DashboardStats,
  SubscribersDashboardStats,
  RenewalReceipt,
  RenewalHistory,
  RenewalData,
  MasterTransferItem,
  MasterTransferDisbursement,
  PaymentStatus,
  ActivationPaymentMethod,
  RenewalActivationChannel,
  SubscriptionType,
  SubscriptionStatus,
  Debt,
  DebtsListResponse,
  DebtCreateRequest,
  DebtUpdateRequest,
  DebtPaymentRequest,
  ProfitStats,
  DateRangeRequest,
  DailyAccountResponse,
  AccountsResponse,
  AccountsListParams,
  AccountsExportParams,
  AccountsLedgerKind,
  MonthlyReportResponse,
  MonthlyReportListParams,
  IsolatedMonthlyAccountsResponse,
  IsolatedMonthlyAccountsListParams,
  AccountingReconciliationParams,
  AccountingReconciliationResponse,
  DailyHandoverCreateRequest,
  DailyHandoverUpdateRequest,
  DailyHandoverRecipient,
  AgentRenewalRequest,
  AgentSubscriptionCheck,
  ExcelImportAgent,
  ExcelImportResponse,
  PinCardPricing,
  PinCardPricingUpdateRequest,
  PinCardUnused,
  PinCardActivation,
  PinCardImportResult,
  CallTicket,
  CallTicketCreateRequest,
  CallCenterPageResponse,
  CallCenterSubscriberOption,
  CallCenterSubscriberStat,
  CallContactType,
  ActivityLogItem,
  ActivityType,
  ActivityTypeOption,
  ReceiptHandoverContext,
  ReceiptHandoverCreateRequest,
  ReceiptHandoverRecord,
  ReceiptHandoverReseller,
  AgentEmployeeCreateRequest,
  AgentEmployeeUpdateRequest,
  EmployeePermissionCatalog,
  EmployeePagePermissionSet,
  UserRole,
  SystemMessageResponse,
  SystemMessageCreateRequest,
  MessageTemplateResponse,
  SasSyncRequest,
  SasSyncResponse,
  SasSyncUsingSavedCredentialsResponse,
  SyncSubscribersRequest,
  SyncSubscribersResponse,
  CashbackTransactionsRequest,
  CashbackTransactionsResponse,
  CashbackSynchronizationFtthResponse,
  CashbackSubscriberZonesResponse,
  CashbackPackageDto,
  CashbackTransactionRecordDto,
  CashbackRecordRealTotalUpdateRequest,
  CashbackExpectedTotalUpdateRequest,
  CashbackExpectedTotalUpdateResponse,
  CashbackFetchBody,
  CustomerInvoiceCustomerCreateDto,
  CustomerInvoiceCustomerDto,
  CustomerInvoiceCustomerUpdateDto,
  CustomerInvoiceDetailDto,
  CustomerInvoicePayDebtRequest,
  CustomerInvoiceRecordCreateDto,
  CustomerInvoiceRecordDto,
  CustomerInvoicesListResponse,
  CustomerInvoiceSendWhatsAppResponse,
  CustomerInvoiceStatisticsDto,
  UpdateSubscriptionRequest,
  UpdateSubscriptionResponse,
  SaveSubscriberFromSyncRequest,
  SasSyncFromDataRequest,
  SasCredentialsItem,
  AgentResellerCredentialsDto,
  BalanceTopUpRequest,
  BalanceTopUpUpdateRequest,
  BalanceTopUpResponse,
  AgentBalanceTopUp,
  BalanceTopUpsPageResponse,
  AgentBalanceDetail,
  OfficeExpense,
  OfficeExpenseCreateRequest,
  OfficeExpenseUpdateRequest,
  ExpenseWithdrawalRequest,
  ExpenseWithdrawalCreateRequest,
  ExpenseWithdrawalCreateResponse,
  ExpenseProfitSummary,
  SalarySheetEntry,
  SalarySheetEntryCreateRequest,
  SalarySheetEntryUpdateRequest,
  SalaryDeductionCreateRequest,
  SalaryDeductionUpdateRequest,
  SalaryAdvanceCreateRequest,
  SalaryAdvanceUpdateRequest,
  SalarySheetListResponse,
  SyncUploadRequestDto,
  SyncUploadResponseDto,
  SyncContextResponseDto,
  AppSettingsResponse,
  AppSettingsUpdateRequest,
  AgentAnnouncementDto,
  AgentAnnouncementCreateRequest,
  AgentReseller,
  AgentResellerCreateRequest,
  AgentResellerUpdateRequest,
  AgentRegion,
  AgentRegionCreateRequest,
  AgentRegionUpdateRequest,
  WhatsAppBroadcastPreview,
  WhatsAppBroadcastJob,
  ServiceFees,
  ServiceFeesCreateRequest,
  ServiceFeesUpdateRequest,
  ResellerWhatsAppSessionRequest,
  RegionWhatsAppSessionRequest,
  MainAgentDashboardDto,
  AgentRegistrationRequest,
  AgentRegistrationRegisterResponse,
  AgentRegistrationApproveRequest,
  AgentRegistrationApproveResponse,
  FtthSubscribersExportBody,
  FtthSubscribersExportResponse,
  FtthSubscribersImportResponse,
  SasSubscribersExportBody,
  SasSubscribersExportResponse,
  SasSubscribersImportResponse,
  WhatsAppDeviceResponse,
  WhatsAppPairCodeResponse,
  WhatsAppStatusResponse,
} from '../types';
import { getNumberLocale } from '../utils/localeDigits';
import { createCashbackReportXlsxBlob } from '../utils/excelExport';

/** عندما يعيد السيرفر JSON بدلاً من ملف xlsx (نفس جسم الـ fetch) — نبني ملفاً محلياً حتى لا يفشل التنزيل. */
function cashBackRowDate(v: unknown): string {
  if (v == null || v === '') return '';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('ar-IQ');
}

/**
 * GET /Renewals قد يعيد حقولاً بصيغة PascalCase (.NET) — نملأ الحقول camelCase لتصدير Excel والواجهات.
 */
function normalizeRenewalReceiptFromApi(raw: unknown): RenewalReceipt {
  if (raw == null || typeof raw !== 'object') {
    return raw as RenewalReceipt;
  }
  const r = raw as Record<string, unknown>;
  const str = (camel: string, pascal: string, ...alts: string[]) => {
    const v =
      r[camel] ??
      r[pascal] ??
      alts.map((k) => r[k]).find((x) => x != null && x !== '');
    return v == null ? '' : String(v);
  };
  const num = (camel: string, pascal: string) => {
    const v = r[camel] ?? r[pascal];
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };
  const serviceFeesIdRaw = r.serviceFeesId ?? r.ServiceFeesId;
  return {
    ...(r as unknown as RenewalReceipt),
    subscriberName: str('subscriberName', 'SubscriberName'),
    subscriberPhone: str('subscriberPhone', 'SubscriberPhone', 'phoneNumber', 'PhoneNumber'),
    subscriberUsername:
      (r.subscriberUsername ??
        r.SubscriberUsername ??
        r.username ??
        r.Username ??
        null) as string | null | undefined,
    subscriberWiFiCode:
      (r.subscriberWiFiCode ?? r.SubscriberWiFiCode ?? null) as string | null | undefined,
    subscriberId: str('subscriberId', 'SubscriberId'),
    serviceFeesId: serviceFeesIdRaw == null || serviceFeesIdRaw === '' ? null : String(serviceFeesIdRaw),
    serviceFeesName: (r.serviceFeesName ?? r.ServiceFeesName ?? null) as string | null | undefined,
    serviceFeesPrice: num('serviceFeesPrice', 'ServiceFeesPrice'),
    serviceFeesAmountPaid: num('serviceFeesAmountPaid', 'ServiceFeesAmountPaid'),
    serviceFeesRemainingAmount: num('serviceFeesRemainingAmount', 'ServiceFeesRemainingAmount'),
    performedByFullName: (r.performedByFullName ?? r.PerformedByFullName ?? null) as string | null | undefined,
    receiptIssueDate: (r.receiptIssueDate ?? r.ReceiptIssueDate ?? r.issueDate ?? r.IssueDate ?? null) as
      | string
      | null
      | undefined,
  };
}

function buildCashbackXlsxBlobFromJson(res: CashbackTransactionsResponse): Blob {
  const headers = [
    'اسم المشترك',
    'نوع التفعيل',
    'نسبة الربح',
    'سعر الاشتراك',
    'الباقة',
    'الوكيل',
    'المنطقة',
    'من تاريخ',
    'إلى تاريخ',
    'اسم المستخدم',
  ];
  const rows = (res.rows ?? []) as Record<string, unknown>[];
  const planProfitStats = new Map<string, { profitPerActivation: number; activations: number }>();
  const dataRows: (string | number)[][] = rows.map((r) => [
    String(r.subscriberName ?? ''),
    String(r.activationType ?? ''),
    r.profitPerActivation != null ? Number(r.profitPerActivation) : '',
    r.planPrice != null ? Number(r.planPrice) : '',
    String(r.subscriptionName ?? ''),
    String(r.agentName ?? ''),
    String(r.zoneId ?? ''),
    cashBackRowDate(r.subscriptionStartsAt),
    cashBackRowDate(r.subscriptionEndsAt),
    String(r.deviceUsername ?? ''),
  ]);
  for (const r of rows) {
    const name = String(r.subscriptionName ?? '').trim();
    const profit = Number(r.profitPerActivation ?? 0);
    if (!name || Number.isNaN(profit) || profit <= 0) continue;
    const prev = planProfitStats.get(name);
    if (prev) {
      prev.activations += 1;
    } else {
      planProfitStats.set(name, { profitPerActivation: profit, activations: 1 });
    }
  }
  const aoa: (string | number)[][] = [headers, ...dataRows];
  aoa.push([]);
  aoa.push(['مجموع التفعيلات:', res.totalActivations ?? '']);
  aoa.push(['مجموع تفعيلات من محفظة الوكيل', res.agentWalletActivations ?? '']);
  aoa.push(['مجموع التفعيلات من تطبيق الوطني او ماستر', res.subscriberOrMasterActivations ?? '']);
  planProfitStats.forEach((stat, subscriptionName) => {
    aoa.push([`مجموع التفعيلات ${subscriptionName}`, stat.activations]);
    aoa.push([`الربح ${stat.profitPerActivation} × ${stat.activations}`, stat.profitPerActivation * stat.activations]);
  });
  let excelGrandTotal = 0;
  for (const row of rows) {
    const p = Number((row as { profitPerActivation?: unknown }).profitPerActivation ?? 0);
    if (!Number.isNaN(p)) excelGrandTotal += p;
  }
  aoa.push(['مبلغ الراجع الكلي', excelGrandTotal]);
  return createCashbackReportXlsxBlob(aoa, 'تقرير الكاش باك', {
    colWidths: [28, 14, 12, 14, 24, 14, 18, 18, 18, 18],
  });
}

class ApiService {
  private api: AxiosInstance;

  // دالة لترجمة رسائل الخطأ إلى العربية
  private translateError(error: any): string {
    // معالجة رسائل ModelState (أخطاء التحقق)
    if (error.response?.data?.errors) {
      const errors = error.response.data.errors;
      const errorMessages: string[] = [];
      
      // جمع جميع رسائل الخطأ
      for (const field in errors) {
        if (Array.isArray(errors[field])) {
          errorMessages.push(...errors[field]);
        }
      }
      
      // إرجاع الرسائل مجمعة
      if (errorMessages.length > 0) {
        return errorMessages.join('\n');
      }
    }
    
    // رسالة نصية مباشرة في body (مثل BadRequest("نص") في .NET)
    const data = error.response?.data;
    if (typeof data === 'string' && data.trim()) {
      return data.trim();
    }
    // ProblemDetails أو غيره: حقل detail
    if (data?.detail && typeof data.detail === 'string' && data.detail.trim()) {
      return data.detail.trim();
    }
    // إذا كان الخطأ يحتوي على رسالة باللغة العربية، استخدمها
    if (data?.message) {
      const message = typeof data.message === 'string' ? data.message : String(data.message);
      
      // قائمة بالرسائل الشائعة وترجماتها
      const errorTranslations: { [key: string]: string } = {
        // رسائل المصادقة
        'Invalid credentials': 'بيانات الدخول غير صحيحة',
        'User not found': 'المستخدم غير موجود',
        'Invalid token': 'رمز المصادقة غير صالح',
        'Token expired': 'انتهت صلاحية رمز المصادقة',
        'Unauthorized': 'غير مخول للوصول',
        'Forbidden': 'ممنوع الوصول',
        'اسم المستخدم أو كلمة المرور غير صحيحة': 'اسم المستخدم أو كلمة المرور غير صحيحة',
        'اسم المستخدم أو كلمة السر غير صحيحة': 'اسم المستخدم أو كلمة السر غير صحيحة',
        'غير مصرح': 'غير مصرح',
        'غير مصرح للوصول': 'غير مصرح للوصول',
        
        // رسائل التحقق
        'Validation failed': 'فشل في التحقق من البيانات',
        'Required field': 'هذا الحقل مطلوب',
        'Invalid email': 'البريد الإلكتروني غير صالح',
        'Invalid phone number': 'رقم الهاتف غير صالح',
        'Password too short': 'كلمة المرور قصيرة جداً',
        'Username already exists': 'اسم المستخدم موجود بالفعل',
        'Email already exists': 'البريد الإلكتروني موجود بالفعل',
        
        // رسائل قاعدة البيانات
        'Database error': 'خطأ في قاعدة البيانات',
        'Record not found': 'السجل غير موجود',
        'Duplicate entry': 'هذا السجل موجود بالفعل',
        'Foreign key constraint': 'خطأ في العلاقات بين الجداول',
        'Got timeout reading communication packets': 'انتهت مهلة الاتصال بقاعدة البيانات على السيرفر. جرّب مرة أخرى أو تأكد من تشغيل قاعدة البيانات.',
        'timeout reading communication packets': 'انتهت مهلة الاتصال بقاعدة البيانات على السيرفر. جرّب مرة أخرى أو تأكد من تشغيل قاعدة البيانات.',
        
        // رسائل الملفات
        'File not found': 'الملف غير موجود',
        'File too large': 'حجم الملف كبير جداً',
        'Invalid file type': 'نوع الملف غير مدعوم',
        'Upload failed': 'فشل في رفع الملف',
        'No file uploaded': 'لم يتم رفع ملف',
        'Only Excel files (.xlsx, .xls) are allowed': 'يُسمح فقط بملفات Excel (.xlsx, .xls)',
        
        // رسائل الشبكة
        'Network error': 'خطأ في الشبكة',
        'Connection timeout': 'انتهت مهلة الاتصال',
        'Server error': 'خطأ في الخادم',
        'Service unavailable': 'الخدمة غير متاحة',
        
        // رسائل خاصة بالتطبيق - الوكلاء
        'Agent not found': 'الوكيل غير موجود',
        'الوكيل غير موجود': 'الوكيل غير موجود',
        'لا يمكن حذف الوكيل الذي قام بإنشاء وكلاء آخرين': 'لا يمكن حذف الوكيل الذي قام بإنشاء وكلاء آخرين. يرجى إعادة تعيين أو حذف الوكلاء التابعين أولاً.',
        'لا يمكن حذف الوكيل الذي لديه مشتركين': 'لا يمكن حذف الوكيل الذي لديه مشتركين. يرجى إعادة تعيين أو حذف المشتركين أولاً.',
        'لا يمكن حذف الوكيل الذي لديه ملفات شخصية': 'لا يمكن حذف الوكيل الذي لديه ملفات شخصية. يرجى حذف الملفات الشخصية أولاً.',
        'حدث خطأ أثناء حذف الوكيل': 'حدث خطأ أثناء حذف الوكيل',
        
        // رسائل خاصة بالتطبيق - المشتركين
        'Subscriber not found': 'المشترك غير موجود',
        'المشترك غير موجود': 'المشترك غير موجود',
        'الملف الشخصي غير موجود': 'الملف الشخصي غير موجود',
        'الملف الشخصي بالمعرف': 'الملف الشخصي بالمعرف المحدد غير موجود أو لا ينتمي إلى هذا الوكيل',
        'رقم الهاتف موجود بالفعل في النظام': 'رقم الهاتف المحدد موجود بالفعل في النظام',
        'حدث خطأ أثناء إنشاء المشترك': 'حدث خطأ أثناء إنشاء المشترك',
        'حدث خطأ أثناء جلب معلومات المشترك': 'حدث خطأ أثناء جلب معلومات المشترك',
        
        // رسائل خاصة بالتطبيق - الديون
        'Debt not found': 'الدين غير موجود',
        'الدين غير موجود': 'الدين غير موجود',
        
        // رسائل خاصة بالتطبيق - المستخدمين
        'Only agents can view their subscribers': 'يمكن للوكلاء فقط عرض مشتركيهم',
        'Agents can only create Subscriber users': 'يمكن للوكلاء فقط إنشاء مستخدمين من نوع المشترك',
        'المستخدم غير موجود': 'المستخدم غير موجود',
        'Subscriber not found or not authorized to view': 'المشترك غير موجود أو غير مخول للعرض',
        'Subscriber not found or not authorized to update': 'المشترك غير موجود أو غير مخول للتحديث',
        
        // رسائل خاصة بالتطبيق - التجديدات
        'Renewal not found': 'التجديد غير موجود',
        'التجديد غير موجود': 'التجديد غير موجود',
        'Receipt not found': 'الإيصال غير موجود',
        'الإيصال غير موجود': 'الإيصال غير موجود',
        'الملف الشخصي لا ينتمي إلى هذا الوكيل': 'الملف الشخصي لا ينتمي إلى هذا الوكيل',
        'حدث خطأ أثناء تصدير البيانات': 'حدث خطأ أثناء تصدير البيانات',
        
        // رسائل خاصة بالتطبيق - الباقات
        'Profile not found': 'الباقة غير موجودة',
        'الباقة غير موجودة': 'الباقة غير موجودة',
        
        // رسائل خاصة بالتطبيق - الفواتير
        'الفاتورة غير موجودة': 'الفاتورة غير موجودة',
        
        // رسائل خاصة بالتطبيق - الاستيراد
        'معرف الوكيل مطلوب للمدير': 'معرف الوكيل مطلوب للمدير',
        'لم يتم العثور على ورقة عمل في ملف Excel': 'لم يتم العثور على ورقة عمل في ملف Excel',
        'ملف Excel يجب أن يحتوي على الأقل صف رؤوس وصف بيانات واحد': 'ملف Excel يجب أن يحتوي على الأقل صف رؤوس وصف بيانات واحد',
        
        // رسائل التحقق من DTOs
        'اسم المستخدم مطلوب': 'اسم المستخدم مطلوب',
        'اسم المستخدم يجب أن يكون أقل من 100 حرف': 'اسم المستخدم يجب أن يكون أقل من 100 حرف',
        'الاسم الكامل مطلوب': 'الاسم الكامل مطلوب',
        'الاسم الكامل يجب أن يكون أقل من 200 حرف': 'الاسم الكامل يجب أن يكون أقل من 200 حرف',
        'كلمة السر مطلوبة': 'كلمة السر مطلوبة',
        'كلمة السر يجب أن تكون على الأقل 4 أحرف': 'كلمة السر يجب أن تكون على الأقل 4 أحرف',
        'اسم الشركة مطلوب': 'اسم الشركة مطلوب',
        'اسم الشركة يجب أن يكون أقل من 200 حرف': 'اسم الشركة يجب أن يكون أقل من 200 حرف',
        'رقم الهاتف يجب أن يكون أقل من 20 رقم': 'رقم الهاتف يجب أن يكون أقل من 20 رقم',
        'العنوان يجب أن يكون أقل من 500 حرف': 'العنوان يجب أن يكون أقل من 500 حرف',
        'الاسم الأول مطلوب': 'الاسم الأول مطلوب',
        'الاسم الأول يجب أن يكون أقل من 100 حرف': 'الاسم الأول يجب أن يكون أقل من 100 حرف',
        'الاسم الأخير مطلوب': 'الاسم الأخير مطلوب',
        'الاسم الأخير يجب أن يكون أقل من 100 حرف': 'الاسم الأخير يجب أن يكون أقل من 100 حرف',
        'رقم الهاتف مطلوب': 'رقم الهاتف مطلوب',
        'كود الواي فاي يجب أن يكون أقل من 100 حرف': 'كود الواي فاي يجب أن يكون أقل من 100 حرف',
        'الملاحظة يجب أن تكون أقل من 1000 حرف': 'الملاحظة يجب أن تكون أقل من 1000 حرف',
        'معرف الملف الشخصي مطلوب': 'معرف الملف الشخصي مطلوب',
        'تاريخ انتهاء الصلاحية مطلوب': 'تاريخ انتهاء الصلاحية مطلوب',
        'معرف المشترك مطلوب': 'معرف المشترك مطلوب',
        'المبلغ مطلوب': 'المبلغ مطلوب',
        'المبلغ يجب أن يكون أكبر من صفر': 'المبلغ يجب أن يكون أكبر من صفر',
        'ملاحظات الدين مطلوب': 'ملاحظات الدين مطلوب',
        'ملاحظات الدين يجب أن يكون أقل من 500 حرف': 'ملاحظات الدين يجب أن يكون أقل من 500 حرف',
        'الملاحظات يجب أن تكون أقل من 1000 حرف': 'الملاحظات يجب أن تكون أقل من 1000 حرف',
        'معرف الملف الشخصي الجديد مطلوب': 'معرف الملف الشخصي الجديد مطلوب',
        'فترة التجديد مطلوبة': 'فترة التجديد مطلوبة',
        'حالة الدفع مطلوبة': 'حالة الدفع مطلوبة',
        'سعر البيع يجب أن يكون أكبر من أو يساوي صفر': 'سعر البيع يجب أن يكون أكبر من أو يساوي صفر',
        'المبلغ المدفوع يجب أن يكون أكبر من أو يساوي صفر': 'المبلغ المدفوع يجب أن يكون أكبر من أو يساوي صفر',
        'اسم الشبكة يجب أن يكون أقل من 100 حرف': 'اسم الشبكة يجب أن يكون أقل من 100 حرف',
        'كلمة سر الشبكة يجب أن تكون أقل من 100 حرف': 'كلمة سر الشبكة يجب أن تكون أقل من 100 حرف',
        'نوع التشفير مطلوب': 'نوع التشفير مطلوب',
        
        // رسائل الاستيراد من Excel
        'الصف': 'خطأ في الصف المحدد',
        'الملف الشخصي مطلوب': 'الملف الشخصي مطلوب',
        'الملف الشخصي غير موجود لهذا الوكيل': 'الملف الشخصي غير موجود لهذا الوكيل',
        'تنسيق تاريخ الانتهاء غير صحيح': 'تنسيق تاريخ الانتهاء غير صحيح',
        
        // رسائل أخرى - الرصيد عند التفعيل/التجديد
        'Insufficient balance': 'الرصيد غير كافي',
        'InsufficientBalance': 'الرصيد غير كافي',
        'رصيد الوكيل غير كافٍ': 'الرصيد غير كافي',
        'Subscription expired': 'انتهت صلاحية الاشتراك',
        'Payment failed': 'فشل في الدفع',
        'Renewal failed': 'فشل في التجديد',
        'Export failed': 'فشل في التصدير',
        'Import failed': 'فشل في الاستيراد'
      };
      
      // البحث عن ترجمة للرسالة
      for (const [key, arabic] of Object.entries(errorTranslations)) {
        // البحث في الرسالة الأصلية
        if (message.includes(key)) {
          return arabic;
        }
        
        // البحث في الرسالة الصغيرة (case insensitive)
        if (message.toLowerCase().includes(key.toLowerCase())) {
          return arabic;
        }
      }
      
      // إذا كانت الرسالة باللغة العربية بالفعل، استخدمها كما هي
      if (/[\u0600-\u06FF]/.test(message)) {
        return message;
      }
      
      // إذا لم توجد ترجمة، استخدم الرسالة الأصلية
      return message;
    }
    
    const statusCode = error.response?.status;
    const rawMessage = (error.response?.data?.message ?? error.message ?? '') as string;
    if (statusCode === 500 && /timeout reading communication packets/i.test(rawMessage)) {
      return 'انتهت مهلة الاتصال بقاعدة البيانات على السيرفر. جرّب مرة أخرى أو تأكد من تشغيل قاعدة البيانات.';
    }

    const statusMessages: { [key: number]: string } = {
      400: 'طلب غير صالح - تحقق من البيانات المرسلة',
      401: 'غير مخول - يرجى تسجيل الدخول مرة أخرى',
      403: 'ممنوع الوصول - ليس لديك صلاحية للوصول',
      404: 'غير موجود - المورد المطلوب غير موجود',
      409: 'تعارض - البيانات المرسلة تتعارض مع البيانات الموجودة',
      422: 'خطأ في التحقق - البيانات المرسلة غير صحيحة',
      500: 'خطأ داخلي في الخادم - يرجى المحاولة لاحقاً',
      502: 'خطأ في البوابة - الخادم غير متاح',
      503: 'الخدمة غير متاحة - يرجى المحاولة لاحقاً',
      504: 'انتهت مهلة البوابة - الخادم لا يستجيب'
    };

    if (statusCode && statusMessages[statusCode]) {
      return statusMessages[statusCode];
    }

    if (error.message) {
      return `خطأ: ${error.message}`;
    }
    
    return 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.';
  }

  constructor() {
    // API URL - Priority: 1. REACT_APP_API_URL, 2. في التطوير: محلي 5112, 3. إنتاج
    // يجب أن ينتهي الرابط بـ /wakeel/api وليس /api فقط (مثلاً https://api-solid.execute-iq.com/wakeel/api)
    const defaultForDev = 'https://api-solid.execute-iq.com/wakeel/api';
    const defaultForProd = 'https://api-solid.execute-iq.com/wakeel/api';
    const baseURL = process.env.REACT_APP_API_URL
      || (process.env.NODE_ENV === 'development' ? defaultForDev : defaultForProd);

    const timeoutMs = typeof process.env.REACT_APP_API_TIMEOUT_MS !== 'undefined'
      ? Number(process.env.REACT_APP_API_TIMEOUT_MS)
      : 30000;
    this.api = axios.create({
      baseURL, // Backend API URL
      timeout: timeoutMs,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      (config) => {
        const useSubscriberAuth = Boolean((config as { useSubscriberAuth?: boolean }).useSubscriberAuth);
        if (useSubscriberAuth) {
          const subscriberToken = localStorage.getItem('subscriberToken');
          if (subscriberToken) {
            config.headers.Authorization = `Bearer ${subscriberToken}`;
          }
          return config;
        }
        const token = localStorage.getItem('token');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Response interceptor to handle auth errors and translate messages
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        // ترجمة رسالة الخطأ إلى العربية
        const translatedError = new Error(this.translateError(error));
        translatedError.name = error.name;
        
        // إضافة معلومات إضافية للخطأ المترجم
        (translatedError as any).originalError = error;
        (translatedError as any).status = error.response?.status;
        (translatedError as any).response = error.response;
        
        const skipRedirect = Boolean((error.config as { skipAuthRedirect?: boolean } | undefined)?.skipAuthRedirect);
        const requestUrl = String(error.config?.url ?? '');
        const isLoginRequest = /\/Auth\/login$/i.test(requestUrl);
        const onLoginPage =
          typeof window !== 'undefined' && /\/login\/?$/.test(window.location.pathname);
        const onSubscriberPage =
          typeof window !== 'undefined' && /\/subscriber-info/.test(window.location.pathname);
        const isSubscriberAuthRequest = Boolean((error.config as { useSubscriberAuth?: boolean } | undefined)?.useSubscriberAuth);

        if (error.response?.status === 401 && !skipRedirect && !isLoginRequest && !onLoginPage && !onSubscriberPage && !isSubscriberAuthRequest) {
          localStorage.removeItem('token');
          localStorage.removeItem('user');
          localStorage.removeItem('meFeatures');
          const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
          window.location.href = `${base}/login`;
        }

        if (error.response?.status === 403 && !skipRedirect) {
          const rawMessage = String(error.response?.data?.message ?? error.response?.data ?? '');
          if (/tenant context is required/i.test(rawMessage)) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            localStorage.removeItem('meFeatures');
            const base = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
            window.location.href = `${base}/login`;
          }
        }
        
        return Promise.reject(translatedError);
      }
    );
  }

  // Auth endpoints
  async login(credentials: LoginRequest): Promise<LoginResponse> {
    const response: AxiosResponse<Record<string, unknown>> = await this.api.post('/Auth/login', credentials, {
      timeout: 60000,
      skipAuthRedirect: true,
    });
    const raw = response.data ?? {};
    const pagePermissionsRaw = (raw.pagePermissions ?? raw.PagePermissions ?? []) as Array<Record<string, unknown>>;
    const pagePermissions: EmployeePagePermissionSet[] = pagePermissionsRaw
      .map((s) => ({
        page: String(s.page ?? s.Page ?? ''),
        actions: ((s.actions ?? s.Actions ?? []) as string[]).map(String),
      }))
      .filter((s) => s.page && s.actions.length > 0);

    return {
      token: String(raw.token ?? raw.Token ?? ''),
      expiresInSeconds: Number(raw.expiresInSeconds ?? raw.ExpiresInSeconds ?? 0),
      role: String(raw.role ?? raw.Role ?? ''),
      roleId: raw.roleId != null ? Number(raw.roleId) : raw.RoleId != null ? Number(raw.RoleId) : undefined,
      tenantPlanType: (raw.tenantPlanType ?? raw.TenantPlanType) as LoginResponse['tenantPlanType'],
      standardPlanTierId: (raw.standardPlanTierId ?? raw.StandardPlanTierId) as LoginResponse['standardPlanTierId'],
      standardPlanTier: (raw.standardPlanTier ?? raw.StandardPlanTier) as LoginResponse['standardPlanTier'],
      maxResellers: (raw.maxResellers ?? raw.MaxResellers) as LoginResponse['maxResellers'],
      skipAgentsMeAndSync: !!(raw.skipAgentsMeAndSync ?? raw.SkipAgentsMeAndSync),
      pendingEmployeeTasksCount: Number(raw.pendingEmployeeTasksCount ?? raw.PendingEmployeeTasksCount ?? 0),
      errorMessage: (raw.errorMessage ?? raw.ErrorMessage) as string | null | undefined,
      pagePermissions: pagePermissions.length > 0 ? pagePermissions : undefined,
    };
  }

  /** GET /me/features — صلاحيات Features للمستخدم الحالي */
  async getMyFeatures(opts?: { skipAuthRedirect?: boolean }): Promise<import('../types').MeFeaturesResponse> {
    const response = await this.api.get<import('../types').MeFeaturesResponse>('/me/features', {
      ...(opts?.skipAuthRedirect ? { skipAuthRedirect: true } : {}),
    });
    const d = response.data as
      | (import('../types').MeFeaturesResponse & {
          TenantId?: string;
          Features?: string[];
          GlobalAccess?: boolean;
        })
      | undefined;
    return {
      tenantId: d?.tenantId ?? d?.TenantId,
      features: d?.features ?? d?.Features ?? [],
      globalAccess: d?.globalAccess ?? d?.GlobalAccess ?? false,
    };
  }

  // User endpoints
  async getCurrentUser(opts?: { skipAuthRedirect?: boolean }): Promise<User> {
    const response: AxiosResponse<User> = await this.api.get('/users/me', {
      ...(opts?.skipAuthRedirect ? { skipAuthRedirect: true } : {}),
    });
    return this.normalizeUserPagePermissions(response.data);
  }

  private normalizeUserPagePermissions(user: User): User {
    const raw = user as User & { PagePermissions?: EmployeePagePermissionSet[] };
    const sets = user.pagePermissions ?? raw.PagePermissions;
    if (!sets?.length) return user;
    return {
      ...user,
      pagePermissions: sets.map((s) => ({
        page: s.page,
        actions: s.actions ?? [],
      })),
    };
  }

  /** فحص خفيف للاتصال بالسيرفر (للوضع دون اتصال) — GET /wakeel/health بدون استدعاء /users/me */
  async healthCheck(timeoutMs = 10_000): Promise<void> {
    const base = (this.api.defaults.baseURL || '').replace(/\/+$/, '');
    const healthUrl = base.replace(/\/api$/i, '/health');
    await axios.get(healthUrl, { timeout: timeoutMs });
  }

  async getAllUsers(params?: PaginationParams): Promise<PaginatedResponse<User>> {
    const response: AxiosResponse<PaginatedResponse<User>> = await this.api.get('/users', { params });
    return response.data;
  }

  async getUserById(id: string): Promise<User> {
    const response: AxiosResponse<User> = await this.api.get(`/users/${id}`);
    return response.data;
  }

  async createUser(userData: UserCreateRequest): Promise<User> {
    const response: AxiosResponse<User> = await this.api.post('/users', userData);
    return response.data;
  }

  async updateUser(id: string, userData: UserUpdateRequest): Promise<User> {
    const response: AxiosResponse<User> = await this.api.put(`/users/${id}`, userData);
    return response.data;
  }

  async deleteUser(id: string): Promise<void> {
    await this.api.delete(`/users/${id}`);
  }

  async getMySubscribers(): Promise<User[]> {
    const response: AxiosResponse<User[]> = await this.api.get('/users/my-subscribers');
    return response.data;
  }

  // Agent endpoints — الباكند يتوقع searchTerm (وليس search)
  async getAllAgents(params?: PaginationParams): Promise<AgentsListResponse> {
    const queryParams: Record<string, unknown> = {
      page: params?.page,
      pageSize: params?.pageSize,
    };
    if (params?.search?.trim()) queryParams.searchTerm = params.search.trim();
    if (params?.expirationFromDate) queryParams.expirationFromDate = params.expirationFromDate;
    if (params?.expirationToDate) queryParams.expirationToDate = params.expirationToDate;
    const response: AxiosResponse<AgentsListResponse> = await this.api.get('/Agents', { params: queryParams });
    return response.data;
  }

  // Try to find an agent by username (best-effort for sidebar badge)
  async findAgentByUsername(username: string): Promise<Agent | null> {
    try {
      const params = { searchTerm: username, page: 1, pageSize: 10 };
      const response: AxiosResponse<AgentsListResponse> = await this.api.get('/Agents', { params });
      const list = response.data?.data || [] as any[];
      const exact = list.find((a: Agent) => a.username?.toLowerCase() === username.toLowerCase());
      return exact || list[0] || null;
    } catch (e) {
      console.warn('findAgentByUsername failed', e);
      return null;
    }
  }

  async getAgentById(id: string): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.get(`/Agents/${id}`);
    return response.data;
  }

  /**
   * جلب وكيل المستخدم الحالي (GET /api/Agents/me)
   * - للوكيل: يرجع وكالته
   * - للموظف: يرجع وكيله (CreatedByAgentId) الذي يملك جلسة الواتساب
   * يستخدم نفس جلسة الواتساب للوكيل والموظفين التابعين له
   */
  async getMyAgent(): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.get('/Agents/me');
    return response.data;
  }

  /**
   * تغيير بيانات الدخول (الوكيل/المدير الثانوي) — PUT /api/Agents/me/credentials
   * currentPassword مطلوب؛ يمكن إرسال newUsername و/أو newPassword + confirmNewPassword
   */
  async updateMyCredentials(data: UpdateMyCredentialsRequest): Promise<{ message: string }> {
    const response: AxiosResponse<{ message: string }> = await this.api.put('/Agents/me/credentials', data);
    return response.data;
  }

  /** جلب رابط تفعيل SAS/FTTH للمشترك. إن وُجد resellerId يُستخدم ذلك الرسيلر؛ وإلا إعدادات الوكيل أو رسيلر المشترك. */
  async getSasLink(subscriberId: string, resellerId?: string): Promise<SasActivationLinkResponse> {
    const params: Record<string, string> = { subscriberId };
    if (resellerId) params.resellerId = resellerId;
    const response: AxiosResponse<SasActivationLinkResponse> = await this.api.get('/Agents/sas-link', { params });
    return response.data;
  }

  /** قائمة رسيلرز الوكيل — GET /Agents/me/resellers */
  async getMyResellers(): Promise<AgentReseller[]> {
    const response = await this.api.get<AgentReseller[]>('/Agents/me/resellers');
    return response.data ?? [];
  }
  async getMyRegions(includeResellers = true): Promise<AgentRegion[]> {
    const response = await this.api.get<AgentRegion[]>('/Agents/me/regions', {
      params: { includeResellers },
    });
    return response.data ?? [];
  }

  async createMyRegion(data: AgentRegionCreateRequest): Promise<AgentRegion> {
    const response = await this.api.post<AgentRegion>('/Agents/me/regions', data);
    return response.data;
  }

  async updateMyRegion(id: string, data: AgentRegionUpdateRequest): Promise<AgentRegion> {
    const response = await this.api.put<AgentRegion>(`/Agents/me/regions/${id}`, data);
    return response.data;
  }

  async deleteMyRegion(id: string): Promise<void> {
    await this.api.delete(`/Agents/me/regions/${id}`);
  }

  /** قائمة أجور الخدمة — GET /ServiceFees */
  async getServiceFees(agentId?: string, resellerId?: string): Promise<ServiceFees[]> {
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    if (resellerId) params.resellerId = resellerId;
    const response = await this.api.get<ServiceFees[]>('/ServiceFees', {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return this.normalizeServiceFeesList(response.data);
  }

  async getServiceFee(id: string): Promise<ServiceFees> {
    const response = await this.api.get<ServiceFees>(`/ServiceFees/${id}`);
    return response.data;
  }

  async createServiceFee(data: ServiceFeesCreateRequest): Promise<ServiceFees> {
    const response = await this.api.post<ServiceFees>('/ServiceFees', data);
    return response.data;
  }

  async updateServiceFee(id: string, data: ServiceFeesUpdateRequest): Promise<ServiceFees> {
    const response = await this.api.put<ServiceFees>(`/ServiceFees/${id}`, data);
    return response.data;
  }

  async deleteServiceFee(id: string): Promise<void> {
    await this.api.delete(`/ServiceFees/${id}`);
  }

  /** قائمة رسيلرز وكيل معيّن — GET /Agents/{agentId}/resellers. استخدم "me" للوكيل الحالي. للأدمن: agentId الوكيل المختار. */
  async getAgentResellers(agentId: string): Promise<AgentReseller[]> {
    const response = await this.api.get<AgentReseller[]>(`/Agents/${agentId}/resellers`);
    return response.data ?? [];
  }

  /** إضافة رسيلر — POST /Agents/me/resellers */
  async createMyReseller(data: AgentResellerCreateRequest): Promise<AgentReseller> {
    const response = await this.api.post<AgentReseller>('/Agents/me/resellers', data);
    return response.data;
  }

  /** تعديل رسيلر — PUT /Agents/me/resellers/{id} */
  async updateMyReseller(id: string, data: AgentResellerUpdateRequest): Promise<AgentReseller> {
    const response = await this.api.put<AgentReseller>(`/Agents/me/resellers/${id}`, data);
    return response.data;
  }

  /** حذف رسيلر — DELETE /Agents/me/resellers/{id} */
  async deleteMyReseller(id: string): Promise<void> {
    await this.api.delete(`/Agents/me/resellers/${id}`);
  }

  async updateResellerWhatsAppSession(resellerId: string, data: ResellerWhatsAppSessionRequest): Promise<void> {
    await this.api.put(`/Agents/me/resellers/${resellerId}/whatsapp-session`, data);
  }

  async postResellerWhatsAppDevice(resellerId: string): Promise<WhatsAppDeviceResponse> {
    const response = await this.api.post<WhatsAppDeviceResponse>(`/Agents/me/resellers/${resellerId}/whatsapp/device`);
    const d = response.data as WhatsAppDeviceResponse & { Message?: string; DeviceId?: string };
    return {
      message: d?.message ?? d?.Message,
      deviceId: d?.deviceId ?? d?.DeviceId,
    };
  }

  async postResellerWhatsAppPairCode(resellerId: string, phone?: string): Promise<WhatsAppPairCodeResponse> {
    const trimmed = phone?.trim();
    const response = await this.api.post<WhatsAppPairCodeResponse>(
      `/Agents/me/resellers/${resellerId}/whatsapp/pair-code`,
      undefined,
      trimmed ? { params: { phone: trimmed } } : undefined
    );
    const d = response.data as WhatsAppPairCodeResponse & {
      PairCode?: string;
      DeviceId?: string;
      Hint?: string;
    };
    return {
      pairCode: d.pairCode ?? d.PairCode ?? '',
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      hint: d.hint ?? d.Hint,
    };
  }

  async getResellerWhatsAppStatus(resellerId: string): Promise<WhatsAppStatusResponse> {
    const response = await this.api.get<WhatsAppStatusResponse>(`/Agents/me/resellers/${resellerId}/whatsapp/status`);
    const d = response.data as WhatsAppStatusResponse & {
      DeviceId?: string;
      IsConnected?: boolean;
      IsLoggedIn?: boolean;
    };
    return {
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      isConnected: d.isConnected ?? d.IsConnected ?? false,
      isLoggedIn: d.isLoggedIn ?? d.IsLoggedIn ?? false,
    };
  }

  async updateRegionWhatsAppSession(regionId: string, data: RegionWhatsAppSessionRequest): Promise<void> {
    await this.api.put(`/Agents/me/regions/${regionId}/whatsapp-session`, data);
  }

  /** ربط عدة مجمعات (مناطق) بنفس رقم واتساب — اختياري */
  async updateSharedRegionsWhatsAppSession(data: {
    regionIds: string[];
    whatsAppSessionId?: string | null;
  }): Promise<void> {
    await this.api.put('/Agents/me/regions/whatsapp-session/shared', {
      regionIds: data.regionIds,
      whatsAppSessionId: data.whatsAppSessionId ?? null,
    });
  }

  async postRegionWhatsAppDevice(regionId: string): Promise<WhatsAppDeviceResponse> {
    const response = await this.api.post<WhatsAppDeviceResponse>(`/Agents/me/regions/${regionId}/whatsapp/device`);
    const d = response.data as WhatsAppDeviceResponse & { Message?: string; DeviceId?: string };
    return {
      message: d?.message ?? d?.Message,
      deviceId: d?.deviceId ?? d?.DeviceId,
    };
  }

  async postRegionWhatsAppPairCode(regionId: string, phone?: string): Promise<WhatsAppPairCodeResponse> {
    const trimmed = phone?.trim();
    const response = await this.api.post<WhatsAppPairCodeResponse>(
      `/Agents/me/regions/${regionId}/whatsapp/pair-code`,
      undefined,
      trimmed ? { params: { phone: trimmed } } : undefined
    );
    const d = response.data as WhatsAppPairCodeResponse & {
      PairCode?: string;
      DeviceId?: string;
      Hint?: string;
    };
    return {
      pairCode: d.pairCode ?? d.PairCode ?? '',
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      hint: d.hint ?? d.Hint,
    };
  }

  async getRegionWhatsAppStatus(regionId: string): Promise<WhatsAppStatusResponse> {
    const response = await this.api.get<WhatsAppStatusResponse>(`/Agents/me/regions/${regionId}/whatsapp/status`);
    const d = response.data as WhatsAppStatusResponse & {
      DeviceId?: string;
      IsConnected?: boolean;
      IsLoggedIn?: boolean;
    };
    return {
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      isConnected: d.isConnected ?? d.IsConnected ?? false,
      isLoggedIn: d.isLoggedIn ?? d.IsLoggedIn ?? false,
    };
  }

  async createAgent(agentData: AgentCreateRequest): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.post('/Agents', agentData);
    return response.data;
  }

  /** تسجيل طلب وكيل (بدون حساب فعّال) — POST /AgentRegistration/register */
  async registerAgent(request: AgentRegistrationRequest): Promise<AgentRegistrationRegisterResponse> {
    const response = await this.api.post<AgentRegistrationRegisterResponse>('/AgentRegistration/register', request, {
      timeout: 120_000,
    });
    return response.data ?? {};
  }

  /** موافقة الأدمن وتفعيل الحساب — POST /AgentRegistration/approve (Admin فقط) */
  async approveAgentRegistration(
    request: AgentRegistrationApproveRequest
  ): Promise<AgentRegistrationApproveResponse> {
    const response = await this.api.post<AgentRegistrationApproveResponse>('/AgentRegistration/approve', request, {
      timeout: 120_000,
    });
    return response.data ?? {};
  }

  async updateAgent(id: string, agentData: AgentUpdateRequest): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.put(`/Agents/${id}`, agentData);
    return response.data;
  }

  /** POST /Agents/{agentId}/whatsapp/device — تسجيل الجهاز في خادم Go (عبر Wakeel) */
  async postAgentWhatsAppDevice(agentId: string): Promise<WhatsAppDeviceResponse> {
    const response = await this.api.post<WhatsAppDeviceResponse>(`/Agents/${agentId}/whatsapp/device`);
    const d = response.data as WhatsAppDeviceResponse & { Message?: string; DeviceId?: string };
    return {
      message: d?.message ?? d?.Message,
      deviceId: d?.deviceId ?? d?.DeviceId,
    };
  }

  /** POST /Agents/{agentId}/whatsapp/pair-code — رمز الاقتران؛ phone اختياري (وإلا رقم الوكيل من السجل) */
  async postAgentWhatsAppPairCode(agentId: string, phone?: string): Promise<WhatsAppPairCodeResponse> {
    const trimmed = phone?.trim();
    const response = await this.api.post<WhatsAppPairCodeResponse>(
      `/Agents/${agentId}/whatsapp/pair-code`,
      undefined,
      trimmed ? { params: { phone: trimmed } } : undefined
    );
    const d = response.data as WhatsAppPairCodeResponse & {
      PairCode?: string;
      DeviceId?: string;
      Hint?: string;
    };
    return {
      pairCode: d.pairCode ?? d.PairCode ?? '',
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      hint: d.hint ?? d.Hint,
    };
  }

  /** GET /Agents/{agentId}/whatsapp/status */
  async getAgentWhatsAppStatus(agentId: string): Promise<WhatsAppStatusResponse> {
    const response = await this.api.get<WhatsAppStatusResponse>(`/Agents/${agentId}/whatsapp/status`);
    const d = response.data as WhatsAppStatusResponse & {
      DeviceId?: string;
      IsConnected?: boolean;
      IsLoggedIn?: boolean;
    };
    return {
      deviceId: d.deviceId ?? d.DeviceId ?? '',
      isConnected: d.isConnected ?? d.IsConnected ?? false,
      isLoggedIn: d.isLoggedIn ?? d.IsLoggedIn ?? false,
    };
  }

  private static readonly WHATSAPP_ADMIN_SESSIONS_BASE = '/Agents/whatsapp/sessions';

  /** GET /Agents/whatsapp/sessions/devices — قائمة أجهزة كاملة (Admin؛ الفلترة في الفرونت) */
  async getWhatsAppSessionsDevices(): Promise<import('../types').WhatsAppSessionsListResponse> {
    const response = await this.api.get<unknown>(
      `${ApiService.WHATSAPP_ADMIN_SESSIONS_BASE}/devices`
    );
    const rawItems = ApiService.extractWhatsAppDevicesArray(response.data);
    const items = rawItems.map(ApiService.normalizeWhatsAppDeviceRow).filter((x) => x.deviceId);
    return { count: items.length, items };
  }

  /** GET /Agents/whatsapp/sessions/devices/:device_id — تفاصيل جهاز */
  async getWhatsAppSessionsDeviceDetail(
    deviceId: string
  ): Promise<import('../types').WhatsAppDeviceDetailResponse> {
    const response = await this.api.get<unknown>(
      `${ApiService.WHATSAPP_ADMIN_SESSIONS_BASE}/devices/${encodeURIComponent(deviceId)}`
    );
    const unwrapped = ApiService.unwrapWhatsAppDevicePayload(response.data);
    const row = ApiService.normalizeWhatsAppDeviceRow(unwrapped);
    const raw =
      unwrapped && typeof unwrapped === 'object' && !Array.isArray(unwrapped)
        ? (unwrapped as Record<string, unknown>)
        : null;
    return { ...row, raw };
  }

  /** DELETE /Agents/whatsapp/sessions/devices/:device_id */
  async deleteWhatsAppSessionsDevice(deviceId: string): Promise<void> {
    await this.api.delete(
      `${ApiService.WHATSAPP_ADMIN_SESSIONS_BASE}/devices/${encodeURIComponent(deviceId)}`
    );
  }

  /** GET /Agents/whatsapp/sessions/devices/:device_id/status */
  async getWhatsAppSessionsDeviceStatus(deviceId: string): Promise<import('../types').WhatsAppDeviceStatusAdmin> {
    const response = await this.api.get<unknown>(
      `${ApiService.WHATSAPP_ADMIN_SESSIONS_BASE}/devices/${encodeURIComponent(deviceId)}/status`
    );
    return ApiService.parseWhatsAppDeviceStatusPayload(response.data, deviceId);
  }

  private static extractWhatsAppDevicesArray(payload: unknown): unknown[] {
    if (Array.isArray(payload)) return payload;
    if (payload == null || typeof payload !== 'object') return [];
    const o = payload as Record<string, unknown>;
    const direct = o.items ?? o.Items ?? o.devices ?? o.Devices ?? o.data ?? o.Data ?? o.results ?? o.Results;
    if (Array.isArray(direct)) return direct;
    const wrap = o.results ?? o.Results ?? o.data ?? o.Data;
    if (wrap && typeof wrap === 'object' && !Array.isArray(wrap)) {
      const w = wrap as Record<string, unknown>;
      for (const k of ['items', 'Items', 'devices', 'Devices', 'data', 'Data']) {
        if (Array.isArray(w[k])) return w[k] as unknown[];
      }
    }
    return [];
  }

  private static normalizeWhatsAppDeviceRow(item: unknown): import('../types').WhatsAppDeviceSession {
    if (item == null || typeof item !== 'object') {
      return { deviceId: '', state: '', createdAt: '' };
    }
    const o = item as Record<string, unknown>;
    /** الباكند قد يرسل المعرف كـ id فقط (بدون deviceId) */
    const deviceId = String(
      o.deviceId ?? o.DeviceId ?? o.device_id ?? o.id ?? o.Id ?? ''
    );
    const state = String(o.state ?? o.State ?? '');
    const createdAt = String(o.createdAt ?? o.CreatedAt ?? o.created_at ?? '');
    const displayNameRaw = o.display_name ?? o.displayName ?? o.DisplayName;
    const displayName =
      displayNameRaw != null && String(displayNameRaw).trim() ? String(displayNameRaw).trim() : undefined;
    const jidRaw = o.jid ?? o.Jid;
    const jid = jidRaw != null && String(jidRaw).trim() ? String(jidRaw).trim() : undefined;
    const agentRaw = o.agent ?? o.Agent;
    let agent: import('../types').WhatsAppSessionAgentSummary | null = null;
    if (agentRaw && typeof agentRaw === 'object') {
      const a = agentRaw as Record<string, unknown>;
      agent = {
        id: String(a.id ?? a.Id ?? ''),
        companyName: String(a.companyName ?? a.CompanyName ?? ''),
        phone: String(a.phone ?? a.Phone ?? ''),
      };
    }
    return { deviceId, state, createdAt, ...(displayName ? { displayName } : {}), ...(jid ? { jid } : {}), agent };
  }

  private static unwrapWhatsAppDevicePayload(payload: unknown): unknown {
    if (payload == null || typeof payload !== 'object') return payload;
    const o = payload as Record<string, unknown>;
    const inner = o.results ?? o.Results ?? o.data ?? o.Data ?? o.device ?? o.Device;
    if (inner != null && typeof inner === 'object' && !Array.isArray(inner)) {
      return inner;
    }
    return payload;
  }

  private static parseWhatsAppDeviceStatusPayload(
    payload: unknown,
    fallbackDeviceId: string
  ): import('../types').WhatsAppDeviceStatusAdmin {
    const root = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
    const inner = (root.results ?? root.Results ?? root) as Record<string, unknown>;
    const s =
      inner && typeof inner === 'object' && !Array.isArray(inner)
        ? inner
        : ({} as Record<string, unknown>);
    return {
      deviceId: String(
        s.device_id ?? s.deviceId ?? s.DeviceId ?? s.id ?? s.Id ?? fallbackDeviceId
      ),
      isConnected: Boolean(s.is_connected ?? s.isConnected ?? s.IsConnected),
      isLoggedIn: Boolean(s.is_logged_in ?? s.isLoggedIn ?? s.IsLoggedIn),
    };
  }

  async deleteAgent(id: string): Promise<void> {
    await this.api.delete(`/Agents/${id}`);
  }

  // --- Main Agent (الوكيل الرئيسي) — إدارة الوكلاء الفرعيين ---
  /** GET /main-agent/sub-agents — قائمة الوكلاء الفرعيين مع pagination وبحث */
  async getMainAgentSubAgents(params?: { page?: number; pageSize?: number; searchTerm?: string }): Promise<AgentsListResponse> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    const response: AxiosResponse<AgentsListResponse> = await this.api.get('/main-agent/sub-agents', { params: queryParams });
    return response.data;
  }

  /** مسار لوحة الوكيل الرئيسي — GET /api/main-agent/dashboard */
  private static readonly MAIN_AGENT_DASHBOARD_PATH = '/main-agent/dashboard';

  /** GET /api/main-agent/dashboard — إحصائيات لوحة الوكيل الرئيسي (مجموع الوكلاء الفرعيين) */
  async getMainAgentDashboard(): Promise<MainAgentDashboardDto> {
    const response = await this.api.get(ApiService.MAIN_AGENT_DASHBOARD_PATH);
    const d = response.data as MainAgentDashboardDto & {
      TotalSubscribersCount?: number;
      SubAgentsCount?: number;
      ExpiredSubscribersCount?: number;
      ActiveSubscribersCount?: number;
      TotalDebtsAmount?: number;
      TotalIncomingAmount?: number;
    };
    return {
      totalSubscribersCount: d.totalSubscribersCount ?? d.TotalSubscribersCount ?? 0,
      subAgentsCount: d.subAgentsCount ?? d.SubAgentsCount ?? 0,
      expiredSubscribersCount: d.expiredSubscribersCount ?? d.ExpiredSubscribersCount ?? 0,
      activeSubscribersCount: d.activeSubscribersCount ?? d.ActiveSubscribersCount ?? 0,
      totalDebtsAmount: d.totalDebtsAmount ?? d.TotalDebtsAmount ?? 0,
      totalIncomingAmount: d.totalIncomingAmount ?? d.TotalIncomingAmount ?? 0,
    };
  }

  /** PUT /main-agent/sub-agents/{id} — تعديل وكيل فرعي */
  async updateMainAgentSubAgent(id: string, data: AgentUpdateRequest): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.put(`/main-agent/sub-agents/${id}`, data);
    return response.data;
  }

  /** DELETE /main-agent/sub-agents/{id} — حذف وكيل فرعي */
  async deleteMainAgentSubAgent(id: string): Promise<void> {
    await this.api.delete(`/main-agent/sub-agents/${id}`);
  }

  /** GET /main-agent/sub-agents/{agentId}/subscribers — مشتركو وكيل فرعي */
  async getMainAgentSubAgentSubscribers(agentId: string, params?: PaginationParams): Promise<PaginatedResponse<Subscriber>> {
    const queryParams: Record<string, unknown> = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 10 };
    if (params?.search?.trim()) queryParams.searchTerm = params.search.trim();
    const response: AxiosResponse<PaginatedResponse<Subscriber>> = await this.api.get(
      `/main-agent/sub-agents/${agentId}/subscribers`,
      { params: queryParams }
    );
    return response.data;
  }

  /** GET /main-agent/sub-agents/{agentId}/renewals — تفعيلات/تجديدات وكيل فرعي */
  async getMainAgentSubAgentRenewals(
    agentId: string,
    params?: { page?: number; pageSize?: number; fromDate?: string; toDate?: string }
  ): Promise<PaginatedResponse<RenewalReceipt>> {
    const queryParams: Record<string, string | number> = { page: params?.page ?? 1, pageSize: params?.pageSize ?? 10 };
    if (params?.fromDate) queryParams.fromDate = params.fromDate;
    if (params?.toDate) queryParams.toDate = params.toDate;
    const response: AxiosResponse<PaginatedResponse<RenewalReceipt>> = await this.api.get(
      `/main-agent/sub-agents/${agentId}/renewals`,
      { params: queryParams }
    );
    return response.data;
  }

  /** GET /main-agent/sub-agents/{agentId}/debts — ديون مشتركي وكيل فرعي */
  async getMainAgentSubAgentDebts(agentId: string, params?: DebtsListParams): Promise<DebtsListResponse> {
    const queryParams = this.buildDebtsQueryParams(params);
    const response = await this.api.get(`/main-agent/sub-agents/${agentId}/debts`, { params: queryParams });
    const raw = response.data as DebtsListResponse & { data?: any[] };
    const transformedData = (raw.data || []).map((debt: any) => ({
      ...debt,
      isPaid: debt.status === 1,
      agentId: debt.agentId || '',
      agentName: debt.agentCompanyName || 'غير محدد',
      paidDate: undefined,
      status: debt.status ?? 0,
    }));
    return { ...raw, data: transformedData };
  }

  /** GET /main-agent/sub-agents/{agentId}/daily-account?date= — الحساب اليومي لوكيل فرعي */
  async getMainAgentSubAgentDailyAccount(agentId: string, date: string): Promise<DailyAccountResponse> {
    const response: AxiosResponse<DailyAccountResponse> = await this.api.get(
      `/main-agent/sub-agents/${agentId}/daily-account`,
      { params: { date } }
    );
    return response.data;
  }

  async renewAgentSubscription(id: string, renewalData: AgentRenewalRequest): Promise<Agent> {
    const response: AxiosResponse<Agent> = await this.api.post(`/Agents/${id}/renew`, renewalData);
    return response.data;
  }

  async checkExpiredAgents(): Promise<AgentSubscriptionCheck> {
    const response: AxiosResponse<AgentSubscriptionCheck> = await this.api.post('/Agents/check-expired');
    return response.data;
  }

  async getAgentEmployees(agentId: string): Promise<User[]> {
    const response: AxiosResponse<User[]> = await this.api.get(`/Agents/${agentId}/employees`);
    return response.data;
  }

  async createAgentEmployee(agentId: string, data: AgentEmployeeCreateRequest): Promise<User> {
    const body = {
      ...data,
      role: data.role === UserRole.SubAgent ? UserRole.SubAgent : UserRole.Employee,
    };
    const response: AxiosResponse<User> = await this.api.post(`/Agents/${agentId}/employees`, body);
    return response.data;
  }

  /** موظفو الوكيل الحالي (Agent) */
  async getMyEmployees(): Promise<User[]> {
    const response: AxiosResponse<User[]> = await this.api.get('/Agents/me/employees');
    return (response.data ?? []).map((u) => this.normalizeUserPagePermissions(u));
  }

  /** إضافة موظف للوكيل الحالي (Agent) — Body يتضمن role: 4 (Employee) أو 5 (SubAgent) */
  async createMyEmployee(data: AgentEmployeeCreateRequest): Promise<User> {
    const body = {
      ...data,
      role: data.role === UserRole.SubAgent ? UserRole.SubAgent : UserRole.Employee,
    };
    const response: AxiosResponse<User> = await this.api.post('/Agents/me/employees', body);
    return response.data;
  }

  /** تعديل موظف تابع للوكيل الحالي (Agent) */
  async updateMyEmployee(id: string, data: AgentEmployeeUpdateRequest): Promise<User> {
    const response: AxiosResponse<User> = await this.api.put(`/Agents/me/employees/${id}`, data);
    return response.data;
  }

  /** حذف موظف تابع للوكيل الحالي (Agent) */
  async deleteMyEmployee(id: string): Promise<void> {
    await this.api.delete(`/Agents/me/employees/${id}`);
  }

  async getEmployeePermissionCatalog(): Promise<EmployeePermissionCatalog> {
    const response = await this.api.get<Record<string, unknown>>('/employee-permissions/catalog');
    const raw = response.data ?? {};
    const pagesRaw = (raw.pages ?? raw.Pages ?? []) as Array<Record<string, unknown>>;
    return {
      pages: pagesRaw.map((p) => ({
        page: String(p.page ?? p.Page ?? ''),
        label: String(p.label ?? p.Label ?? ''),
        actions: ((p.actions ?? p.Actions ?? []) as Array<Record<string, unknown>>).map((a) => ({
          action: String(a.action ?? a.Action ?? ''),
          label: String(a.label ?? a.Label ?? ''),
        })),
      })),
    };
  }

  // --- Employee Tasks ---
  async createEmployeeTask(
    data: import('../types').EmployeeTaskCreateRequest
  ): Promise<import('../types').EmployeeTask | import('../types').EmployeeTaskCreateBatchResponse> {
    const response = await this.api.post('/EmployeeTasks', data);
    const d = response.data as import('../types').EmployeeTask & import('../types').EmployeeTaskCreateBatchResponse;
    if (d && Array.isArray((d as import('../types').EmployeeTaskCreateBatchResponse).tasks)) {
      return d as import('../types').EmployeeTaskCreateBatchResponse;
    }
    return d as import('../types').EmployeeTask;
  }

  async updateEmployeeTask(
    id: string,
    data: import('../types').EmployeeTaskUpdateRequest
  ): Promise<import('../types').EmployeeTask> {
    const response = await this.api.put<import('../types').EmployeeTask>(`/EmployeeTasks/${id}`, data);
    return response.data;
  }

  async deleteEmployeeTask(id: string): Promise<void> {
    await this.api.delete(`/EmployeeTasks/${id}`);
  }

  async getMyEmployeeTasks(
    params?: import('../types').EmployeeTasksQuery
  ): Promise<PaginatedResponse<import('../types').EmployeeTask>> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (typeof params?.status === 'number') queryParams.status = params.status;
    const response = await this.api.get<PaginatedResponse<import('../types').EmployeeTask>>('/EmployeeTasks/my', {
      params: queryParams,
    });
    return response.data;
  }

  async getAgentEmployeeTasks(
    params?: import('../types').EmployeeTasksQuery
  ): Promise<PaginatedResponse<import('../types').EmployeeTask>> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (typeof params?.status === 'number') queryParams.status = params.status;
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response = await this.api.get<PaginatedResponse<import('../types').EmployeeTask>>('/EmployeeTasks/agent', {
      params: queryParams,
    });
    return response.data;
  }

  async getEmployeeTaskMaterials(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    agentId?: string;
  }): Promise<PaginatedResponse<import('../types').EmployeeTaskMaterialOption>> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();

    const response = await this.api.get<PaginatedResponse<import('../types').EmployeeTaskMaterialOption>>(
      '/EmployeeTasks/materials',
      { params: queryParams }
    );
    return response.data;
  }

  /** GET /EmployeeTasks/subscribers — خيارات مشتركي الوكيل (صيانة / استلام مبلغ؛ debtOnly=ذوو الدين فقط) */
  async getEmployeeTaskSubscribers(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    agentId?: string;
    debtOnly?: boolean;
  }): Promise<PaginatedResponse<import('../types').EmployeeTaskSubscriberOption>> {
    const queryParams: Record<string, string | number | boolean> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    if (params?.debtOnly === true) queryParams.debtOnly = true;

    const response = await this.api.get<PaginatedResponse<import('../types').EmployeeTaskSubscriberOption>>(
      '/EmployeeTasks/subscribers',
      { params: queryParams }
    );
    return response.data;
  }

  /** GET /EmployeeTasks/subscriber/{subscriberId}/tasks — مهام المشترك مع ترقيم */
  async getSubscriberEmployeeTasks(
    subscriberId: string,
    params?: { page?: number; pageSize?: number; searchTerm?: string }
  ): Promise<PaginatedResponse<import('../types').EmployeeTask>> {
    const queryParams: Record<string, string | number> = {
      Page: params?.page ?? 1,
      PageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    const response = await this.api.get<PaginatedResponse<import('../types').EmployeeTask>>(
      `/EmployeeTasks/subscriber/${encodeURIComponent(subscriberId)}/tasks`,
      { params: queryParams }
    );
    const body = response.data;
    return {
      ...body,
      data: Array.isArray(body?.data) ? body.data : [],
    };
  }

  // --- Web Push (PWA) ---
  async getWebPushVapidPublicKey(): Promise<{ publicKey: string }> {
    const response = await this.api.get<{ publicKey: string }>('/Push/vapid-public-key');
    return response.data;
  }

  async subscribeWebPush(body: { subscription: any; userAgent?: string }): Promise<{ ok: boolean }> {
    const response = await this.api.post<{ ok: boolean }>('/Push/subscribe', body);
    return response.data;
  }

  async acceptEmployeeTask(id: string): Promise<import('../types').EmployeeTask> {
    const response = await this.api.post<import('../types').EmployeeTask>(`/EmployeeTasks/${id}/accept`);
    return response.data;
  }

  async completeEmployeeInstallationTask(
    id: string,
    data: import('../types').EmployeeTaskCompleteInstallationRequest
  ): Promise<import('../types').EmployeeTask> {
    const payload: Record<string, string> = {
      subscriberName: (data.subscriberName || '').trim(),
    };

    const phone = (data.subscriberPhone || '').trim();
    if (phone) {
      // توافق مع أكثر من اسم DTO محتمل في الباكند
      payload.subscriberPhone = phone;
      payload.phoneNumber = phone;
      payload.completedPhoneNumber = phone;
    }

    const signal = (data.signalNumber || '').trim();
    if (signal) payload.signalNumber = signal;

    const note = (data.note || '').trim();
    if (note) payload.note = note;

    const response = await this.api.post<import('../types').EmployeeTask>(`/EmployeeTasks/${id}/complete-installation`, payload);
    return response.data;
  }

  async completeEmployeeMaintenanceTask(
    id: string,
    data: import('../types').EmployeeTaskCompleteMaintenanceRequest
  ): Promise<import('../types').EmployeeTask> {
    const payload: Record<string, string> = {
      note: (data.note || '').trim(),
    };
    if (!payload.note) delete payload.note;
    const response = await this.api.post<import('../types').EmployeeTask>(
      `/EmployeeTasks/${id}/complete-maintenance`,
      payload
    );
    return response.data;
  }

  async completeEmployeeAmountReceptionTask(
    id: string,
    data: import('../types').EmployeeTaskCompleteAmountReceptionRequest
  ): Promise<import('../types').EmployeeTask> {
    const payload: Record<string, unknown> = {
      amountReceived: data.amountReceived,
    };
    const note = (data.note || '').trim();
    if (note) payload.note = note;
    const response = await this.api.post<import('../types').EmployeeTask>(
      `/EmployeeTasks/${id}/complete-amount-reception`,
      payload
    );
    return response.data;
  }

  /**
   * سجل الحركات (GET /api/ActivityLog)
   * - Agent/SubAgent/Employee: لا يرسل agentId (الباكند يستنتجه من التوكن)
   * - Admin: يجب إرسال agentId
   */
  async getActivityLog(params: {
    agentId?: string;
    page: number;
    pageSize: number;
    activityType?: ActivityType;
    subscriberName?: string;
    searchTerm?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<PaginatedResponse<ActivityLogItem>> {
    const queryParams: Record<string, string | number> = {
      page: params.page,
      pageSize: params.pageSize,
    };
    if (params.agentId) queryParams.agentId = params.agentId;
    if (params.activityType != null) queryParams.activityType = params.activityType;
    if (params.subscriberName?.trim()) queryParams.subscriberName = params.subscriberName.trim();
    if (params.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params.fromDate) queryParams.fromDate = params.fromDate.split('T')[0];
    if (params.toDate) queryParams.toDate = params.toDate.split('T')[0];
    const response: AxiosResponse<PaginatedResponse<ActivityLogItem>> = await this.api.get('/ActivityLog', {
      params: queryParams,
    });
    return response.data;
  }

  async getActivityTypes(): Promise<ActivityTypeOption[]> {
    const response: AxiosResponse<{ types: ActivityTypeOption[] }> = await this.api.get('/ActivityLog/activity-types');
    return response.data.types ?? [];
  }

  private normalizeReceiptHandoverReseller(raw: Record<string, unknown>): ReceiptHandoverReseller {
    const num = (...keys: string[]) => {
      for (const key of keys) {
        const value = raw[key];
        if (value == null || value === '') continue;
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
      return 0;
    };
    return {
      id: String(raw.id ?? raw.Id ?? ''),
      name: String(raw.name ?? raw.Name ?? ''),
      pendingIncomingIqd: num('pendingIncomingIqd', 'PendingIncomingIqd'),
      pendingTotalProfitIqd: num(
        'pendingTotalProfitIqd',
        'PendingTotalProfitIqd',
        'pendingProfitIqd',
        'PendingProfitIqd',
        'totalProfit',
        'TotalProfit'
      ),
    };
  }

  private normalizeReceiptHandoverContext(raw: unknown): ReceiptHandoverContext {
    if (raw == null || typeof raw !== 'object') {
      return { regions: [] };
    }
    const body = raw as Record<string, unknown>;
    const regionsRaw = body.regions ?? body.Regions;
    const regions = Array.isArray(regionsRaw)
      ? regionsRaw.map((region) => {
          const r = (region ?? {}) as Record<string, unknown>;
          const resellersRaw = r.resellers ?? r.Resellers;
          const resellers = Array.isArray(resellersRaw)
            ? resellersRaw.map((item) =>
                this.normalizeReceiptHandoverReseller((item ?? {}) as Record<string, unknown>)
              )
            : [];
          return {
            id: String(r.id ?? r.Id ?? ''),
            name: String(r.name ?? r.Name ?? ''),
            resellers,
          };
        })
      : [];
    return { regions };
  }

  private normalizeReceiptHandoverRecord(raw: unknown): ReceiptHandoverRecord {
    if (raw == null || typeof raw !== 'object') {
      return raw as ReceiptHandoverRecord;
    }
    const r = raw as Record<string, unknown>;
    const num = (...keys: string[]) => {
      for (const key of keys) {
        const value = r[key];
        if (value == null || value === '') continue;
        const n = Number(value);
        if (Number.isFinite(n)) return n;
      }
      return 0;
    };
    const totalProfitAmount = num(
      'totalProfitAmount',
      'TotalProfitAmount',
      'totalProfit',
      'TotalProfit'
    );
    return {
      id: String(r.id ?? r.Id ?? ''),
      agentResellerId: (r.agentResellerId ?? r.AgentResellerId ?? null) as string | null,
      resellerName: String(r.resellerName ?? r.ResellerName ?? ''),
      regionId: String(r.regionId ?? r.RegionId ?? ''),
      regionName: String(r.regionName ?? r.RegionName ?? ''),
      totalIncomingAmount: num('totalIncomingAmount', 'TotalIncomingAmount'),
      totalProfitAmount,
      receivedAmount: num('receivedAmount', 'ReceivedAmount'),
      remainingAmount: num('remainingAmount', 'RemainingAmount'),
      handedByEmployeeUserId: String(r.handedByEmployeeUserId ?? r.HandedByEmployeeUserId ?? ''),
      handedByEmployeeName: String(r.handedByEmployeeName ?? r.HandedByEmployeeName ?? ''),
      recordedByUserName: String(r.recordedByUserName ?? r.RecordedByUserName ?? ''),
      handoverDate: String(r.handoverDate ?? r.HandoverDate ?? ''),
      notes: (r.notes ?? r.Notes ?? null) as string | null | undefined,
      createdAt: String(r.createdAt ?? r.CreatedAt ?? ''),
    };
  }

  async getReceiptHandoverContext(agentId?: string): Promise<ReceiptHandoverContext> {
    const params: Record<string, string> = {};
    if (agentId?.trim()) params.agentId = agentId.trim();
    const response: AxiosResponse<ReceiptHandoverContext> = await this.api.get('/ReceiptHandover/context', { params });
    return this.normalizeReceiptHandoverContext(response.data);
  }

  async getReceiptHandoverRecords(params: {
    page: number;
    pageSize: number;
    agentId?: string;
    regionId?: string;
    agentResellerId?: string;
    year?: number;
    month?: number;
  }): Promise<PaginatedResponse<ReceiptHandoverRecord>> {
    const query: Record<string, string | number> = {
      page: params.page,
      pageSize: params.pageSize,
    };
    if (params.agentId) query.agentId = params.agentId;
    if (params.regionId) query.regionId = params.regionId;
    if (params.agentResellerId) query.agentResellerId = params.agentResellerId;
    if (params.year) query.year = params.year;
    if (params.month) query.month = params.month;
    const response: AxiosResponse<PaginatedResponse<ReceiptHandoverRecord>> = await this.api.get('/ReceiptHandover/records', {
      params: query,
    });
    const body = response.data;
    const data = Array.isArray(body?.data)
      ? body.data.map((row) => this.normalizeReceiptHandoverRecord(row))
      : [];
    return { ...body, data };
  }

  async createReceiptHandover(
    body: ReceiptHandoverCreateRequest,
    agentId?: string
  ): Promise<ReceiptHandoverRecord> {
    const params: Record<string, string> = {};
    if (agentId?.trim()) params.agentId = agentId.trim();
    const response: AxiosResponse<ReceiptHandoverRecord> = await this.api.post('/ReceiptHandover', body, { params });
    return this.normalizeReceiptHandoverRecord(response.data);
  }

  // Profile/Package endpoints
  async getProfiles(params?: ProfileListParams): Promise<PaginatedResponse<Profile>> {
    const response: AxiosResponse<PaginatedResponse<Profile> | Profile[]> = await this.api.get('/subscribers/profiles', {
      params: params ? {
        page: params.page,
        pageSize: params.pageSize,
        searchTerm: params.searchTerm || undefined,
        sortBy: params.sortBy || undefined,
        sortDescending: params.sortDescending,
        status: params.status,
        regionId: params.regionId || undefined,
        resellerId: params.resellerId || undefined,
      } : undefined,
    });
    const data = response.data;
    if (Array.isArray(data)) {
      return {
        data,
        currentPage: 1,
        pageSize: data.length,
        totalItems: data.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
        totalCount: data.length,
        pageNumber: 1,
      };
    }
    return data as PaginatedResponse<Profile>;
  }

  async createProfile(profileData: ProfileCreateRequest): Promise<Profile> {
    const response: AxiosResponse<Profile> = await this.api.post('/subscribers/profiles', profileData);
    return response.data;
  }

  async updateProfile(id: string, profileData: ProfileUpdateRequest): Promise<Profile> {
    const response: AxiosResponse<Profile> = await this.api.put(`/subscribers/profiles/${id}`, profileData);
    return response.data;
  }

  async deleteProfile(id: string): Promise<void> {
    await this.api.delete(`/subscribers/profiles/${id}`);
  }

  private normalizeSynchronizationDiffRow(r: any): import('../types').CashbackSynchronizationFtthRow {
    const subscriberName = r?.subscriberName ?? r?.SubscriberName ?? null;
    const externalMsisdn = r?.externalMsisdn ?? r?.ExternalMsisdn ?? null;
    const localUsername = r?.localUsername ?? r?.LocalUsername ?? null;
    const externalEndDate = r?.externalEndDate ?? r?.ExternalEndDate ?? null;
    const localExpirationDate = r?.localExpirationDate ?? r?.LocalExpirationDate ?? null;
    const externalOfferName = r?.externalOfferName ?? r?.ExternalOfferName ?? null;
    const localProfileName = r?.localProfileName ?? r?.LocalProfileName ?? null;
    const offerName = r?.offerName ?? r?.OfferName ?? externalOfferName ?? null;
    const expirationDate = r?.expirationDate ?? r?.ExpirationDate ?? externalEndDate ?? null;
    const diffFieldsRaw = r?.diffFields ?? r?.DiffFields;
    const diffFields = Array.isArray(diffFieldsRaw)
      ? diffFieldsRaw.map((x: unknown) => String(x))
      : undefined;

    return {
      subscriberId: r?.subscriberId ?? r?.SubscriberId ?? null,
      customerId: r?.customerId ?? r?.CustomerId ?? null,
      customerName: r?.customerName ?? r?.CustomerName ?? subscriberName ?? r?.firstname ?? r?.Firstname ?? null,
      subscriberName,
      deviceUsername:
        r?.deviceUsername ?? r?.DeviceUsername ?? localUsername ?? externalMsisdn ?? r?.username ?? r?.Username ?? null,
      localUsername,
      externalMsisdn,
      subscriptionName:
        r?.subscriptionName ??
        r?.SubscriptionName ??
        externalOfferName ??
        localProfileName ??
        offerName ??
        r?.profile_details?.name ??
        r?.ProfileDetails?.name ??
        null,
      offerName,
      externalOfferName,
      localProfileName,
      subscriptionEndsAt:
        r?.subscriptionEndsAt ??
        r?.SubscriptionEndsAt ??
        externalEndDate ??
        expirationDate ??
        r?.new_expiration ??
        r?.NewExpiration ??
        null,
      expirationDate,
      externalEndDate,
      localSubscriptionEndsAt:
        r?.localSubscriptionEndsAt ?? r?.LocalSubscriptionEndsAt ?? localExpirationDate ?? null,
      localExpirationDate,
      localActivationDate: r?.localActivationDate ?? r?.LocalActivationDate ?? null,
      zoneId: r?.zoneId ?? r?.ZoneId ?? null,
      activationType: r?.activationType ?? r?.ActivationType ?? null,
      diffFields,
      externalSubscriptionActive: r?.externalSubscriptionActive ?? r?.ExternalSubscriptionActive ?? null,
      localSubscriptionActive: r?.localSubscriptionActive ?? r?.LocalSubscriptionActive ?? null,
      firstname: r?.firstname ?? r?.Firstname ?? null,
      profile_details: r?.profile_details ?? r?.ProfileDetails ?? null,
      new_expiration: r?.new_expiration ?? r?.NewExpiration ?? externalEndDate ?? null,
      parent_username: r?.parent_username ?? r?.ParentUsername ?? null,
      username: r?.username ?? r?.Username ?? localUsername ?? externalMsisdn ?? null,
      activation_method: r?.activation_method ?? r?.ActivationMethod ?? null,
    };
  }

  private normalizeSynchronizationDiffResponse(body: any): CashbackSynchronizationFtthResponse {
    const rawRows = body?.differences ?? body?.Differences ?? body?.data ?? body?.Data ?? [];
    const data = Array.isArray(rawRows) ? rawRows.map((r) => this.normalizeSynchronizationDiffRow(r)) : [];
    return {
      ...body,
      externalRowCount: body?.externalRowCount ?? body?.ExternalRowCount,
      localSubscriberCount: body?.localSubscriberCount ?? body?.LocalSubscriberCount,
      matchedPairCount: body?.matchedPairCount ?? body?.MatchedPairCount,
      data,
      count: data.length,
      serviceFees: this.normalizeServiceFeesList(body?.serviceFees ?? body?.ServiceFees),
    };
  }

  private buildSynchronizationDiffSaveBody(
    row: import('../types').CashbackSynchronizationFtthRow,
    options?: { serviceFeesId?: string; serviceFeesAmountPaid?: number }
  ): import('../types').SynchronizationDiffSaveRequest {
    const body: import('../types').SynchronizationDiffSaveRequest = {
      customerId: row.customerId ?? row.subscriberId ?? undefined,
      customerName:
        (row.customerName ?? row.subscriberName ?? row.firstname ?? undefined) || undefined,
      deviceUsername:
        (row.deviceUsername ?? row.localUsername ?? row.externalMsisdn ?? row.username ?? undefined) ||
        undefined,
      subscriptionName:
        (row.subscriptionName ??
          row.externalOfferName ??
          row.localProfileName ??
          row.offerName ??
          row.profile_details?.name ??
          undefined) ||
        undefined,
      subscriptionEndsAt:
        (row.subscriptionEndsAt ??
          row.externalEndDate ??
          row.expirationDate ??
          row.new_expiration ??
          undefined) ||
        undefined,
      zoneId: row.zoneId ?? undefined,
    };
    if (options?.serviceFeesId) {
      body.serviceFeesId = options.serviceFeesId;
      body.serviceFeesAmountPaid = options.serviceFeesAmountPaid ?? 0;
    }
    return body;
  }

  private normalizeServiceFeesList(raw: unknown): ServiceFees[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((f: any) => {
        const resellerIdsRaw = f?.resellerIds ?? f?.ResellerIds;
        const resellerIds = Array.isArray(resellerIdsRaw)
          ? resellerIdsRaw.map((id: unknown) => String(id)).filter(Boolean)
          : [];
        return {
          id: String(f?.id ?? f?.Id ?? ''),
          agentId: String(f?.agentId ?? f?.AgentId ?? ''),
          name: String(f?.name ?? f?.Name ?? ''),
          price: Number(f?.price ?? f?.Price ?? 0) || 0,
          resellerIds,
        };
      })
      .filter((f) => f.id);
  }

  private normalizeMaterial(m: any): Material {
    return {
      ...m,
      id: m?.id ?? m?.Id ?? '',
      name: m?.name ?? m?.Name ?? '',
      imagePngUrl: m?.imagePngUrl ?? m?.ImagePngUrl ?? null,
      quantity: Number(m?.quantity ?? m?.Quantity ?? 0) || 0,
      agentPrice: Number(m?.agentPrice ?? m?.AgentPrice ?? 0) || 0,
      subscriberPrice: Number(m?.subscriberPrice ?? m?.SubscriberPrice ?? 0) || 0,
      totalAgentAmount: Number(m?.totalAgentAmount ?? m?.TotalAgentAmount ?? 0) || 0,
      notes: m?.notes ?? m?.Notes ?? null,
      agentId: m?.agentId ?? m?.AgentId,
      createdAt: m?.createdAt ?? m?.CreatedAt,
      updatedAt: m?.updatedAt ?? m?.UpdatedAt,
    };
  }

  /** قائمة المواد — GET /api/Materials مع ترقيم وفلترة (searchTerm: اسم المادة أو الملاحظات) */
  async getMaterials(
    agentId?: string,
    params?: { page?: number; pageSize?: number; searchTerm?: string }
  ): Promise<PaginatedResponse<Material>> {
    const queryParams: Record<string, number | string | undefined> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (agentId) queryParams.agentId = agentId;
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();

    const response: AxiosResponse<PaginatedResponse<Material> | Material[]> = await this.api.get('/Materials', {
      params: queryParams,
    });
    const data = response.data;
    if (Array.isArray(data)) {
      const normalized = data.map((m) => this.normalizeMaterial(m));
      const total = normalized.length;
      return {
        data: normalized,
        currentPage: 1,
        pageSize: total,
        totalItems: total,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
        totalCount: total,
        pageNumber: 1,
      };
    }
    const paginated = data as PaginatedResponse<Material>;
    const totalItems = paginated.totalItems ?? paginated.totalCount ?? (paginated.data?.length ?? 0);
    const currentPage = paginated.currentPage ?? paginated.pageNumber ?? 1;
    const pageSize = paginated.pageSize ?? 10;
    return {
      data: (paginated.data ?? []).map((m: any) => this.normalizeMaterial(m)),
      currentPage,
      pageSize,
      totalItems,
      totalPages: paginated.totalPages ?? 1,
      hasNextPage: paginated.hasNextPage ?? false,
      hasPreviousPage: paginated.hasPreviousPage ?? false,
      totalCount: totalItems,
      pageNumber: currentPage,
    };
  }

  /** إضافة مادة — POST /api/Materials (أدمن/وكيل/مدير ثانوي، اختياري: agentId للأدمن) */
  async createMaterial(data: MaterialCreateRequest, agentId?: string): Promise<Material> {
    const response: AxiosResponse<Material> = await this.api.post('/Materials', data, {
      params: agentId ? { agentId } : undefined,
    });
    return this.normalizeMaterial(response.data);
  }

  /** تعديل مادة — PUT /api/Materials/{id} (اختياري: agentId للأدمن) */
  async updateMaterial(id: string, data: MaterialUpdateRequest, agentId?: string): Promise<Material> {
    const response: AxiosResponse<Material> = await this.api.put(`/Materials/${id}`, data, {
      params: agentId ? { agentId } : undefined,
    });
    return this.normalizeMaterial(response.data);
  }

  /** حذف مادة — DELETE /api/Materials/{id} (اختياري: agentId للأدمن) */
  async deleteMaterial(id: string, agentId?: string): Promise<void> {
    await this.api.delete(`/Materials/${id}`, {
      params: agentId ? { agentId } : undefined,
    });
  }

  /** صرف/بيع مادة — POST /api/Materials/disburse (اختياري: agentId للأدمن)، يُرجع السجل المُنشأ مع رقم الفاتورة عند البيع */
  async postMaterialDisburse(data: MaterialDisburseRequest, agentId?: string): Promise<MaterialDisbursement> {
    const response = await this.api.post<MaterialDisbursement>('/Materials/disburse', data, {
      params: agentId ? { agentId } : undefined,
    });
    return response.data;
  }

  /** استرجاع مادة — POST /api/Materials/disbursements/return (اختياري: agentId للأدمن) */
  async postMaterialReturn(data: MaterialReturnRequest, agentId?: string): Promise<void> {
    await this.api.post('/Materials/disbursements/return', data, {
      params: agentId ? { agentId } : undefined,
    });
  }

  /** قائمة المواد المصروفة — GET /api/Materials/disbursements مع فلترة وترقيم وإحصائيات */
  async getMaterialDisbursements(
    agentId?: string,
    params?: {
      page?: number;
      pageSize?: number;
      searchTerm?: string;
      disbursementType?: number;
      fromDate?: string;
      toDate?: string;
    }
  ): Promise<MaterialDisbursementsResponse> {
    const queryParams: Record<string, number | string | undefined> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (agentId) queryParams.agentId = agentId;
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.disbursementType !== undefined && params?.disbursementType !== null)
      queryParams.disbursementType = params.disbursementType;
    if (params?.fromDate?.trim()) queryParams.fromDate = params.fromDate.trim().split('T')[0];
    if (params?.toDate?.trim()) queryParams.toDate = params.toDate.trim().split('T')[0];

    const response: AxiosResponse<MaterialDisbursementsResponse> = await this.api.get('/Materials/disbursements', {
      params: queryParams,
    });
    const data = response.data;
    if (Array.isArray(data)) {
      return {
        data,
        currentPage: 1,
        pageSize: data.length,
        totalItems: data.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      };
    }
    const raw = data as { data?: MaterialDisbursement[]; Data?: MaterialDisbursement[]; currentPage?: number; pageSize?: number; totalItems?: number; totalPages?: number; hasNextPage?: boolean; hasPreviousPage?: boolean; statistics?: MaterialDisbursementsResponse['statistics'] };
    const items = raw.data ?? raw.Data ?? [];
    return {
      data: items,
      currentPage: raw.currentPage ?? 1,
      pageSize: raw.pageSize ?? 10,
      totalItems: raw.totalItems ?? 0,
      totalPages: raw.totalPages ?? 1,
      hasNextPage: raw.hasNextPage ?? false,
      hasPreviousPage: raw.hasPreviousPage ?? false,
      statistics: raw.statistics,
    };
  }

  // Subscriber endpoints

  /**
   * تصدير/سحب مشتركي FTTH — POST /providers/sas/ftth-subscribers-export
   * query: agentId (أدمن)، resellerId، expirationFrom، expirationTo (اختياري)
   */
  async exportFtthSubscribers(
    query: {
      agentId?: string;
      resellerId?: string;
      expirationFrom?: string;
      expirationTo?: string;
    },
    body: FtthSubscribersExportBody | Record<string, never>
  ): Promise<FtthSubscribersExportResponse> {
    const params: Record<string, string> = {};
    if (query.agentId) params.agentId = query.agentId;
    if (query.resellerId) params.resellerId = query.resellerId;
    if (query.expirationFrom) params.expirationFrom = query.expirationFrom;
    if (query.expirationTo) params.expirationTo = query.expirationTo;
    const response = await this.api.post<FtthSubscribersExportResponse>(
      '/providers/sas/ftth-subscribers-export',
      body,
      {
        params: Object.keys(params).length ? params : undefined,
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    const data = response.data ?? {};
    return {
      ...data,
      serviceFees: this.normalizeServiceFeesList(data.serviceFees ?? (data as any).ServiceFees),
    };
  }

  /**
   * حفظ قائمة مشتركي FTTH المُصدَّرة في قاعدة الوكيل — POST /providers/sas/ftth-subscribers-import
   */
  async importFtthSubscribers(
    payload: { data: unknown[] },
    query?: { agentId?: string; resellerId?: string }
  ): Promise<FtthSubscribersImportResponse> {
    const params: Record<string, string> = {};
    if (query?.agentId) params.agentId = query.agentId;
    if (query?.resellerId) params.resellerId = query.resellerId;
    const response = await this.api.post<FtthSubscribersImportResponse>(
      '/providers/sas/ftth-subscribers-import',
      payload,
      {
        params: Object.keys(params).length ? params : undefined,
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data ?? {};
  }

  /**
   * تصدير/سحب مشتركي SAS أو Earthlink — POST /providers/sas/sas-subscribers-export
   * (للوحات FTTH استخدم ftth-subscribers-export؛ هذا المسار يرد 400 إن كان الرسيلر FTTH)
   */
  async exportSasSubscribers(
    query: {
      agentId?: string;
      resellerId?: string;
      expirationFrom?: string;
      expirationTo?: string;
    },
    body: SasSubscribersExportBody | Record<string, never>
  ): Promise<SasSubscribersExportResponse> {
    const params: Record<string, string> = {};
    if (query.agentId) params.agentId = query.agentId;
    if (query.resellerId) params.resellerId = query.resellerId;
    if (query.expirationFrom) params.expirationFrom = query.expirationFrom;
    if (query.expirationTo) params.expirationTo = query.expirationTo;
    const response = await this.api.post<SasSubscribersExportResponse>(
      '/providers/sas/sas-subscribers-export',
      body,
      {
        params: Object.keys(params).length ? params : undefined,
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    const data = response.data ?? {};
    return {
      ...data,
      serviceFees: this.normalizeServiceFeesList(data.serviceFees ?? (data as any).ServiceFees),
    };
  }

  /**
   * حفظ قائمة مشتركي SAS المُصدَّرة في قاعدة الوكيل — POST /providers/sas/sas-subscribers-import
   */
  async importSasSubscribers(
    payload: { data: unknown[] },
    params?: { agentId?: string; resellerId?: string }
  ): Promise<SasSubscribersImportResponse> {
    const query: Record<string, string> = {};
    if (params?.agentId) query.agentId = params.agentId;
    if (params?.resellerId) query.resellerId = params.resellerId;
    const response = await this.api.post<SasSubscribersImportResponse>(
      '/providers/sas/sas-subscribers-import',
      payload,
      {
        params: Object.keys(query).length ? query : undefined,
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data ?? {};
  }

  async getSubscribers(params?: PaginationParams): Promise<PaginatedResponse<Subscriber>> {
    try {
      // تنظيف params - إزالة undefined values
      const cleanParams: any = {};
      if (params?.page !== undefined) cleanParams.Page = params.page;
      if (params?.pageSize !== undefined) cleanParams.PageSize = params.pageSize;
      // الباكند يستخدم searchTerm بدلاً من search
      if (params?.search && params.search.trim()) {
        cleanParams.searchTerm = params.search.trim();
      }
      // الباكند يستخدم Status (بحرف S كبير)
      if (params?.status) cleanParams.Status = params.status;
      if (params?.role) cleanParams.role = params.role;
      if (params?.sortBy) cleanParams.sortBy = params.sortBy;
      if (params?.sortDescending !== undefined) cleanParams.sortDescending = params.sortDescending === true;
      if (params?.maxDaysUntilExpiry !== undefined && params.maxDaysUntilExpiry >= 0) {
        cleanParams.maxDaysUntilExpiry = params.maxDaysUntilExpiry;
      }
      if (params?.fat?.trim()) cleanParams.fat = params.fat.trim();
      if (params?.apartmentNumber?.trim()) cleanParams.apartmentNumber = params.apartmentNumber.trim();
      if (params?.zone?.trim()) cleanParams.zone = params.zone.trim();
      const profileIds = (params?.profileIds ?? []).map((id) => id.trim()).filter(Boolean);
      if (profileIds.length > 0) {
        cleanParams.profileIds = profileIds;
      } else if (params?.profileId?.trim()) {
        cleanParams.profileId = params.profileId.trim();
      }
      if (params?.noteType !== undefined && params.noteType !== null) {
        cleanParams.noteType = params.noteType;
      }
      if (params?.expirationFromDate?.trim()) {
        cleanParams.ExpirationFromDate = params.expirationFromDate.trim().split('T')[0];
      }
      if (params?.expirationToDate?.trim()) {
        cleanParams.ExpirationToDate = params.expirationToDate.trim().split('T')[0];
      }
      if (params?.resellerId?.trim()) {
        cleanParams.resellerId = params.resellerId.trim();
      }
      if (params?.regionId?.trim()) {
        cleanParams.regionId = params.regionId.trim();
      }
      if (params?.hasExtensionActivation) {
        cleanParams.hasExtensionActivation = true;
      }
      
      console.log('🌐 API: getSubscribers called with params:', cleanParams);
      console.log('🌐 API: Full URL will be:', this.api.defaults.baseURL + '/subscribers?' + new URLSearchParams(cleanParams).toString());
      
      const response: AxiosResponse<PaginatedResponse<Subscriber>> = await this.api.get('/subscribers', {
        params: cleanParams,
        paramsSerializer: { indexes: null },
      });
      console.log('✅ API: getSubscribers response received:', {
        totalItems: response.data.totalItems,
        dataLength: response.data.data?.length,
        currentPage: response.data.currentPage
      });
      
      // معالجة البيانات القادمة من الباكند للتأكد من التطابق
      const processedData = {
        ...response.data,
        data: response.data.data.map((subscriber: any) => ({
          ...subscriber,
          // التأكد من أن paymentStatus صحيح (إذا كان 0، استخدم Unknown)
          paymentStatus: subscriber.paymentStatus === 0 ? PaymentStatus.Unknown : subscriber.paymentStatus,
          paymentMethod: subscriber.paymentMethod ?? subscriber.PaymentMethod ?? null,
          // إضافة expirationDate إذا لم يكن موجوداً (احسبه من activationDate + renewalPeriod)
          expirationDate: subscriber.expirationDate || subscriber.activationDate,
        }))
      };
      
      return processedData;
    } catch (error) {
      console.error('Error fetching subscribers:', error);
      // إرجاع بيانات وهمية للتطوير
      const mockSubscribers: Subscriber[] = [
        {
          id: '1',
          username: 'ahmed123',
          firstName: 'أحمد',
          lastName: 'محمد',
          fullName: 'أحمد محمد',
          phoneNumber: '07701234567',
          note: 'مشترك نشط',
          isActive: true,
          activationDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          expirationDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
          subscriptionType: SubscriptionType.Paid,
          status: SubscriptionStatus.Active,
          paymentStatus: PaymentStatus.Paid,
          daysUntilExpiry: 25,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          profileName: 'باقة شهرية',
          profilePrice: 25000,
          agentCompanyName: 'وكيل بغداد'
        },
        {
          id: '2',
          username: 'fatima456',
          firstName: 'فاطمة',
          lastName: 'علي',
          fullName: 'فاطمة علي',
          phoneNumber: '07701234568',
          note: 'مشترك جديد',
          isActive: true,
          activationDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
          expirationDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          subscriptionType: SubscriptionType.Paid,
          status: SubscriptionStatus.Active,
          paymentStatus: PaymentStatus.Unpaid,
          daysUntilExpiry: 3,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          profileName: 'باقة أسبوعية',
          profilePrice: 8000,
          agentCompanyName: 'وكيل بغداد'
        }
      ];
      
      return {
        data: mockSubscribers,
        currentPage: 1,
        pageSize: 10,
        totalItems: mockSubscribers.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
        totalCount: mockSubscribers.length,
        pageNumber: 1
      };
    }
  }

  async getSubscriberById(id: string): Promise<Subscriber> {
    const response: AxiosResponse<Subscriber> = await this.api.get(`/subscribers/${id}`);
    // معالجة البيانات للتأكد من التطابق
    const d = response.data as any;
    const mr = d.maintenanceRecords ?? d.MaintenanceRecords;
    return {
      ...response.data,
      paymentStatus: response.data.paymentStatus === 0 ? PaymentStatus.Unknown : response.data.paymentStatus,
      paymentMethod: d.paymentMethod ?? d.PaymentMethod ?? null,
      expirationDate: response.data.expirationDate || response.data.activationDate,
      maintenanceRecords: Array.isArray(mr) ? mr : [],
    };
  }

  async createSubscriber(subscriberData: SubscriberCreateRequest): Promise<Subscriber> {
    const response: AxiosResponse<Subscriber> = await this.api.post('/subscribers', subscriberData);
    return response.data;
  }

  async updateSubscriber(id: string, subscriberData: SubscriberUpdateRequest): Promise<Subscriber> {
    const response: AxiosResponse<Subscriber> = await this.api.put(`/subscribers/${id}`, subscriberData);
    return response.data;
  }

  /** تحديث noteType و note فقط */
  async updateSubscriberNote(id: string, noteType: number | null, note: string): Promise<Subscriber> {
    const payload: { noteType: number | null; note: string } = {
      noteType: noteType ?? 0,
      note: note || '',
    };
    const response: AxiosResponse<Subscriber> = await this.api.patch(`/subscribers/${id}`, payload);
    return response.data;
  }

  async deleteSubscriber(id: string): Promise<void> {
    await this.api.delete(`/subscribers/${id}`);
  }

  /**
   * إرسال رسالة تنبيه واحدة عبر `POST .../send-whatsapp-alert` (لا يُستدعى تفعيل منفصل ولا تفاصيل منفصلة).
   * الاسم التاريخي `sendWhatsAppReminder` يبقى لتوافق الاستدعاءات؛ السلوك هو نفس `sendWhatsAppAlert`.
   */
  async sendWhatsAppReminder(subscriberId: string): Promise<void> {
    await this.sendWhatsAppAlert(subscriberId);
  }

  /** مهلة أطول لإرسال واتساب لأن wwebjs على Railway قد يستغرق وقتاً */
  static readonly WHATSAPP_SEND_TIMEOUT_MS = 60000;

  /** مزامنة SAS/FTTH (جلب قائمة، JSON، إلخ) قد تتجاوز دقيقتين بعد توسيع السكربت */
  static readonly SAS_SYNC_TIMEOUT_MS = 600_000; // 10 minutes

  /** إرسال رسالة التفعيل/التجديد فقط عبر wwebjs-api */
  async sendWhatsAppActivation(subscriberId: string): Promise<void> {
    await this.api.post(`/subscribers/${subscriberId}/send-whatsapp-activation`, undefined, {
      timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
    });
  }

  /** إرسال رسالة التنبيه فقط عبر wwebjs-api */
  async sendWhatsAppAlert(subscriberId: string): Promise<void> {
    await this.api.post(`/subscribers/${subscriberId}/send-whatsapp-alert`, undefined, {
      timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
    });
  }

  /** إرسال رسالة الدين او التفاصيل فقط عبر wwebjs-api. paidAmount = المبلغ المسدَّد الإجمالي. */
  async sendWhatsAppDetails(subscriberId: string, paidAmount?: number): Promise<void> {
    const params =
      paidAmount != null && paidAmount > 0 ? { paidAmount } : undefined;
    await this.api.post(`/subscribers/${subscriberId}/send-whatsapp-details`, undefined, {
      params,
      timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
    });
  }

  /** إرسال تنبيه تسديد الدين عبر القالب المستقل DebtAlertMessage */
  async sendWhatsAppDebtAlert(subscriberId: string, paidAmount?: number): Promise<void> {
    const params =
      paidAmount != null && paidAmount > 0 ? { paidAmount } : undefined;
    await this.api.post(`/subscribers/${subscriberId}/send-whatsapp-debt-alert`, undefined, {
      params,
      timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
    });
  }

  async getSubscriberInfo(username: string): Promise<SubscriberInfo> {
    const response: AxiosResponse<SubscriberInfo> = await this.api.get(`/subscribers/info/${username}`);
    return response.data;
  }

  /** تسجيل دخول تطبيق المشترك — POST /SubscriberApp/login */
  async subscriberAppLogin(fullName: string, phoneNumber: string): Promise<SubscriberAppLoginResponse> {
    const body = { fullName, phoneNumber };
    const opts = { skipAuthRedirect: true as const, useSubscriberAuth: false as const };
    try {
      const response = await this.api.post<SubscriberAppLoginResponse>('/SubscriberApp/login', body, opts);
      return response.data;
    } catch (err: unknown) {
      const status = (err as { status?: number; response?: { status?: number } })?.status
        ?? (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 405) {
        const response = await this.api.post<SubscriberAppLoginResponse>('/Subscribers/info', body, opts);
        return response.data;
      }
      throw err;
    }
  }

  /** بيانات المشترك — GET /SubscriberApp/me */
  async getSubscriberAppMe(): Promise<SubscriberAppMeResponse> {
    const response = await this.api.get<unknown>('/SubscriberApp/me', {
      useSubscriberAuth: true,
      skipAuthRedirect: true,
    });
    return this.normalizeSubscriberAppMe(response.data);
  }

  /** سجل التفعيلات — GET /SubscriberApp/renewals */
  async getSubscriberAppRenewals(
    page: number = 1,
    pageSize: number = 10
  ): Promise<PaginatedResponse<SubscriberAppRenewalDto>> {
    const response = await this.api.get<PaginatedResponse<SubscriberAppRenewalDto>>('/SubscriberApp/renewals', {
      params: { page, pageSize },
      useSubscriberAuth: true,
      skipAuthRedirect: true,
    });
    const body = response.data;
    const raw = body?.data ?? [];
    const data = Array.isArray(raw)
      ? raw.map((item) => this.normalizeSubscriberAppRenewal(item))
      : [];
    return { ...body, data };
  }

  private normalizeSubscriberAppMe(raw: unknown): SubscriberAppMeResponse {
    if (raw == null || typeof raw !== 'object') {
      return raw as SubscriberAppMeResponse;
    }
    const r = raw as Record<string, unknown>;
    const str = (camel: string, pascal: string) => {
      const v = r[camel] ?? r[pascal];
      return v == null || v === '' ? undefined : String(v);
    };
    const num = (camel: string, pascal: string, fallback = 0) => {
      const v = r[camel] ?? r[pascal];
      const n = Number(v);
      return Number.isFinite(n) ? n : fallback;
    };
    const po = r.paymentOptions ?? r.PaymentOptions;
    const ann = r.announcements ?? r.Announcements;
    return {
      id: String(r.id ?? r.Id ?? ''),
      username: str('username', 'Username') ?? '',
      fullName: str('fullName', 'FullName') ?? '',
      phoneNumber: str('phoneNumber', 'PhoneNumber') ?? '',
      expirationDate: str('expirationDate', 'ExpirationDate') ?? '',
      daysRemaining: num('daysRemaining', 'DaysRemaining'),
      isExpired: Boolean(r.isExpired ?? r.IsExpired),
      profileName: str('profileName', 'ProfileName') ?? '',
      salePrice: (() => {
        const v = r.salePrice ?? r.SalePrice;
        if (v == null || v === '') return undefined;
        const n = Number(v);
        return Number.isFinite(n) ? n : undefined;
      })(),
      regionName: str('regionName', 'RegionName'),
      agentResellerName: str('agentResellerName', 'AgentResellerName'),
      agentPhone: str('agentPhone', 'AgentPhone'),
      paymentOptions: Array.isArray(po) ? (po as SubscriberAppMeResponse['paymentOptions']) : undefined,
      announcements: Array.isArray(ann) ? (ann as SubscriberAppMeResponse['announcements']) : undefined,
    };
  }

  private normalizeSubscriberAppRenewal(raw: unknown): SubscriberAppRenewalDto {
    if (raw == null || typeof raw !== 'object') {
      return raw as SubscriberAppRenewalDto;
    }
    const r = raw as Record<string, unknown>;
    const str = (camel: string, pascal: string) => {
      const v = r[camel] ?? r[pascal];
      return v == null || v === '' ? undefined : String(v);
    };
    const num = (camel: string, pascal: string) => {
      const v = r[camel] ?? r[pascal];
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const itemsRaw = r.serviceFeesItems ?? r.ServiceFeesItems;
    const items = Array.isArray(itemsRaw) ? itemsRaw : [];
    const feesFromItems = items.reduce(
      (acc, item) => {
        const row = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const price = Number(row.serviceFeesPrice ?? row.ServiceFeesPrice ?? 0);
        const paid = Number(row.serviceFeesAmountPaid ?? row.ServiceFeesAmountPaid ?? 0);
        const remaining = Number(
          row.serviceFeesRemainingAmount ??
            row.ServiceFeesRemainingAmount ??
            Math.max(0, (Number.isFinite(price) ? price : 0) - (Number.isFinite(paid) ? paid : 0))
        );
        return {
          price: acc.price + (Number.isFinite(price) ? price : 0),
          paid: acc.paid + (Number.isFinite(paid) ? paid : 0),
          remaining: acc.remaining + (Number.isFinite(remaining) ? remaining : 0),
        };
      },
      { price: 0, paid: 0, remaining: 0 }
    );
    const serviceFeesPrice = num('serviceFeesPrice', 'ServiceFeesPrice') || feesFromItems.price;
    const serviceFeesAmountPaid =
      num('serviceFeesAmountPaid', 'ServiceFeesAmountPaid') || feesFromItems.paid;
    const serviceFeesRemainingAmount =
      num('serviceFeesRemainingAmount', 'ServiceFeesRemainingAmount') || feesFromItems.remaining;

    return {
      id: String(r.id ?? r.Id ?? ''),
      receiptNumber: str('receiptNumber', 'ReceiptNumber'),
      finalPrice: num('finalPrice', 'FinalPrice'),
      amountPaid: num('amountPaid', 'AmountPaid'),
      remainingAmount: num('remainingAmount', 'RemainingAmount'),
      totalPrice: (() => {
        const v = r.totalPrice ?? r.TotalPrice;
        if (v != null && v !== '') {
          const n = Number(v);
          if (Number.isFinite(n)) return n;
        }
        return num('finalPrice', 'FinalPrice') + serviceFeesPrice;
      })(),
      renewalDate: str('renewalDate', 'RenewalDate') ?? '',
      newExpirationDate: str('newExpirationDate', 'NewExpirationDate') ?? '',
      newProfileName: str('newProfileName', 'NewProfileName'),
      paymentStatus: num('paymentStatus', 'PaymentStatus'),
      wifiCode: (r.wifiCode ?? r.WiFiCode ?? r.WifiCode ?? null) as string | null,
      serviceFeesPrice,
      serviceFeesAmountPaid,
      serviceFeesRemainingAmount,
    };
  }

  /** @deprecated استخدم getSubscriberAppMe */
  async getSubscriberInfoForApp(username: string): Promise<SubscriberInfo> {
    const response: AxiosResponse<SubscriberInfo> = await this.api.get(`/subscribers/info/${encodeURIComponent(username)}`, {
      useSubscriberAuth: true,
      skipAuthRedirect: true,
    });
    return response.data;
  }

  /** إنشاء طلب صيانة — POST /SubscriberApp/maintenance-requests */
  async createSubscriberMaintenanceRequest(data: SubscriberMaintenanceRequestCreate): Promise<SubscriberMaintenanceRequestDto> {
    const response = await this.api.post<SubscriberMaintenanceRequestDto>('/SubscriberApp/maintenance-requests', data, {
      useSubscriberAuth: true,
      skipAuthRedirect: true,
    });
    return response.data;
  }

  /** جلب طلبات الصيانة — GET /SubscriberApp/maintenance-requests */
  async getSubscriberMaintenanceRequests(): Promise<SubscriberMaintenanceRequestDto[]> {
    const response = await this.api.get<SubscriberMaintenanceRequestDto[]>('/SubscriberApp/maintenance-requests', {
      useSubscriberAuth: true,
      skipAuthRedirect: true,
    });
    return Array.isArray(response.data) ? response.data : [];
  }

  /** جلب طلبات صيانة المشتركين للوكيل — GET /SubscriberMaintenanceRequests/agent */
  async getAgentSubscriberMaintenanceRequests(params?: {
    status?: number;
    agentId?: string;
  }): Promise<AgentSubscriberMaintenanceRequestDto[]> {
    const response = await this.api.get<unknown>('/SubscriberMaintenanceRequests/agent', { params });
    const list = Array.isArray(response.data) ? response.data : [];
    return list.map((item) => this.normalizeAgentSubscriberMaintenanceRequest(item));
  }

  /** قبول طلب صيانة — POST /SubscriberMaintenanceRequests/{id}/accept */
  async acceptSubscriberMaintenanceRequest(id: string): Promise<AgentSubscriberMaintenanceRequestDto> {
    const response = await this.api.post<unknown>(`/SubscriberMaintenanceRequests/${encodeURIComponent(id)}/accept`);
    return this.normalizeAgentSubscriberMaintenanceRequest(response.data);
  }

  private normalizeAgentSubscriberMaintenanceRequest(raw: unknown): AgentSubscriberMaintenanceRequestDto {
    if (raw == null || typeof raw !== 'object') {
      return raw as AgentSubscriberMaintenanceRequestDto;
    }
    const r = raw as Record<string, unknown>;
    const num = (camel: string, pascal: string) => {
      const v = r[camel] ?? r[pascal];
      const n = Number(v);
      return Number.isFinite(n) ? n : (v as number);
    };
    const str = (camel: string, pascal: string) => {
      const v = r[camel] ?? r[pascal];
      return v == null || v === '' ? undefined : String(v);
    };
    return {
      id: String(r.id ?? r.Id ?? ''),
      subscriberId: str('subscriberId', 'SubscriberId'),
      problemType: num('problemType', 'ProblemType'),
      problemTypeLabel: str('problemTypeLabel', 'ProblemTypeLabel'),
      description: str('description', 'Description'),
      alternativePhoneNumber: str('alternativePhoneNumber', 'AlternativePhoneNumber'),
      status: num('status', 'Status'),
      statusLabel: str('statusLabel', 'StatusLabel'),
      createdAt: str('createdAt', 'CreatedAt'),
      updatedAt: str('updatedAt', 'UpdatedAt'),
      acceptedAt: str('acceptedAt', 'AcceptedAt'),
      subscriberFullName: str('subscriberFullName', 'SubscriberFullName'),
      subscriberUsername: str('subscriberUsername', 'SubscriberUsername'),
      subscriberPhoneNumber: str('subscriberPhoneNumber', 'SubscriberPhoneNumber'),
      regionName: str('regionName', 'RegionName'),
      agentResellerName: str('agentResellerName', 'AgentResellerName'),
    };
  }

  /** إعدادات تطبيق المشترك (طريقة الدفع، رقم البطاقة، عنوان المكتب) — GET /api/AppSettings */
  async getAppSettings(): Promise<AppSettingsResponse> {
    const response = await this.api.get<AppSettingsResponse>('/AppSettings');
    return response.data;
  }

  /** تحديث إعدادات تطبيق المشترك — PUT /api/AppSettings */
  async updateAppSettings(data: AppSettingsUpdateRequest): Promise<AppSettingsResponse> {
    const response = await this.api.put<AppSettingsResponse>('/AppSettings', data);
    return response.data;
  }

  /** قائمة إعلانات الوكيل — GET /api/AppSettings/announcements */
  async getAgentAnnouncements(): Promise<AgentAnnouncementDto[]> {
    const response = await this.api.get<AgentAnnouncementDto[]>('/AppSettings/announcements');
    return response.data;
  }

  /** إعلان واحد — GET /api/AppSettings/announcements/{id} */
  async getAgentAnnouncementById(id: string): Promise<AgentAnnouncementDto> {
    const response = await this.api.get<AgentAnnouncementDto>(`/AppSettings/announcements/${id}`);
    return response.data;
  }

  /** إنشاء إعلان — POST /api/AppSettings/announcements */
  async createAgentAnnouncement(data: AgentAnnouncementCreateRequest): Promise<AgentAnnouncementDto> {
    const response = await this.api.post<AgentAnnouncementDto>('/AppSettings/announcements', data);
    return response.data;
  }

  /** تعديل إعلان — PUT /api/AppSettings/announcements/{id} */
  async updateAgentAnnouncement(id: string, data: AgentAnnouncementCreateRequest): Promise<AgentAnnouncementDto> {
    const response = await this.api.put<AgentAnnouncementDto>(`/AppSettings/announcements/${id}`, data);
    return response.data;
  }

  /** حذف إعلان — DELETE /api/AppSettings/announcements/{id} */
  async deleteAgentAnnouncement(id: string): Promise<void> {
    await this.api.delete(`/AppSettings/announcements/${id}`);
  }

  // Renewals
  async renewSubscribers(subscriberIds: string[]): Promise<void> {
    await this.api.post('/renewals', { subscriberIds });
  }

  async createRenewal(renewalData: RenewalData): Promise<any> {
    try {
      // Transform the data to match the expected API format
      const payload = {
        subscriberId: renewalData.subscriberId,
        newProfileId: renewalData.pinCardId ? null : renewalData.newProfileId,
        paymentStatus: renewalData.paymentStatus,
        overrideSalePrice: renewalData.overrideSalePrice ?? null,
        amountPaid: renewalData.amountPaid ?? null,
        debtDueDate: renewalData.debtDueDate ? `${renewalData.debtDueDate}T00:00:00` : null,
        notes: renewalData.notes || '',
        wiFiCode: renewalData.wifiCode || '',
        wiFiQRCode: renewalData.wiFiQRCode || null,
        remainingAmount: renewalData.remainingAmount || 0,
        /** وصف الدين — الباكند يحفظه في description للدين ويرجعه في الاستجابة. المفتاح المطلوب: debtDescription */
        debtDescription: renewalData.debtDescription || '',
        // إضافة معلومات إضافية لمساعدة الباكند على حساب التاريخ بشكل صحيح
        currentExpirationDate: renewalData.currentExpirationDate || null,
        renewalPeriod: renewalData.renewalPeriod || null,
        ...(renewalData.serviceFeesItems?.length
          ? {
              serviceFeesItems: renewalData.serviceFeesItems,
              serviceFeesId: renewalData.serviceFeesItems[0].serviceFeesId,
              serviceFeesPrice: renewalData.serviceFeesItems[0].serviceFeesPrice,
              serviceFeesAmountPaid: renewalData.serviceFeesItems[0].serviceFeesAmountPaid,
            }
          : renewalData.serviceFeesId
            ? {
                serviceFeesId: renewalData.serviceFeesId,
                ...(renewalData.serviceFeesPrice != null && renewalData.serviceFeesPrice >= 0
                  ? { serviceFeesPrice: renewalData.serviceFeesPrice }
                  : {}),
                serviceFeesAmountPaid: renewalData.serviceFeesAmountPaid ?? 0,
              }
            : {}),
        activationPaymentMethod:
          renewalData.activationPaymentMethod ?? ActivationPaymentMethod.Cash,
        activationChannel: renewalData.activationChannel ?? RenewalActivationChannel.Normal,
        renewalDate: renewalData.renewalDate ? `${renewalData.renewalDate}T00:00:00` : null,
        newExpirationDate: renewalData.newExpirationDate ? `${renewalData.newExpirationDate}T00:00:00` : null,
        pinCardId: renewalData.pinCardId || null,
        masterInvoiceImageUrl: renewalData.masterInvoiceImageUrl || null,
      };
      
      const response: AxiosResponse<any> = await this.api.post('/renewals', payload);
      
      // تسجيل استجابة الباك إند للتحقق من رقم الفاتورة
      console.log('Backend response for renewal creation:', response.data);
      console.log('Receipt number from backend:', response.data?.receiptNumber);
      
      return normalizeRenewalReceiptFromApi(response.data);
    } catch (error) {
      console.error('Error creating renewal:', error);
      throw error; // إعادة رمي الخطأ بدلاً من إرجاع بيانات وهمية
    }
  }

  /** تفعيل مباشر على لوحة FTTH — فقط لرسيلرات ServiceType.Ftth */
  async activateSubscriberOnFtthPanel(
    subscriberId: string,
    body?: { newProfileId?: string; commitmentPeriodMonths?: number },
  ): Promise<{ success: boolean; message: string; simulatedPrice?: number; requestId?: string; subscriptionId?: string }> {
    const response = await this.api.post(`/subscribers/${subscriberId}/ftth-panel-activate`, body ?? {});
    return response.data;
  }

  /** رفع صورة فاتورة الماستر قبل تأكيد التفعيل (+ OCR للمبلغ ورقم الحركة واسم المحوّل) */
  async uploadMasterInvoice(file: File): Promise<{
    url: string;
    message?: string;
    masterTransferAmount?: number | null;
    masterTransferNumber?: string | null;
    masterSenderName?: string | null;
    ocrOk?: boolean;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.api.post<{
      url: string;
      message?: string;
      masterTransferAmount?: number | null;
      masterTransferNumber?: string | null;
      masterSenderName?: string | null;
      ocrOk?: boolean;
    }>('/renewals/master-invoice', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    });
    return response.data;
  }

  /** قائمة تحويلات الماستر — GET /renewals/master-transfers */
  async getMasterTransfers(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    fromDate?: string;
    toDate?: string;
    resellerId?: string;
    regionId?: string;
    agentId?: string;
  }): Promise<PaginatedResponse<MasterTransferItem> & {
    masterActivationsCount?: number;
    masterDebtPaymentsCount?: number;
    totalMasterTransferAmount?: number;
    grossMasterTransferAmount?: number;
    totalMasterDisbursementAmount?: number;
  }> {
    const response = await this.api.get('/renewals/master-transfers', { params });
    return response.data;
  }

  /** تسجيل صرف من تحويلات الماستر — POST /renewals/master-transfer-disbursements */
  async createMasterTransferDisbursement(
    payload: {
      amount: number;
      recipientName: string;
      reason: string;
      disbursementDate: string;
    },
    agentId?: string,
  ): Promise<{
    id: string;
    amount: number;
    recipientName: string;
    reason: string;
    disbursementDate: string;
    createdAt: string;
  }> {
    const response = await this.api.post('/renewals/master-transfer-disbursements', payload, {
      params: agentId ? { agentId } : undefined,
    });
    return response.data;
  }

  /** سجل صرف تحويلات الماستر — GET /renewals/master-transfer-disbursements */
  async getMasterTransferDisbursements(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    fromDate?: string;
    toDate?: string;
    agentId?: string;
  }): Promise<PaginatedResponse<MasterTransferDisbursement> & {
    totalAmount?: number;
    totalMasterTransferAmount?: number;
    grossMasterTransferAmount?: number;
    totalMasterDisbursementAmount?: number;
  }> {
    const response = await this.api.get('/renewals/master-transfer-disbursements', { params });
    return response.data;
  }

  /** رفع وربط صورة ماستر بتفعيل موجود — POST /renewals/{id}/master-invoice */
  async attachMasterInvoiceToRenewal(
    renewalId: string,
    file: File,
    agentId?: string,
  ): Promise<MasterTransferItem> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.api.post<MasterTransferItem>(
      `/renewals/${renewalId}/master-invoice`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        params: agentId ? { agentId } : undefined,
        timeout: 120000,
      },
    );
    return response.data;
  }

  /** رفع وربط صورة ماستر بسجل تسديد دين — POST /renewals/debt-payments/{paymentId}/master-invoice */
  async attachMasterInvoiceToDebtPayment(
    debtPaymentId: string,
    file: File,
    agentId?: string,
  ): Promise<MasterTransferItem> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.api.post<MasterTransferItem>(
      `/renewals/debt-payments/${debtPaymentId}/master-invoice`,
      formData,
      {
        headers: { 'Content-Type': 'multipart/form-data' },
        params: agentId ? { agentId } : undefined,
        timeout: 120000,
      },
    );
    return response.data;
  }

  /** إعادة استخراج حقول التحويل من صورة ماستر موجودة */
  async extractMasterInvoiceOcr(
    renewalId: string,
    agentId?: string,
  ): Promise<MasterTransferItem> {
    const response = await this.api.post<MasterTransferItem>(
      `/renewals/${renewalId}/master-invoice/extract-ocr`,
      null,
      {
        params: agentId ? { agentId } : undefined,
        timeout: 120000,
      },
    );
    return response.data;
  }

  /** إعادة استخراج حقول التحويل من صورة ماستر لتسديد دين */
  async extractDebtPaymentMasterInvoiceOcr(
    debtPaymentId: string,
    agentId?: string,
  ): Promise<MasterTransferItem> {
    const response = await this.api.post<MasterTransferItem>(
      `/renewals/debt-payments/${debtPaymentId}/master-invoice/extract-ocr`,
      null,
      {
        params: agentId ? { agentId } : undefined,
        timeout: 120000,
      },
    );
    return response.data;
  }

  /** أصل استضافة الملفات الثابتة تحت /wakeel (بدون /api). */
  getStaticFilesOrigin(): string {
    const base = (this.api.defaults.baseURL || '').replace(/\/+$/, '');
    return base.replace(/\/api$/i, '');
  }

  /** إحصائيات المشتركين للوحة التحكم + الوارد */
  async getSubscribersDashboard(params?: {
    agentId?: string;
    fromDate?: string;
    toDate?: string;
    resellerId?: string;
    regionId?: string;
  }): Promise<SubscribersDashboardStats> {
    const response: AxiosResponse<SubscribersDashboardStats> = await this.api.get('/subscribers/dashboard', { params });
    return response.data;
  }

  // Dashboard stats (قديم — للتوافق إن استُدعي من مكان آخر)
  async getDashboardStats(): Promise<DashboardStats> {
    try {
      const response: AxiosResponse<DashboardStats> = await this.api.get('/dashboard/stats');
      return response.data;
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      try {
        const subscribersResponse = await this.getSubscribers({ page: 1, pageSize: 1000 });
        const subscribers = subscribersResponse.data;
        const totalSubscribers = subscribers.length;
        const activeSubscribers = subscribers.filter(s =>
          s.isSubscriptionActive === true || (s.isSubscriptionActive == null && (s.status === 1 || s.status === 2))
        ).length;
        const expiringSoonSubscribers = subscribers.filter(s => s.daysUntilExpiry > 0 && s.daysUntilExpiry <= 7).length;
        const expiredSubscribers = subscribers.filter(s => s.status === 3).length;
        return {
          totalSubscribers,
          activeSubscribers,
          expiringSoonSubscribers,
          expiredSubscribers
        };
      } catch (fallbackError) {
        console.error('Error calculating dashboard stats:', fallbackError);
        return {
          totalSubscribers: 0,
          activeSubscribers: 0,
          expiringSoonSubscribers: 0,
          expiredSubscribers: 0
        };
      }
    }
  }

  // Debts stats
  async getDebtsStats(): Promise<{ totalDebtAmount: number; totalDebtors: number }> {
    const subscribersResponse = await this.getSubscribers({ page: 1, pageSize: 1000 });
    const subscribers = subscribersResponse.data;

    const subscribersWithDebts = subscribers.filter((subscriber: Subscriber) =>
      subscriber.paymentStatus === PaymentStatus.Unpaid || subscriber.paymentStatus === PaymentStatus.Pending
    );

    const totalDebtAmount = subscribersWithDebts.reduce((total: number, subscriber: Subscriber) => {
      return total + (subscriber.profilePrice || 0);
    }, 0);

    return {
      totalDebtAmount,
      totalDebtors: subscribersWithDebts.length
    };
  }

  async getSubscriberRenewalHistory(subscriberId: string): Promise<any[]> {
    try {
      const response = await this.api.get(`/subscribers/${subscriberId}/renewal-history`);
      return response.data;
    } catch (error) {
      console.error('Error fetching subscriber renewal history:', error);
      // إرجاع مصفوفة فارغة في حالة عدم توفر البيانات
      return [];
    }
  }

  async updateSubscriberProfile(id: string, profileId: string): Promise<Subscriber> {
    const response = await this.api.put(`/subscribers/profiles/${id}`, { profileId });
    return response.data;
  }

  /** يبني query params لطلبات الديون (GET /api/Debts) — يدعم DebtDescription, paymentCreatedAtFrom/To, DebtStatus */
  private buildDebtsQueryParams(params?: DebtsListParams): Record<string, string | number | boolean | undefined> {
    const queryParams: Record<string, string | number | boolean | undefined> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.search?.trim()) queryParams.searchTerm = params.search.trim();
    if (params?.sortBy) queryParams.sortBy = params.sortBy;
    if (params?.sortDescending !== undefined) queryParams.sortDescending = params.sortDescending;
    if (params?.status !== undefined && params?.status !== null) queryParams.DebtStatus = params.status;
    if (params?.maxDaysUntilExpiry !== undefined && params.maxDaysUntilExpiry >= 0) queryParams.maxDaysUntilExpiry = params.maxDaysUntilExpiry;
    if (params?.fat?.trim()) queryParams.fat = params.fat.trim();
    if (params?.zone?.trim()) queryParams.zone = params.zone.trim();
    if (params?.noteType !== undefined && params.noteType !== null) queryParams.noteType = params.noteType;
    if (params?.paymentCreatedAtFrom?.trim()) queryParams.paymentCreatedAtFrom = params.paymentCreatedAtFrom.trim();
    if (params?.paymentCreatedAtTo?.trim()) queryParams.paymentCreatedAtTo = params.paymentCreatedAtTo.trim();
    if (params?.debtDescription?.trim()) queryParams.DebtDescription = params.debtDescription.trim();
    if (params?.debtDateFrom?.trim()) queryParams.debtDateFrom = params.debtDateFrom.trim();
    if (params?.debtDateTo?.trim()) queryParams.debtDateTo = params.debtDateTo.trim();
    if (params?.resellerId?.trim()) queryParams.resellerId = params.resellerId.trim();
    if (params?.regionId?.trim()) queryParams.regionId = params.regionId.trim();
    return queryParams;
  }

  // Debt Management — يدعم فلترة: searchTerm, sortBy, sortDescending, DebtStatus, DebtDescription, DueDateFrom, DueDateTo, إلخ
  async getAllDebts(params?: DebtsListParams): Promise<DebtsListResponse> {
    const queryParams = this.buildDebtsQueryParams(params);
    const response = await this.api.get('/Debts', { params: queryParams });
    const raw = response.data as DebtsListResponse & { data: any[] };

    const transformedData = (raw.data || []).map((debt: any) => ({
      ...debt,
      isPaid: debt.status === 1,
      agentId: debt.agentId || '',
      agentName: debt.agentCompanyName || 'غير محدد',
      paidDate: undefined,
      status: debt.status ?? 0,
    }));

    return {
      ...raw,
      data: transformedData,
      totalDebtAmount: raw.totalDebtAmount,
      totalDebtPaymentsIncome: raw.totalDebtPaymentsIncome,
    };
  }

  async getOverdueUnpaidDebts(params?: DebtsListParams): Promise<DebtsListResponse> {
    const queryParams = this.buildDebtsQueryParams(params);
    const response = await this.api.get('/Debts/overdue-unpaid', { params: queryParams });
    const raw = response.data as DebtsListResponse & { data: any[] };
    const transformedData = (raw.data || []).map((debt: any) => ({
      ...debt,
      isPaid: debt.status === 1,
      agentId: debt.agentId || '',
      agentName: debt.agentCompanyName || debt.agentName || 'غير محدد',
      paidDate: undefined,
      status: debt.status ?? 0,
    }));
    return { ...raw, data: transformedData, totalDebtAmount: raw.totalDebtAmount, totalDebtPaymentsIncome: raw.totalDebtPaymentsIncome };
  }

  async getSubscriberDebts(subscriberId: string, params?: PaginationParams): Promise<PaginatedResponse<Debt>> {
    const response = await this.api.get(`/Debts/subscriber/${subscriberId}`, { params });
    const transformedData = (response.data?.data || []).map((debt: any) => ({
      ...debt,
      isPaid: debt.status === 1,
      agentId: debt.agentId || '',
      agentName: debt.agentCompanyName || debt.agentName || 'غير محدد',
      status: debt.status || 0,
    }));
    return { ...response.data, data: transformedData };
  }

  async getDebt(id: string): Promise<Debt> {
    const response = await this.api.get(`/Debts/${id}`);
    return {
      ...response.data,
      isPaid: response.data.status === 1, // Paid status
      status: response.data.status || 0 // Default to Unpaid if not provided
    };
  }

  async createDebt(debtData: DebtCreateRequest): Promise<Debt> {
    const response = await this.api.post('/Debts', debtData);
    return {
      ...response.data,
      isPaid: response.data.status === 1, // Paid status
      status: response.data.status || 0 // Default to Unpaid if not provided
    };
  }

  async updateDebt(id: string, debtData: DebtUpdateRequest): Promise<Debt> {
    const response = await this.api.put(`/Debts/${id}`, debtData);
    return {
      ...response.data,
      isPaid: response.data.status === 1, // Paid status
      status: response.data.status || 0 // Default to Unpaid if not provided
    };
  }

  async payDebt(id: string, paymentData: DebtPaymentRequest): Promise<Debt> {
    console.log('API: payDebt called with:', { id, paymentData });
    const response = await this.api.post(`/Debts/${id}/pay`, paymentData);
    console.log('API: payDebt response:', response.data);
    return {
      ...response.data,
      isPaid: response.data.status === 1, // Paid status
      status: response.data.status || 0 // Default to Unpaid if not provided
    };
  }

  async deleteDebt(id: string): Promise<void> {
    await this.api.delete(`/Debts/${id}`);
  }

  async getSubscriberDebtTotal(subscriberId: string): Promise<number> {
    const response = await this.api.get(`/Debts/subscriber/${subscriberId}/total`);
    return Number(response.data ?? 0) || 0;
  }

  /** تحديث حالة إطفاء/تشغيل لجميع ديون المشترك (0 = إطفاء، 1 = تشغيل) */
  async putSubscriberOffOn(subscriberId: string, offOn: 0 | 1): Promise<{ updatedCount: number; offOn: number }> {
    const response = await this.api.put(`/Debts/subscriber/${subscriberId}/offon`, { offOn });
    return response.data;
  }

  // --- مصاريف المكتب (Office Expenses) ---
  private officeExpensesParams(options?: { agentId?: string; fromDate?: string; toDate?: string }): Record<string, string> {
    const params: Record<string, string> = {};
    if (options?.agentId) params.agentId = options.agentId;
    if (options?.fromDate) params.fromDate = options.fromDate.split('T')[0];
    if (options?.toDate) params.toDate = options.toDate.split('T')[0];
    return params;
  }

  async getOfficeExpenses(agentId?: string, fromDate?: string, toDate?: string): Promise<OfficeExpense[]> {
    const params = this.officeExpensesParams({ agentId, fromDate, toDate });
    const response = await this.api.get<any[]>('/OfficeExpenses', { params });
    const raw = Array.isArray(response.data) ? response.data : [];
    return raw.map((e: any) => ({
      ...e,
      id: e.id,
      name: e.name ?? e.Name,
      amount: e.amount ?? e.Amount ?? 0,
      expenseDate: e.expenseDate ?? e.ExpenseDate ?? '',
      isPaid: e.isPaid ?? e.IsPaid ?? false,
      paidAt: e.paidAt ?? e.PaidAt ?? null,
      notes: e.notes ?? e.Notes ?? null,
    }));
  }

  async getOfficeExpense(id: string, agentId?: string): Promise<OfficeExpense> {
    const response = await this.api.get<any>(`/OfficeExpenses/${id}`, { params: this.officeExpensesParams({ agentId }) });
    const e = response.data;
    return {
      ...e,
      id: e.id,
      name: e.name ?? e.Name,
      amount: e.amount ?? e.Amount ?? 0,
      expenseDate: e.expenseDate ?? e.ExpenseDate ?? '',
      isPaid: e.isPaid ?? e.IsPaid ?? false,
      paidAt: e.paidAt ?? e.PaidAt ?? null,
      notes: e.notes ?? e.Notes ?? null,
    };
  }

  async createOfficeExpense(data: OfficeExpenseCreateRequest, agentId?: string): Promise<OfficeExpense> {
    const body = {
      Name: data.name,
      Amount: data.amount,
      ExpenseDate: data.expenseDate,
      Notes: data.notes ?? undefined,
    };
    const response = await this.api.post<any>('/OfficeExpenses', body, { params: this.officeExpensesParams({ agentId }) });
    const e = response.data;
    return {
      ...e,
      isPaid: e?.isPaid ?? e?.IsPaid ?? false,
      paidAt: e?.paidAt ?? e?.PaidAt ?? null,
    };
  }

  async updateOfficeExpense(id: string, data: OfficeExpenseUpdateRequest, agentId?: string): Promise<OfficeExpense> {
    const response = await this.api.put<any>(`/OfficeExpenses/${id}`, data, { params: this.officeExpensesParams({ agentId }) });
    const e = response.data;
    return {
      ...e,
      isPaid: e?.isPaid ?? e?.IsPaid ?? false,
      paidAt: e?.paidAt ?? e?.PaidAt ?? null,
    };
  }

  async deleteOfficeExpense(id: string, agentId?: string): Promise<void> {
    await this.api.delete(`/OfficeExpenses/${id}`, { params: this.officeExpensesParams({ agentId }) });
  }

  async payOfficeExpense(id: string, agentId?: string): Promise<OfficeExpense> {
    const response = await this.api.post<any>(`/OfficeExpenses/${id}/pay`, {}, { params: this.officeExpensesParams({ agentId }) });
    const e = response.data;
    return {
      ...e,
      isPaid: true,
      paidAt: e?.paidAt ?? e?.PaidAt ?? new Date().toISOString(),
    };
  }

  async getExpenseWithdrawalContext(agentId?: string): Promise<ReceiptHandoverContext> {
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    const response: AxiosResponse<ReceiptHandoverContext> = await this.api.get(
      '/OfficeExpenses/withdrawal-context',
      { params }
    );
    return this.normalizeReceiptHandoverContext(response.data);
  }

  async getExpenseProfitSummary(params: {
    regionId: string;
    year: number;
    month: number;
    resellerId?: string;
    agentId?: string;
  }): Promise<ExpenseProfitSummary> {
    const query: Record<string, string | number> = {
      regionId: params.regionId,
      year: params.year,
      month: params.month,
    };
    if (params.resellerId) query.resellerId = params.resellerId;
    if (params.agentId) query.agentId = params.agentId;
    const response: AxiosResponse<ExpenseProfitSummary> = await this.api.get(
      '/OfficeExpenses/profit-summary',
      { params: query }
    );
    const d = response.data as ExpenseProfitSummary & Record<string, unknown>;
    return {
      regionId: String(d.regionId ?? d.RegionId ?? params.regionId),
      agentResellerId: (d.agentResellerId ?? d.AgentResellerId ?? null) as string | null,
      year: Number(d.year ?? d.Year ?? params.year),
      month: Number(d.month ?? d.Month ?? params.month),
      totalProfit: Number(d.totalProfit ?? d.TotalProfit ?? 0),
      cashProfit: Number(d.cashProfit ?? d.CashProfit ?? 0),
      masterProfit: Number(d.masterProfit ?? d.MasterProfit ?? 0),
      remainingAfterExpenses: Number(d.remainingAfterExpenses ?? d.RemainingAfterExpenses ?? 0),
      remainingCashAfterExpenses: Number(
        d.remainingCashAfterExpenses ?? d.RemainingCashAfterExpenses ?? 0
      ),
      remainingMasterAfterExpenses: Number(
        d.remainingMasterAfterExpenses ?? d.RemainingMasterAfterExpenses ?? 0
      ),
    };
  }

  async getExpenseWithdrawalRequests(params?: {
    agentId?: string;
    page?: number;
    pageSize?: number;
    regionId?: string;
    resellerId?: string;
    fromDate?: string;
    toDate?: string;
    year?: number;
    month?: number;
  }): Promise<PaginatedResponse<ExpenseWithdrawalRequest>> {
    const response: AxiosResponse<PaginatedResponse<ExpenseWithdrawalRequest> & {
      totalAmount?: number;
      TotalAmount?: number;
    }> = await this.api.get('/OfficeExpenses/withdrawal-requests', { params });
    const raw = response.data as PaginatedResponse<ExpenseWithdrawalRequest> & {
      totalAmount?: number;
      TotalAmount?: number;
    };
    return {
      ...raw,
      totalAmount: Number(raw.totalAmount ?? raw.TotalAmount ?? 0),
    };
  }

  async createExpenseWithdrawalRequest(
    data: ExpenseWithdrawalCreateRequest,
    agentId?: string
  ): Promise<ExpenseWithdrawalCreateResponse> {
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    const response: AxiosResponse<ExpenseWithdrawalCreateResponse> = await this.api.post(
      '/OfficeExpenses/withdrawal-requests',
      data,
      { params }
    );
    return response.data;
  }

  async decideExpenseWithdrawalRequest(
    id: string,
    approve: boolean,
    agentId?: string
  ): Promise<{ success: boolean; message: string; alreadyDecided?: boolean }> {
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    const response = await this.api.post<{
      success?: boolean;
      Success?: boolean;
      message?: string;
      Message?: string;
      alreadyDecided?: boolean;
      AlreadyDecided?: boolean;
    }>(`/OfficeExpenses/withdrawal-requests/${id}/decide`, { approve }, { params });
    const d = response.data;
    return {
      success: d.success ?? d.Success ?? true,
      message: d.message ?? d.Message ?? '',
      alreadyDecided: d.alreadyDecided ?? d.AlreadyDecided ?? false,
    };
  }

  async deleteExpenseWithdrawalRequest(
    id: string,
    reason: string,
    agentId?: string
  ): Promise<{ success: boolean; message: string }> {
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    const response = await this.api.post<{
      success?: boolean;
      Success?: boolean;
      message?: string;
      Message?: string;
    }>(`/OfficeExpenses/withdrawal-requests/${id}/delete`, { reason }, { params });
    const d = response.data;
    return {
      success: d.success ?? d.Success ?? true,
      message: d.message ?? d.Message ?? '',
    };
  }

  // --- كشف الرواتب (Salary Sheet) ---
  private salarySheetParams(options?: { agentId?: string; fromDate?: string; toDate?: string }): Record<string, string> {
    const params: Record<string, string> = {};
    if (options?.agentId) params.agentId = options.agentId;
    if (options?.fromDate) params.fromDate = options.fromDate.split('T')[0];
    if (options?.toDate) params.toDate = options.toDate.split('T')[0];
    return params;
  }

  async getSalarySheet(agentId?: string, fromDate?: string, toDate?: string): Promise<SalarySheetListResponse> {
    const params = this.salarySheetParams({ agentId, fromDate, toDate });
    const response = await this.api.get<any>('/SalarySheet', { params });
    const raw = response.data;
    const data = Array.isArray(raw?.data) ? raw.data : (Array.isArray(raw) ? raw : []);
    const totalDeductions = Number(raw?.totalDeductions ?? raw?.TotalDeductions ?? 0) || 0;
    const totalAdvances = Number(raw?.totalAdvances ?? raw?.TotalAdvances ?? 0) || 0;
    return {
      data: data.map((e: any) => this.normalizeSalarySheetEntry(e)),
      totalDeductions,
      totalAdvances,
    };
  }

  private normalizeSalarySheetEntry(e: any): SalarySheetEntry {
    return {
      ...e,
      id: e.id,
      employeeName: e.employeeName ?? e.EmployeeName ?? '',
      workType: e.workType ?? e.WorkType ?? '',
      salaryAmount: e.salaryAmount ?? e.SalaryAmount ?? 0,
      paymentDate: e.paymentDate ?? e.PaymentDate ?? '',
      notes: e.notes ?? e.Notes ?? null,
      totalDeductions: e.totalDeductions ?? e.TotalDeductions ?? 0,
      totalAdvances: e.totalAdvances ?? e.TotalAdvances ?? 0,
      netSalary: e.netSalary ?? e.NetSalary ?? 0,
      deductions: (e.deductions ?? e.Deductions ?? []).map((d: any) => ({
        id: d.id,
        salarySheetEntryId: d.salarySheetEntryId ?? d.SalarySheetEntryId,
        amount: d.amount ?? d.Amount ?? 0,
        reason: d.reason ?? d.Reason ?? '',
        deductionDate: d.deductionDate ?? d.DeductionDate ?? '',
        createdAt: d.createdAt ?? d.CreatedAt,
      })),
      advances: (e.advances ?? e.Advances ?? []).map((a: any) => ({
        id: a.id,
        salarySheetEntryId: a.salarySheetEntryId ?? a.SalarySheetEntryId,
        amount: a.amount ?? a.Amount ?? 0,
        reason: a.reason ?? a.Reason ?? '',
        withdrawalDate: a.withdrawalDate ?? a.WithdrawalDate ?? '',
        createdAt: a.createdAt ?? a.CreatedAt,
      })),
    };
  }

  async getSalarySheetEntry(id: string, agentId?: string): Promise<SalarySheetEntry> {
    const response = await this.api.get<any>(`/SalarySheet/${id}`, { params: this.salarySheetParams({ agentId }) });
    return this.normalizeSalarySheetEntry(response.data);
  }

  async createSalarySheetEntry(data: SalarySheetEntryCreateRequest, agentId?: string): Promise<SalarySheetEntry> {
    const body = {
      EmployeeName: data.employeeName,
      WorkType: data.workType,
      SalaryAmount: data.salaryAmount,
      PaymentDate: data.paymentDate,
      Notes: data.notes ?? undefined,
    };
    const response = await this.api.post<any>('/SalarySheet', body, { params: this.salarySheetParams({ agentId }) });
    return this.normalizeSalarySheetEntry(response.data);
  }

  async updateSalarySheetEntry(id: string, data: SalarySheetEntryUpdateRequest, agentId?: string): Promise<SalarySheetEntry> {
    const body: Record<string, unknown> = {};
    if (data.employeeName !== undefined) body.EmployeeName = data.employeeName;
    if (data.workType !== undefined) body.WorkType = data.workType;
    if (data.salaryAmount !== undefined) body.SalaryAmount = data.salaryAmount;
    if (data.paymentDate !== undefined) body.PaymentDate = data.paymentDate;
    if (data.notes !== undefined) body.Notes = data.notes;
    const response = await this.api.put<any>(`/SalarySheet/${id}`, body, { params: this.salarySheetParams({ agentId }) });
    return this.normalizeSalarySheetEntry(response.data);
  }

  async deleteSalarySheetEntry(id: string, agentId?: string): Promise<void> {
    await this.api.delete(`/SalarySheet/${id}`, { params: this.salarySheetParams({ agentId }) });
  }

  async addSalaryDeduction(data: SalaryDeductionCreateRequest, agentId?: string): Promise<SalarySheetEntry> {
    const body = {
      SalarySheetEntryId: data.salarySheetEntryId,
      Amount: data.amount,
      Reason: data.reason,
      DeductionDate: data.deductionDate,
    };
    const response = await this.api.post<any>('/SalarySheet/deductions', body, { params: this.salarySheetParams({ agentId }) });
    return this.normalizeSalarySheetEntry(response.data);
  }

  async addSalaryAdvance(data: SalaryAdvanceCreateRequest, agentId?: string): Promise<SalarySheetEntry> {
    const body = {
      SalarySheetEntryId: data.salarySheetEntryId,
      Amount: data.amount,
      Reason: data.reason,
      WithdrawalDate: data.withdrawalDate,
    };
    const response = await this.api.post<any>('/SalarySheet/advances', body, { params: this.salarySheetParams({ agentId }) });
    return this.normalizeSalarySheetEntry(response.data);
  }

  async updateSalaryDeduction(id: string, data: SalaryDeductionUpdateRequest, agentId?: string): Promise<void> {
    const body = {
      Amount: data.amount,
      Reason: data.reason,
      DeductionDate: data.deductionDate,
    };
    await this.api.put(`/SalarySheet/deductions/${id}`, body, { params: this.salarySheetParams({ agentId }) });
  }

  async updateSalaryAdvance(id: string, data: SalaryAdvanceUpdateRequest, agentId?: string): Promise<void> {
    const body = {
      Amount: data.amount,
      Reason: data.reason,
      WithdrawalDate: data.withdrawalDate,
    };
    await this.api.put(`/SalarySheet/advances/${id}`, body, { params: this.salarySheetParams({ agentId }) });
  }

  // --- Offline Sync (الباكند: POST /sync/upload) ---
  async syncUpload(request: SyncUploadRequestDto): Promise<SyncUploadResponseDto> {
    const response = await this.api.post<SyncUploadResponseDto>('/sync/upload', request);
    return response.data;
  }

  /** سياق المزامنة دون اتصال — GET /Sync/context */
  async getSyncContext(agentId?: string): Promise<SyncContextResponseDto> {
    const response = await this.api.get<SyncContextResponseDto>('/Sync/context', {
      params: agentId ? { agentId } : undefined,
    });
    const data = response.data ?? {};
    return {
      ...data,
      serviceFees: this.normalizeServiceFeesList(data.serviceFees ?? (data as any).ServiceFees),
    };
  }

  // Utility method to get base URL
  getBaseURL(): string {
    return this.api.defaults.baseURL || '';
  }

  // دالة مساعدة لعرض رسائل الخطأ المترجمة
  static showError(error: any): string {
    // إذا كان الخطأ يحتوي على رسالة مترجمة، استخدمها
    if (error.message && typeof error.message === 'string') {
      return error.message;
    }
    
    // إذا كان الخطأ يحتوي على رسالة أصلية، ترجمها
    if (error.originalError) {
      const apiService = new ApiService();
      return apiService.translateError(error.originalError);
    }
    
    // رسالة افتراضية
    return 'حدث خطأ غير متوقع. يرجى المحاولة مرة أخرى.';
  }

  // Export receipts to Excel (xlsx) - client-side with custom columns
  async exportReceiptsToExcel(fromDate?: string, toDate?: string, resellerId?: string, regionId?: string): Promise<Blob> {
    const { createXlsxBlob } = await import('../utils/excelExport');
    const { receipts } = await this.getRenewalReceipts(1, 10000, fromDate, toDate, resellerId, regionId);
    // Fallback for missing receipt username: resolve from subscribers list.
    let subscribersById = new Map<string, string>();
    try {
      const subscribersRes = await this.getSubscribers({ page: 1, pageSize: 10000 });
      subscribersById = new Map(
        (subscribersRes.data ?? [])
          .filter((s) => Boolean(s?.id && s?.username))
          .map((s) => [String(s.id), String(s.username)])
      );
    } catch {
      // Keep export resilient even if subscribers lookup fails.
    }
    const headers = [
      'المشترك',
      'اسم المستخدم',
      'رقم الهاتف',
      'الباقة',
      'تاريخ التفعيل',
      'تاريخ الانتهاء',
      'السعر',
      'المبلغ المدفوع',
      'المبلغ المتبقي',
      'الخصم',
      'اسم الشركة',
    ];
    const rows = (receipts || []).map((r) => [
      r.subscriberName ?? '',
      r.subscriberUsername ?? subscribersById.get(String(r.subscriberId ?? '')) ?? '',
      r.subscriberPhone ?? '',
      r.newProfileName ?? r.profileName ?? '',
      r.renewalDate ? new Date(r.renewalDate).toLocaleDateString(getNumberLocale()) : '',
      r.newExpirationDate ? new Date(r.newExpirationDate).toLocaleDateString(getNumberLocale()) : '',
      r.newProfileSalePrice ?? r.finalPrice ?? 0,
      r.amountPaid ?? 0,
      r.remainingAmount ?? 0,
      r.discountAmount ?? 0,
      r.agentCompanyName ?? '',
    ]);
    return createXlsxBlob([headers, ...rows], 'التفعيلات', {
      alignCenter: true,
      colWidths: [22, 18, 16, 20, 16, 16, 14, 16, 16, 12, 20],
    });
  }

  // Renewal Receipts endpoints
  async getRenewalReceipts(
    page: number = 1,
    size: number = 10,
    fromDate?: string,
    toDate?: string,
    resellerId?: string,
    regionId?: string,
    searchTerm?: string
  ): Promise<{ receipts: RenewalReceipt[], pagination: any }> {
    try {
      const token = localStorage.getItem('token');
      console.log('Current token:', token ? 'Token exists' : 'No token found');
      const params = new URLSearchParams();
      params.set('page', String(page));
      params.set('pageSize', String(size));
      if (fromDate) params.set('FromDate', fromDate);
      if (toDate) params.set('ToDate', toDate);
      if (resellerId?.trim()) params.set('resellerId', resellerId.trim());
      if (regionId?.trim()) params.set('regionId', regionId.trim());
      if (searchTerm?.trim()) params.set('SearchTerm', searchTerm.trim());

      const response: AxiosResponse<PaginatedResponse<RenewalReceipt>> = await this.api.get(`/Renewals?${params.toString()}`);
      console.log('API Response from backend:', response.data);
      console.log('Response status:', response.status);
      
      // استخراج البيانات من الاستجابة
      let receipts: RenewalReceipt[] = [];
      let pagination: any = {};
      
      if (response.data && typeof response.data === 'object') {
        // إذا كانت البيانات في حقل 'data' (PaginatedResponse)
        if (response.data.data && Array.isArray(response.data.data)) {
          receipts = response.data.data.map(normalizeRenewalReceiptFromApi);
          pagination = {
            currentPage: response.data.currentPage,
            pageSize: response.data.pageSize,
            totalItems: response.data.totalItems,
            totalPages: response.data.totalPages,
            hasNextPage: response.data.hasNextPage,
            hasPreviousPage: response.data.hasPreviousPage
          };
          console.log('Found receipts in paginated response:', receipts.length);
          console.log('Pagination info:', pagination);
        }
        // إذا كانت البيانات مباشرة كمصفوفة
        else if (Array.isArray(response.data)) {
          receipts = response.data.map(normalizeRenewalReceiptFromApi);
          pagination = {
            currentPage: 1,
            pageSize: receipts.length,
            totalItems: receipts.length,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false
          };
          console.log('Found receipts directly:', receipts.length);
        }
        // إذا كانت البيانات في حقل آخر
        else {
          console.warn('Unexpected data structure:', response.data);
          return { receipts: [], pagination: {} };
        }
      }
      
      console.log('Number of receipts:', receipts.length);
      return { receipts, pagination };
    } catch (error) {
      console.error('Error fetching renewal receipts:', error);
      
      // إذا كان الخطأ 401، فهذا يعني مشكلة في المصادقة
      if (error && typeof error === 'object' && 'response' in error) {
        const axiosError = error as any;
        if (axiosError.response?.status === 401) {
          console.error('Authentication failed - user needs to login');
        }
      }
      
      throw error;
    }
  }

  // Renewal History endpoints - GET /Renewals?subscriberId=... returns paginated { data, ... }
  async getRenewalsBySubscriber(
    subscriberId: string,
    page: number = 1,
    pageSize: number = 10
  ): Promise<PaginatedResponse<RenewalHistory>> {
    const response = await this.api.get<PaginatedResponse<RenewalHistory>>('/Renewals', {
      params: { subscriberId, page, pageSize },
    });
    const body = response.data;
    const raw = body?.data ?? [];
    const data = Array.isArray(raw)
      ? raw.map((item) => normalizeRenewalReceiptFromApi(item as unknown) as RenewalHistory)
      : [];
    return {
      ...body,
      data,
    };
  }

  async getRenewalHistory(subscriberId: string): Promise<RenewalHistory[]> {
    const res = await this.getRenewalsBySubscriber(subscriberId, 1, 10000);
    return res.data ?? [];
  }

  // Profit endpoints
  async getProfitStats(): Promise<ProfitStats> {
    const response: AxiosResponse<ProfitStats> = await this.api.get('/Renewals/profit');
    return response.data;
  }

  async getProfitStatsByDateRange(dateRange: DateRangeRequest): Promise<ProfitStats> {
    const response: AxiosResponse<ProfitStats> = await this.api.get('/Renewals/profit/date-range', {
      params: dateRange
    });
    return response.data;
  }

  // Accounts — GET /Accounts (مجاميع + سجل موحّد)
  private buildAccountsQueryParams(
    params?: AccountsListParams | AccountsExportParams,
    options?: { includePagination?: boolean; includeSubscriberName?: boolean }
  ): Record<string, string | number> {
    const queryParams: Record<string, string | number> = {};
    if (params?.agentId) queryParams.agentId = params.agentId;
    if (params?.fromDate?.trim()) queryParams.fromDate = params.fromDate.trim();
    if (params?.toDate?.trim()) queryParams.toDate = params.toDate.trim();
    if (params?.regionId?.trim()) queryParams.regionId = params.regionId.trim();
    if (params?.resellerId?.trim()) queryParams.resellerId = params.resellerId.trim();
    if (params?.executedByUserId?.trim()) queryParams.executedByUserId = params.executedByUserId.trim();
    if (options?.includeSubscriberName !== false && params && 'subscriberName' in params && params.subscriberName?.trim()) {
      queryParams.subscriberName = params.subscriberName.trim();
    }
    if (params?.packageType !== undefined && params.packageType !== null) {
      queryParams.packageType = Number(params.packageType);
    }
    if (params && 'ledgerKind' in params && params.ledgerKind) {
      queryParams.ledgerKind = String(params.ledgerKind);
    }
    if (params && 'activationPaymentMethod' in params && params.activationPaymentMethod != null) {
      queryParams.activationPaymentMethod = Number(params.activationPaymentMethod);
    }
    if (options?.includePagination !== false) {
      const listParams = params as AccountsListParams | undefined;
      if (listParams?.page !== undefined) queryParams.page = listParams.page;
      if (listParams?.pageSize !== undefined) queryParams.pageSize = listParams.pageSize;
    }
    return queryParams;
  }

  async getAccounts(params?: AccountsListParams): Promise<AccountsResponse> {
    const response: AxiosResponse<AccountsResponse> = await this.api.get('/Accounts', {
      params: this.buildAccountsQueryParams(params),
    });
    return response.data;
  }

  async getMonthlyReport(params?: MonthlyReportListParams): Promise<MonthlyReportResponse> {
    const queryParams: Record<string, string | number> = {};
    if (params?.fromDate) queryParams.fromDate = params.fromDate;
    if (params?.toDate) queryParams.toDate = params.toDate;
    if (params?.regionId) queryParams.regionId = params.regionId;
    if (params?.resellerId) queryParams.resellerId = params.resellerId;
    if (params?.subscriberName?.trim()) queryParams.subscriberName = params.subscriberName.trim();
    if (params?.invoiceType) queryParams.invoiceType = String(params.invoiceType);
    if (params?.paymentMethod != null) queryParams.paymentMethod = Number(params.paymentMethod);
    if (params?.page !== undefined) queryParams.page = params.page;
    if (params?.pageSize !== undefined) queryParams.pageSize = params.pageSize;
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response: AxiosResponse<MonthlyReportResponse> = await this.api.get('/MonthlyReport', {
      params: queryParams,
    });
    return response.data;
  }

  async getIsolatedMonthlyAccounts(
    params?: IsolatedMonthlyAccountsListParams
  ): Promise<IsolatedMonthlyAccountsResponse> {
    const queryParams: Record<string, string | number> = {};
    if (params?.year != null) queryParams.year = params.year;
    if (params?.month != null) queryParams.month = params.month;
    if (params?.regionId) queryParams.regionId = params.regionId;
    if (params?.resellerId) queryParams.resellerId = params.resellerId;
    if (params?.subscriberName?.trim()) queryParams.subscriberName = params.subscriberName.trim();
    if (params?.page !== undefined) queryParams.page = params.page;
    if (params?.pageSize !== undefined) queryParams.pageSize = params.pageSize;
    if (params?.freePage !== undefined) queryParams.freePage = params.freePage;
    if (params?.freePageSize !== undefined) queryParams.freePageSize = params.freePageSize;
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response: AxiosResponse<IsolatedMonthlyAccountsResponse> = await this.api.get(
      '/IsolatedMonthlyAccounts',
      { params: queryParams }
    );
    return response.data;
  }

  async exportIsolatedMonthlyAccountsToExcel(
    params?: IsolatedMonthlyAccountsListParams
  ): Promise<Blob> {
    const queryParams: Record<string, string | number> = {};
    if (params?.year != null) queryParams.year = params.year;
    if (params?.month != null) queryParams.month = params.month;
    if (params?.regionId) queryParams.regionId = params.regionId;
    if (params?.resellerId) queryParams.resellerId = params.resellerId;
    if (params?.subscriberName?.trim()) queryParams.subscriberName = params.subscriberName.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response: AxiosResponse<Blob> = await this.api.get(
      '/IsolatedMonthlyAccounts/export/excel',
      { params: queryParams, responseType: 'blob' }
    );
    return response.data;
  }

  async getAccountingReconciliation(
    params?: AccountingReconciliationParams
  ): Promise<AccountingReconciliationResponse> {
    const queryParams: Record<string, string | number> = {};
    if (params?.fromDate) queryParams.fromDate = params.fromDate;
    if (params?.toDate) queryParams.toDate = params.toDate;
    if (params?.regionId) queryParams.regionId = params.regionId;
    if (params?.resellerId) queryParams.resellerId = params.resellerId;
    if (params?.paymentMethod != null) queryParams.paymentMethod = params.paymentMethod;
    if (params?.groupBy) queryParams.groupBy = params.groupBy;
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response: AxiosResponse<AccountingReconciliationResponse> = await this.api.get(
      '/AccountingReconciliation',
      { params: queryParams }
    );
    return response.data;
  }

  async exportAccountingReconciliationToExcel(
    params?: AccountingReconciliationParams
  ): Promise<Blob> {
    const queryParams: Record<string, string | number> = {};
    if (params?.fromDate) queryParams.fromDate = params.fromDate;
    if (params?.toDate) queryParams.toDate = params.toDate;
    if (params?.regionId) queryParams.regionId = params.regionId;
    if (params?.resellerId) queryParams.resellerId = params.resellerId;
    if (params?.paymentMethod != null) queryParams.paymentMethod = params.paymentMethod;
    if (params?.groupBy) queryParams.groupBy = params.groupBy;
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();
    const response: AxiosResponse<Blob> = await this.api.get(
      '/AccountingReconciliation/export/excel',
      { params: queryParams, responseType: 'blob' }
    );
    return response.data;
  }

  async exportAccountsToExcel(params?: AccountsExportParams): Promise<Blob> {
    const response = await this.api.get('/Accounts/export/excel', {
      params: this.buildAccountsQueryParams(params, { includePagination: false }),
      responseType: 'blob',
    });
    return response.data;
  }

  async deleteAccountsLedgerEntry(
    id: string,
    kind: AccountsLedgerKind,
    agentId?: string
  ): Promise<{ message?: string }> {
    const params: Record<string, string> = { kind };
    if (agentId?.trim()) params.agentId = agentId.trim();
    const response = await this.api.delete(`/Accounts/ledger/${encodeURIComponent(id)}`, { params });
    return response.data;
  }

  async getDailyHandoverRecipients(agentId?: string): Promise<DailyHandoverRecipient[]> {
    const params: any = {};
    if (agentId) params.agentId = agentId;
    const response: AxiosResponse<DailyHandoverRecipient[]> = await this.api.get('/Renewals/daily-handover/recipients', { params });
    return response.data;
  }

  async postDailyHandover(body: DailyHandoverCreateRequest): Promise<DailyAccountResponse> {
    const payload: any = { ...body };
    if (payload.handoverDate === '' || payload.handoverDate == null) delete payload.handoverDate;
    if (payload.notes === '' || payload.notes == null) delete payload.notes;
    if (payload.receivedByUserId === '' || payload.receivedByUserId == null) delete payload.receivedByUserId;
    if (payload.receivedByAgentId === '' || payload.receivedByAgentId == null) delete payload.receivedByAgentId;
    const response: AxiosResponse<DailyAccountResponse> = await this.api.post('/Renewals/daily-handover', payload);
    return response.data;
  }

  /** PUT /Renewals/daily-handover/{id} — تعديل سجل تسليم؛ الاستجابة نفس ملخص الحساب اليومي */
  async putDailyHandover(id: string, body: DailyHandoverUpdateRequest): Promise<DailyAccountResponse> {
    const payload: any = { ...body };
    if (payload.handoverDate === '' || payload.handoverDate == null) delete payload.handoverDate;
    if (payload.notes === '' || payload.notes == null) delete payload.notes;
    if (payload.receivedByUserId === '' || payload.receivedByUserId == null) delete payload.receivedByUserId;
    if (payload.receivedByAgentId === '' || payload.receivedByAgentId == null) delete payload.receivedByAgentId;
    const response: AxiosResponse<DailyAccountResponse> = await this.api.put(
      `/Renewals/daily-handover/${encodeURIComponent(id)}`,
      payload
    );
    return response.data;
  }

  // Balance top-up (رصيد الوكيل)
  async getBalance(): Promise<AgentBalanceDetail> {
    const response: AxiosResponse<AgentBalanceDetail> = await this.api.get('/Renewals/balance');
    return response.data;
  }

  /** تعديل رصيد الوكيل مباشرة (الرصيد العام فقط — لا يغيّر أرصدة المناطق) */
  async putBalance(balanceIqd: number): Promise<AgentBalanceDetail> {
    await this.api.put('/Renewals/balance', { balanceIqd });
    return await this.getBalance();
  }

  /** تعديل رصيد رسيلر/منطقة مباشرة */
  async putResellerBalance(agentResellerId: string, balanceIqd: number): Promise<AgentBalanceDetail> {
    await this.api.put(`/Renewals/balance/reseller/${encodeURIComponent(agentResellerId)}`, { balanceIqd });
    return await this.getBalance();
  }

  async deleteRenewal(id: string): Promise<void> {
    await this.api.delete(`/Renewals/${encodeURIComponent(id)}`);
  }

  async postBalanceTopUp(body: BalanceTopUpRequest): Promise<BalanceTopUpResponse> {
    const payload: Record<string, unknown> = { ...body };
    if (payload.topUpDate === '' || payload.topUpDate == null) delete payload.topUpDate;
    if (!payload.agentResellerId) delete payload.agentResellerId;
    const response: AxiosResponse<BalanceTopUpResponse> = await this.api.post('/Renewals/balance/topup', payload);
    return response.data;
  }

  async putBalanceTopUp(id: string, body: BalanceTopUpUpdateRequest): Promise<AgentBalanceTopUp> {
    const payload: Record<string, unknown> = { ...body };
    if (payload.topUpDate === '' || payload.topUpDate == null) delete payload.topUpDate;
    const response = await this.api.put<AgentBalanceTopUp>(
      `/Renewals/balance/topups/${encodeURIComponent(id)}`,
      payload
    );
    return response.data;
  }

  async deleteBalanceTopUp(id: string): Promise<AgentBalanceTopUp> {
    const response = await this.api.delete<AgentBalanceTopUp>(
      `/Renewals/balance/topups/${encodeURIComponent(id)}`
    );
    return response.data;
  }

  async getBalanceTopUps(
    page: number = 1,
    pageSize: number = 20,
    fromDate?: string,
    toDate?: string
  ): Promise<BalanceTopUpsPageResponse> {
    const params: Record<string, string | number> = { page, pageSize };
    if (fromDate?.trim()) params.fromDate = fromDate.trim();
    if (toDate?.trim()) params.toDate = toDate.trim();
    const response = await this.api.get('/Renewals/balance/topups', { params });
    const raw = response.data as BalanceTopUpsPageResponse & {
      Data?: AgentBalanceTopUp[];
    };
    if (Array.isArray(raw)) {
      return {
        data: raw,
        currentPage: page,
        pageSize,
        totalItems: raw.length,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      };
    }
    const data = raw.data ?? raw.Data ?? [];
    return {
      data,
      currentPage: raw.currentPage ?? page,
      pageSize: raw.pageSize ?? pageSize,
      totalItems: raw.totalItems ?? data.length,
      totalPages: raw.totalPages ?? 1,
      hasNextPage: raw.hasNextPage ?? false,
      hasPreviousPage: raw.hasPreviousPage ?? false,
    };
  }

  // Agent Basic Update endpoint (only basic info, no subscription data)
  async updateAgentBasicInfo(agentId: string, data: {
    fullName: string;
    phone: string;
    companyName: string;
    address: string;
    governorate: string;
    isActive: boolean;
  }): Promise<void> {
    const response: AxiosResponse<void> = await this.api.put(`/Agents/${agentId}/basic-info`, data);
    return response.data;
  }

  // Agent Password Change endpoint
  async changeAgentPassword(agentId: string, passwordData: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<void> {
    const response: AxiosResponse<void> = await this.api.put(`/Agents/${agentId}/change-password`, passwordData);
    return response.data;
  }

  // Excel Import endpoints
  async getExcelImportAgents(): Promise<ExcelImportAgent[]> {
    const response: AxiosResponse<ExcelImportAgent[]> = await this.api.get('/ExcelImport/agents');
    return response.data;
  }

  async importSubscribersFromExcel(
    file: File,
    options?: { agentId?: string; resellerId?: string },
  ): Promise<ExcelImportResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const params = new URLSearchParams();
    if (options?.agentId) params.set('agentId', options.agentId);
    if (options?.resellerId) params.set('resellerId', options.resellerId);
    const query = params.toString();
    const url = `/ExcelImport/subscribers${query ? `?${query}` : ''}`;

    const response: AxiosResponse<ExcelImportResponse> = await this.api.post(url, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 600000,
    });
    return response.data;
  }

  async getPinCardPricing(agentId?: string): Promise<PinCardPricing | null> {
    try {
      const response = await this.api.get<PinCardPricing>('/PinCards/pricing', {
        params: agentId ? { agentId } : undefined,
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async savePinCardPricing(data: PinCardPricingUpdateRequest, agentId?: string): Promise<PinCardPricing> {
    const response = await this.api.put<PinCardPricing>('/PinCards/pricing', data, {
      params: agentId ? { agentId } : undefined,
    });
    return response.data;
  }

  async importPinCardsFromExcel(file: File, agentId?: string): Promise<PinCardImportResult> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await this.api.post<PinCardImportResult>('/PinCards/import', formData, {
      params: agentId ? { agentId } : undefined,
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 600000,
    });
    return response.data;
  }

  async getUnusedPinCards(take = 4, agentId?: string): Promise<PinCardUnused[]> {
    const response = await this.api.get<PinCardUnused[]>('/PinCards/unused', {
      params: { take, ...(agentId ? { agentId } : {}) },
    });
    return Array.isArray(response.data) ? response.data : [];
  }

  async getPinCardActivations(params?: {
    agentId?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResponse<PinCardActivation>> {
    const response = await this.api.get<PaginatedResponse<PinCardActivation>>('/PinCards/activations', {
      params,
    });
    return response.data;
  }

  async importActivationsFromExcel(
    file: File,
    options?: { agentId?: string; resellerId?: string },
  ): Promise<ExcelImportResponse> {
    const formData = new FormData();
    formData.append('file', file);

    const params = new URLSearchParams();
    if (options?.agentId) params.set('agentId', options.agentId);
    if (options?.resellerId) params.set('resellerId', options.resellerId);
    const query = params.toString();
    const url = `/ExcelImport/activations${query ? `?${query}` : ''}`;

    const response: AxiosResponse<ExcelImportResponse> = await this.api.post(url, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 600000,
    });
    return response.data;
  }

  async downloadSubscriberExcelTemplate(agentId?: string): Promise<Blob> {
    const response = await this.api.get('/ExcelImport/template', {
      params: agentId ? { agentId } : undefined,
      responseType: 'blob',
    });
    return response.data;
  }

  /** تحديث أرقام هواتف المشتركين فقط من Excel (updatePhonesOnly=true) */
  async importSubscribersPhonesFromExcel(file: File, agentId?: string): Promise<ExcelImportResponse> {
    const formData = new FormData();
    formData.append('file', file);

    let url = '/ExcelImport/subscribers?updatePhonesOnly=true';
    if (agentId) url += `&agentId=${encodeURIComponent(agentId)}`;

    const response: AxiosResponse<ExcelImportResponse> = await this.api.post(url, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 600000,
    });

    const data = response.data;
    const successCount = data.successCount ?? 0;
    const errorCount = data.errorCount ?? 0;
    const totalRecords = data.totalRecords ?? successCount + errorCount;

    return {
      ...data,
      success: errorCount === 0 && successCount > 0,
      message:
        errorCount === 0
          ? `تم تحديث ${successCount} رقم هاتف بنجاح`
          : `تم تحديث ${successCount} من ${totalRecords} — فشل ${errorCount}`,
      importedCount: successCount,
      failedCount: errorCount,
      errors: data.errorDetails
        ? data.errorDetails.split(';').map((e) => e.trim()).filter(Boolean)
        : undefined,
    };
  }

  /** تحميل قالب Excel لتحديث أرقام الهواتف من الباكند */
  async downloadSubscriberPhonesExcelTemplate(): Promise<Blob> {
    const response = await this.api.get('/ExcelImport/template/phones', {
      responseType: 'blob',
    });
    return response.data;
  }

  /** تصدير مشتركي النظام إلى Excel حسب المنطقة والرسيلر */
  async exportSubscribersToExcel(
    regionId: string,
    resellerId: string,
    agentId?: string
  ): Promise<{ blob: Blob; fileName: string }> {
    let url = `/Subscribers/export/excel?regionId=${encodeURIComponent(regionId)}&resellerId=${encodeURIComponent(resellerId)}`;
    if (agentId) url += `&agentId=${encodeURIComponent(agentId)}`;

    const response = await this.api.get(url, {
      responseType: 'blob',
      timeout: 600000,
    });

    const disposition = response.headers['content-disposition'] as string | undefined;
    let fileName = 'subscribers-export.xlsx';
    if (disposition) {
      const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(disposition);
      if (match?.[1]) fileName = decodeURIComponent(match[1].replace(/"/g, ''));
    }

    return { blob: response.data as Blob, fileName };
  }

  // System Message - GET (called when opening login page; no auth required for active message)
  async getSystemMessage(): Promise<SystemMessageResponse | null> {
    try {
      const response: AxiosResponse<SystemMessageResponse> = await this.api.get('/SystemMessage', {
        skipAuthRedirect: true,
      });
      if (response.data?.message && response.data?.expiresAt) {
        const expiresAt = new Date(response.data.expiresAt).getTime();
        if (expiresAt > Date.now()) return response.data;
      }
      return null;
    } catch {
      return null;
    }
  }

  // System Message - POST (Admin only)
  async createSystemMessage(data: SystemMessageCreateRequest): Promise<SystemMessageResponse> {
    const response: AxiosResponse<SystemMessageResponse> = await this.api.post('/SystemMessage', data);
    return response.data;
  }

  // رسالة التفعيل (Activation Message) - للوكيل الحالي
  async getActivationMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    try {
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.get('/ActivationMessage', {
        params: { regionId },
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async setActivationMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    try {
      await this.getActivationMessage(regionId);
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.put(
        '/ActivationMessage',
        { template },
        { params: { regionId } }
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response: AxiosResponse<MessageTemplateResponse> = await this.api.post(
          '/ActivationMessage',
          { template },
          { params: { regionId } }
        );
        return response.data;
      }
      throw err;
    }
  }

  // رسالة التنبيه (Alert Message) - حسب المنطقة
  async getAlertMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    try {
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.get('/AlertMessage', {
        params: { regionId },
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async setAlertMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    try {
      await this.getAlertMessage(regionId);
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.put(
        '/AlertMessage',
        { template },
        { params: { regionId } }
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response: AxiosResponse<MessageTemplateResponse> = await this.api.post(
          '/AlertMessage',
          { template },
          { params: { regionId } }
        );
        return response.data;
      }
      throw err;
    }
  }

  // alias (older frontend code): keep names but use correct backend endpoint
  async getDetailsMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    return await this.getSubscriberDetailsMessage(regionId);
  }

  async setDetailsMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    return await this.setSubscriberDetailsMessage(template, regionId);
  }

  // رسالة تفاصيل المشترك (Subscriber Details Message) - حسب المنطقة
  async getSubscriberDetailsMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    try {
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.get('/SubscriberDetailsMessage', {
        params: { regionId },
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async setSubscriberDetailsMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    try {
      await this.getSubscriberDetailsMessage(regionId);
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.put(
        '/SubscriberDetailsMessage',
        { template },
        { params: { regionId } }
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response: AxiosResponse<MessageTemplateResponse> = await this.api.post(
          '/SubscriberDetailsMessage',
          { template },
          { params: { regionId } }
        );
        return response.data;
      }
      throw err;
    }
  }

  /** رسالة تنبيه تسديد الدين — حسب المنطقة */
  async getDebtAlertMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    try {
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.get('/DebtAlertMessage', {
        params: { regionId },
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async setDebtAlertMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    try {
      await this.getDebtAlertMessage(regionId);
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.put(
        '/DebtAlertMessage',
        { template },
        { params: { regionId } }
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response: AxiosResponse<MessageTemplateResponse> = await this.api.post(
          '/DebtAlertMessage',
          { template },
          { params: { regionId } }
        );
        return response.data;
      }
      throw err;
    }
  }

  /** قالب رسالة خاصة — حسب المنطقة (حتى 2000 حرف)، يُرسل كما هو بدون مكانات */
  async getCustomMessage(regionId: string): Promise<MessageTemplateResponse | null> {
    try {
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.get('/CustomMessage', {
        params: { regionId },
      });
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) return null;
      throw err;
    }
  }

  async setCustomMessage(template: string, regionId: string): Promise<MessageTemplateResponse> {
    try {
      await this.getCustomMessage(regionId);
      const response: AxiosResponse<MessageTemplateResponse> = await this.api.put(
        '/CustomMessage',
        { template },
        { params: { regionId } }
      );
      return response.data;
    } catch (err: any) {
      if (err?.response?.status === 404) {
        const response: AxiosResponse<MessageTemplateResponse> = await this.api.post(
          '/CustomMessage',
          { template },
          { params: { regionId } }
        );
        return response.data;
      }
      throw err;
    }
  }

  /** إرسال قالب رسالة خاصة لمشترك عبر واتساب (بدون body) */
  async sendWhatsAppCustomMessage(subscriberId: string): Promise<void> {
    await this.api.post(`/subscribers/${subscriberId}/send-whatsapp-custom`, undefined, {
      timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
    });
  }

  async previewWhatsAppBroadcast(regionId: string): Promise<WhatsAppBroadcastPreview> {
    const response = await this.api.get<WhatsAppBroadcastPreview>('/subscribers/whatsapp-broadcast/preview', {
      params: { regionId },
    });
    return response.data;
  }

  async startWhatsAppBroadcast(regionId: string, message: string): Promise<WhatsAppBroadcastJob> {
    const response = await this.api.post<WhatsAppBroadcastJob>('/subscribers/whatsapp-broadcast', {
      regionId,
      message,
    });
    return response.data;
  }

  async getWhatsAppBroadcastJob(jobId: string): Promise<WhatsAppBroadcastJob> {
    const response = await this.api.get<WhatsAppBroadcastJob>(`/subscribers/whatsapp-broadcast/${jobId}`);
    return response.data;
  }

  async getCurrentWhatsAppBroadcast(): Promise<WhatsAppBroadcastJob | null> {
    const response = await this.api.get<WhatsAppBroadcastJob>('/subscribers/whatsapp-broadcast/current', {
      validateStatus: (status) => status === 200 || status === 204,
    });
    if (response.status === 204 || !response.data || typeof response.data !== 'object') return null;
    return response.data;
  }

  /** اعتماد SAS للوكلاء (أدمن فقط) مع ترقيم وبحث وفرز */
  async getSasCredentials(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    sortBy?: string;
  }): Promise<PaginatedResponse<SasCredentialsItem>> {
    const queryParams: Record<string, number | string | undefined> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.sortBy?.trim()) queryParams.sortBy = params.sortBy.trim();

    const response: AxiosResponse<PaginatedResponse<SasCredentialsItem>> = await this.api.get(
      '/providers/sas/credentials',
      { params: queryParams }
    );
    return response.data;
  }

  /** اعتماديات رسيلرز الوكلاء مع كلمة السر (أدمن فقط) — GET /providers/sas/resellers-credentials. الترتيب من الأحدث أولاً. */
  async getResellersCredentials(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    /** نص يُبحث عنه داخل اسم الشركة للوكيل (CompanyName). إن حُذف أو فُرغ: لا فلترة على الوكيل. */
    agentName?: string;
  }): Promise<PaginatedResponse<AgentResellerCredentialsDto> & { hasNextPage?: boolean; hasPreviousPage?: boolean; currentPage?: number; totalItems?: number }> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 20,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.agentName?.trim()) queryParams.agentName = params.agentName.trim();
    const response = await this.api.get('/providers/sas/resellers-credentials', { params: queryParams });
    const raw = response.data as PaginatedResponse<AgentResellerCredentialsDto> & {
      pageNumber?: number;
      hasNextPage?: boolean;
      hasPreviousPage?: boolean;
      totalItems?: number;
    };
    return {
      ...raw,
      currentPage: raw.currentPage ?? raw.pageNumber ?? 1,
      totalItems: raw.totalItems ?? raw.totalCount ?? 0,
      hasNextPage: raw.hasNextPage ?? (raw.currentPage ?? raw.pageNumber ?? 1) < (raw.totalPages ?? 1),
      hasPreviousPage: raw.hasPreviousPage ?? (raw.currentPage ?? raw.pageNumber ?? 1) > 1,
    };
  }

  /** مزامنة من الاعتماديات المحفوظة فقط — POST /providers/sas/sync-using-saved-credentials (بدون إرسال رابط/اسم مستخدم/كلمة مرور). agentId اختياري للأدمن. */
  async syncUsingSavedSasCredentials(agentId?: string): Promise<SasSyncUsingSavedCredentialsResponse> {
    const params = agentId ? { agentId } : undefined;
    const response = await this.api.post<SasSyncUsingSavedCredentialsResponse>(
      '/providers/sas/sync-using-saved-credentials',
      undefined,
      { params, timeout: ApiService.SAS_SYNC_TIMEOUT_MS }
    );
    return response.data;
  }

  /** جلب قائمة المزامنة — POST /providers/sas/sync-subscribers. الاستعلام: agentId (اختياري للوكيل، مطلوب للأدمن)، resellerId (اختياري). الجسم اختياري عند استخدام رسيلر محفوظ. */
  async syncSubscribers(request: SyncSubscribersRequest): Promise<SyncSubscribersResponse> {
    const { agentId, resellerId, baseUrl, username, password } = request;
    const params: Record<string, string> = {};
    if (agentId) params.agentId = agentId;
    if (resellerId) params.resellerId = resellerId;
    const body =
      baseUrl != null || username != null || password != null
        ? { baseUrl: baseUrl ?? '', username: username ?? '', password: password ?? '' }
        : {};
    const response = await this.api.post<SyncSubscribersResponse>('/providers/sas/sync-subscribers', body, {
      params: Object.keys(params).length ? params : undefined,
      timeout: ApiService.SAS_SYNC_TIMEOUT_MS,
    });
    const data = response.data;
    return {
      ...data,
      data: Array.isArray(data?.data) ? data.data : [],
      serviceFees: this.normalizeServiceFeesList(data?.serviceFees ?? (data as any)?.ServiceFees),
    };
  }

  /** POST /providers/sas/synchronizationFTTH — مزامنة FTTH لآخر أسبوع (شامل اليوم) */
  async synchronizationFTTH(params?: {
    resellerId?: string;
    agentId?: string;
    onlyDiff?: boolean;
  }): Promise<CashbackSynchronizationFtthResponse> {
    const query: Record<string, string> = {};
    if (params?.resellerId) query.resellerId = params.resellerId;
    if (params?.agentId) query.agentId = params.agentId;
    if (params?.onlyDiff) query.onlyDiff = 'true';
    const response = await this.api.post<CashbackSynchronizationFtthResponse>(
      '/providers/sas/synchronizationFTTH',
      {},
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    return this.normalizeSynchronizationDiffResponse(response.data);
  }

  /** POST /providers/sas/ftth-subscriptions/compare — مقارنة اشتراكات FTTH عبر سكربت Python */
  async compareFtthSubscriptions(params: {
    resellerId: string;
    regionId?: string;
    days?: number;
    agentId?: string;
    partnerId?: string;
  }): Promise<import('../types').FtthSubscriptionsCompareResponse> {
    const query: Record<string, string> = {};
    if (params.agentId) query.agentId = params.agentId;
    const response = await this.api.post<import('../types').FtthSubscriptionsCompareResponse>(
      '/providers/sas/ftth-subscriptions/compare',
      {
        resellerId: params.resellerId,
        regionId: params.regionId || undefined,
        days: params.days ?? 7,
        partnerId: params.partnerId?.trim() || undefined,
      },
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    const data = response.data;
    return {
      ...data,
      items: Array.isArray(data?.items) ? data.items : [],
      count: data?.count ?? (Array.isArray(data?.items) ? data.items.length : 0),
    };
  }

  /** POST /providers/sas/ftth-transactions/app — تفعيلات محفظة الزبون/التطبيق من سكربت FTTH */
  async fetchFtthAppTransactions(params: {
    resellerId: string;
    regionId?: string;
    days?: number;
    pageSize?: number;
    fetchAllPages?: boolean;
    agentId?: string;
  }): Promise<import('../types').FtthAppTransactionsResponse> {
    const query: Record<string, string> = {};
    if (params.agentId) query.agentId = params.agentId;
    const response = await this.api.post<import('../types').FtthAppTransactionsResponse>(
      '/providers/sas/ftth-transactions/app',
      {
        resellerId: params.resellerId,
        regionId: params.regionId || undefined,
        days: params.days ?? 7,
        pageSize: params.pageSize ?? 100,
        fetchAllPages: params.fetchAllPages !== false,
      },
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    const data = response.data;
    return {
      ...data,
      items: Array.isArray(data?.items) ? data.items : [],
      count: data?.count ?? data?.totalCount ?? (Array.isArray(data?.items) ? data.items.length : 0),
      totalCount: data?.totalCount ?? data?.count ?? (Array.isArray(data?.items) ? data.items.length : 0),
    };
  }

  /** GET /providers/sas/synchronizationFTTH/diff — مقارنة تاريخ انتهاء FTTH مع النظام */
  async synchronizationFTTHDiff(params?: {
    resellerId?: string;
    agentId?: string;
  }): Promise<CashbackSynchronizationFtthResponse> {
    const query: Record<string, string> = {};
    if (params?.resellerId) query.resellerId = params.resellerId;
    if (params?.agentId) query.agentId = params.agentId;
    const response = await this.api.get<CashbackSynchronizationFtthResponse>(
      '/providers/sas/synchronizationFTTH/diff',
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    return this.normalizeSynchronizationDiffResponse(response.data);
  }

  /** GET /providers/sas/synchronizationSAS/diff — مقارنة تاريخ انتهاء SAS مع النظام */
  async synchronizationSASDiff(params?: {
    resellerId?: string;
    agentId?: string;
  }): Promise<CashbackSynchronizationFtthResponse> {
    const query: Record<string, string> = {};
    if (params?.resellerId) query.resellerId = params.resellerId;
    if (params?.agentId) query.agentId = params.agentId;
    const response = await this.api.get<CashbackSynchronizationFtthResponse>(
      '/providers/sas/synchronizationSAS/diff',
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    return this.normalizeSynchronizationDiffResponse(response.data);
  }

  /** POST /providers/sas/synchronizationSAS/save — حفظ صف SAS diff بدون خصم/فاتورة */
  async synchronizationSASDiffSave(
    row: import('../types').CashbackSynchronizationFtthRow,
    params?: {
      resellerId?: string;
      agentId?: string;
      serviceFeesId?: string;
      serviceFeesAmountPaid?: number;
    }
  ): Promise<{ message?: string; subscriberId?: string }> {
    const query: Record<string, string> = {};
    if (params?.resellerId) query.resellerId = params.resellerId;
    if (params?.agentId) query.agentId = params.agentId;
    const body = this.buildSynchronizationDiffSaveBody(row, {
      serviceFeesId: params?.serviceFeesId,
      serviceFeesAmountPaid: params?.serviceFeesAmountPaid,
    });
    const response = await this.api.post<{ message?: string; subscriberId?: string }>(
      '/providers/sas/synchronizationSAS/save',
      body,
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    return response.data ?? {};
  }

  /** POST /providers/sas/synchronizationFTTH/save — حفظ صف FTTH diff بدون خصم/فاتورة */
  async synchronizationFTTHSave(
    row: import('../types').CashbackSynchronizationFtthRow,
    params?: {
      resellerId?: string;
      agentId?: string;
      serviceFeesId?: string;
      serviceFeesAmountPaid?: number;
    }
  ): Promise<{ message?: string; subscriberId?: string }> {
    const query: Record<string, string> = {};
    if (params?.resellerId) query.resellerId = params.resellerId;
    if (params?.agentId) query.agentId = params.agentId;
    const body = this.buildSynchronizationDiffSaveBody(row, {
      serviceFeesId: params?.serviceFeesId,
      serviceFeesAmountPaid: params?.serviceFeesAmountPaid,
    });
    const response = await this.api.post<{ message?: string; subscriberId?: string }>(
      '/providers/sas/synchronizationFTTH/save',
      body,
      { params: Object.keys(query).length ? query : undefined, timeout: 600_000 }
    );
    return response.data ?? {};
  }

  /** GET /Renewals/profiles — الباقات المستخدمة في مودال التفعيل/التجديد */
  async getRenewalProfiles(resellerId?: string): Promise<Profile[]> {
    const response = await this.api.get<PaginatedResponse<Profile> | Profile[]>('/Renewals/profiles', {
      params: {
        page: 1,
        pageSize: 500,
        ...(resellerId ? { resellerId } : {}),
      },
    });
    if (Array.isArray(response.data)) return response.data;
    return response.data?.data ?? [];
  }

  /** حساب الراجع وتجهيز صفوف التصدير — POST /providers/sas/cashback-transactions */
  async getCashbackTransactions(request: CashbackTransactionsRequest): Promise<CashbackTransactionsResponse> {
    const response = await this.api.post<CashbackTransactionsResponse>(
      '/providers/sas/cashback-transactions',
      request,
      {
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data ?? { rows: [] };
  }

  /** مناطق مشتركي الوكيل (Subscriber.Zone) — GET /providers/sas/cashback-transactions/zones. للأدمن: params.agentId إلزامي. */
  async getCashbackSubscriberZones(agentId?: string): Promise<CashbackSubscriberZonesResponse> {
    const params = agentId ? { agentId } : undefined;
    const response = await this.api.get<CashbackSubscriberZonesResponse>('/providers/sas/cashback-transactions/zones', {
      params,
    });
    return response.data ?? { zones: [] };
  }

  /** باقات الوكيل لحساب الكاش باك — GET /providers/sas/cashback-transactions/packages. للأدمن: params.agentId إلزامي. */
  async getCashbackPackages(agentId?: string): Promise<CashbackPackageDto[]> {
    const params = agentId ? { agentId } : undefined;
    const response = await this.api.get<CashbackPackageDto[] | { data?: CashbackPackageDto[] }>(
      '/providers/sas/cashback-transactions/packages',
      { params }
    );
    const d = response.data;
    if (Array.isArray(d)) return d;
    if (d && typeof d === 'object' && Array.isArray((d as { data?: CashbackPackageDto[] }).data)) {
      return (d as { data: CashbackPackageDto[] }).data;
    }
    return [];
  }

  /**
   * سجلات الكاش باك المحفوظة — GET /providers/sas/cashback-transactions/records
   * Query: agentId (اختياري للأدمن)، year، month، take (افتراضي 100، حد أقصى 500).
   */
  async getCashbackTransactionRecords(query?: {
    agentId?: string;
    year?: number;
    month?: number;
    take?: number;
  }): Promise<CashbackTransactionRecordDto[]> {
    const params: Record<string, string | number> = {};
    if (query?.agentId) params.agentId = query.agentId;
    if (query?.year != null && !Number.isNaN(query.year)) params.year = query.year;
    if (query?.month != null && !Number.isNaN(query.month)) params.month = query.month;
    const take = query?.take != null ? Math.min(500, Math.max(1, Math.floor(query.take))) : undefined;
    if (take != null) params.take = take;
    const response = await this.api.get<CashbackTransactionRecordDto[] | { data?: CashbackTransactionRecordDto[] }>(
      '/providers/sas/cashback-transactions/records',
      { params }
    );
    const d = response.data;
    if (Array.isArray(d)) return d;
    if (d && typeof d === 'object' && Array.isArray((d as { data?: CashbackTransactionRecordDto[] }).data)) {
      return (d as { data: CashbackTransactionRecordDto[] }).data;
    }
    return [];
  }

  /**
   * تحديث المبلغ الحقيقي للكاش باك لسجل محفوظ — PUT /providers/sas/cashback-transactions/records/{id}/real-total
   */
  async updateCashbackRecordRealTotal(
    recordId: string,
    body: CashbackRecordRealTotalUpdateRequest
  ): Promise<void> {
    await this.api.put(
      `/providers/sas/cashback-transactions/records/${encodeURIComponent(recordId)}/real-total`,
      body,
      { headers: { 'Content-Type': 'application/json' } }
    );
  }

  /**
   * تحديث المبلغ المتوقع المحفوظ في السجل — PUT /providers/sas/cashback-transactions/records/{id}/total (المبلغ يجب أن يكون > 0)
   */
  async updateCashbackRecordExpectedTotal(
    recordId: string,
    body: CashbackExpectedTotalUpdateRequest
  ): Promise<CashbackExpectedTotalUpdateResponse> {
    const response = await this.api.put<CashbackExpectedTotalUpdateResponse>(
      `/providers/sas/cashback-transactions/records/${encodeURIComponent(recordId)}/total`,
      body,
      { headers: { 'Content-Type': 'application/json' } }
    );
    return response.data ?? { id: recordId, totalCashbackAmount: body.totalCashbackAmount };
  }

  /** يُمرَّر مع cashback-transactions/fetch مع الجسم — احتياط عند دمج الباكند للمفاتيح من الاستعلام */
  private static appendCashbackFetchDateKeysToQuery(
    params: Record<string, string>,
    body: Pick<CashbackFetchBody, 'fromDateKey' | 'toDateKey'>
  ): void {
    const f = body.fromDateKey?.trim();
    const t = body.toDateKey?.trim();
    if (f) params.fromDateKey = f;
    if (t) params.toDateKey = t;
  }

  /**
   * تقرير الكاش باك عبر السيرفر (FTTH من قاعدة البيانات) — POST /providers/sas/cashback-transactions/fetch
   * Query: resellerId، agentId، format (json افتراضياً)، واختيارياً fromDateKey/toDateKey (نفس yyyy-MM-dd في الجسم للاتساق).
   */
  async fetchCashbackTransactionsJson(
    body: CashbackFetchBody,
    query: { resellerId?: string; agentId?: string }
  ): Promise<CashbackTransactionsResponse> {
    const params: Record<string, string> = {};
    if (query.resellerId) params.resellerId = query.resellerId;
    if (query.agentId) params.agentId = query.agentId;
    ApiService.appendCashbackFetchDateKeysToQuery(params, body);
    const response = await this.api.post<CashbackTransactionsResponse>(
      '/providers/sas/cashback-transactions/fetch',
      body,
      {
        params,
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data ?? { rows: [] };
  }

  /**
   * نفس fetch مع format=excel|xlsx — استجابة ملف Excel (أعمدة عربية + ملخص).
   * تُمرَّر fromDateKey/toDateKey في الاستعلام أيضاً إن وُجدتا في الجسم (احتياط إن أُزيلت من JSON بعد التنظيف).
   */
  async fetchCashbackTransactionsExcel(
    body: CashbackFetchBody,
    query: { resellerId?: string; agentId?: string; format?: 'excel' | 'xlsx' }
  ): Promise<{ blob: Blob; filename: string }> {
    const params: Record<string, string> = {};
    if (query.resellerId) params.resellerId = query.resellerId;
    if (query.agentId) params.agentId = query.agentId;
    params.format = query.format === 'excel' ? 'excel' : 'xlsx';
    ApiService.appendCashbackFetchDateKeysToQuery(params, body);
    try {
      const response = await this.api.post<Blob>('/providers/sas/cashback-transactions/fetch', body, {
        params,
        responseType: 'blob',
        timeout: 600_000,
        headers: { 'Content-Type': 'application/json' },
      });
      const ct = (response.headers['content-type'] || '').toLowerCase();
      if (ct.includes('application/json') && response.data) {
        const text = await new Response(response.data).text();
        let parsed: unknown;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new Error(text.trim().slice(0, 500) || 'فشل تصدير Excel');
        }
        const j = parsed as CashbackTransactionsResponse & {
          detail?: string;
          message?: string;
          title?: string;
        };
        /** السيرفر أحياناً يعيد نفس JSON الـ fetch بدل ملف xlsx — نُنشئ الملف من الصفوف محلياً. */
        if (Array.isArray(j.rows)) {
          const blob = buildCashbackXlsxBlobFromJson(j);
          const rawName = this.filenameFromContentDisposition(response.headers['content-disposition']);
          const filename =
            rawName && /\.(xlsx|xls)$/i.test(rawName) ? rawName : `cashback-${Date.now()}.xlsx`;
          return { blob, filename };
        }
        throw new Error(j.detail || j.message || j.title || 'فشل تصدير Excel');
      }
      const rawName = this.filenameFromContentDisposition(response.headers['content-disposition']);
      const filename = rawName && /\.(xlsx|xls)$/i.test(rawName) ? rawName : `cashback-${Date.now()}.xlsx`;
      return { blob: response.data, filename };
    } catch (e: unknown) {
      if (axios.isAxiosError(e) && e.response?.data instanceof Blob) {
        const text = await new Response(e.response.data as Blob).text();
        let msg = 'فشل تصدير Excel';
        try {
          const j = JSON.parse(text) as { detail?: string; message?: string; title?: string; errors?: Record<string, string[]> };
          msg = j.detail || j.message || j.title || msg;
          if (j.errors && typeof j.errors === 'object') {
            const parts = Object.values(j.errors).flat();
            if (parts.length) msg = parts.join('\n');
          }
        } catch {
          if (text.trim()) msg = text.trim().slice(0, 500);
        }
        throw new Error(msg);
      }
      throw e;
    }
  }

  /** Query اختياري للأدمن فقط — إلزامي لجميع طلبات CustomerInvoices */
  private static customerInvoicesAgentParams(agentId?: string): { agentId: string } | undefined {
    return agentId ? { agentId } : undefined;
  }

  private static defaultCustomerInvoiceStatistics(): CustomerInvoiceStatisticsDto {
    return {
      totalDebtAmount: 0,
      totalDebtPaid: 0,
      totalDebtRemaining: 0,
      totalBalanceAmount: 0,
      totalTransferAmount: 0,
      customerCount: 0,
    };
  }

  private static parseCustomerInvoicesListResponse(payload: unknown): CustomerInvoicesListResponse {
    if (payload && typeof payload === 'object' && Array.isArray((payload as { items?: unknown }).items)) {
      const o = payload as {
        items: CustomerInvoiceCustomerDto[];
        statistics?: CustomerInvoiceStatisticsDto;
      };
      return {
        items: o.items ?? [],
        statistics: o.statistics ?? ApiService.defaultCustomerInvoiceStatistics(),
      };
    }
    if (payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)) {
      const o = payload as { data: CustomerInvoiceCustomerDto[]; statistics?: CustomerInvoiceStatisticsDto };
      return {
        items: o.data ?? [],
        statistics: o.statistics ?? ApiService.defaultCustomerInvoiceStatistics(),
      };
    }
    if (Array.isArray(payload)) {
      return {
        items: payload as CustomerInvoiceCustomerDto[],
        statistics: ApiService.defaultCustomerInvoiceStatistics(),
      };
    }
    return { items: [], statistics: ApiService.defaultCustomerInvoiceStatistics() };
  }

  /** GET /CustomerInvoices — للأدمن: agentId إلزامي؛ فلترة اختيارية على النتائج */
  async getCustomerInvoices(query?: {
    agentId?: string;
    customerName?: string;
    customerUsername?: string;
    phoneNumber?: string;
    customerType?: number;
  }): Promise<CustomerInvoicesListResponse> {
    const params: Record<string, string | number> = {};
    if (query?.agentId) params.agentId = query.agentId;
    if (query?.customerName?.trim()) params.customerName = query.customerName.trim();
    if (query?.customerUsername?.trim()) params.customerUsername = query.customerUsername.trim();
    if (query?.phoneNumber?.trim()) params.phoneNumber = query.phoneNumber.trim();
    if (query?.customerType !== undefined && query?.customerType !== null) {
      params.customerType = query.customerType;
    }
    const response = await this.api.get<unknown>('/CustomerInvoices', {
      params: Object.keys(params).length ? params : undefined,
    });
    return ApiService.parseCustomerInvoicesListResponse(response.data);
  }

  private static normalizeCustomerInvoiceDetail(raw: unknown): CustomerInvoiceDetailDto {
    if (raw == null || typeof raw !== 'object') {
      return { id: '', agentId: '', customerName: '', customerType: 0, invoices: [] } as CustomerInvoiceDetailDto;
    }
    const r = raw as Record<string, unknown>;
    const invRaw = r.invoices ?? r.Invoices;
    const invoices = Array.isArray(invRaw) ? (invRaw as CustomerInvoiceRecordDto[]) : [];
    return { ...r, invoices } as CustomerInvoiceDetailDto;
  }

  /** GET /CustomerInvoices/{customerId} — العميل + كل فواتيره */
  async getCustomerInvoiceById(id: string, agentId?: string): Promise<CustomerInvoiceDetailDto> {
    const response = await this.api.get<unknown>(
      `/CustomerInvoices/${encodeURIComponent(id)}`,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
    return ApiService.normalizeCustomerInvoiceDetail(response.data);
  }

  /** POST /CustomerInvoices — إنشاء عميل فقط */
  async createCustomerInvoiceCustomer(
    body: CustomerInvoiceCustomerCreateDto,
    agentId?: string
  ): Promise<CustomerInvoiceCustomerDto> {
    const response = await this.api.post<CustomerInvoiceCustomerDto>('/CustomerInvoices', body, {
      params: ApiService.customerInvoicesAgentParams(agentId),
    });
    return response.data;
  }

  /** PUT /CustomerInvoices/{customerId} — تعديل بيانات العميل */
  async updateCustomerInvoiceCustomer(
    customerId: string,
    body: CustomerInvoiceCustomerUpdateDto,
    agentId?: string
  ): Promise<CustomerInvoiceCustomerDto> {
    const response = await this.api.put<CustomerInvoiceCustomerDto>(
      `/CustomerInvoices/${encodeURIComponent(customerId)}`,
      body,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
    return response.data;
  }

  /** DELETE /CustomerInvoices/{customerId} — 204 */
  async deleteCustomerInvoiceCustomer(customerId: string, agentId?: string): Promise<void> {
    await this.api.delete(`/CustomerInvoices/${encodeURIComponent(customerId)}`, {
      params: ApiService.customerInvoicesAgentParams(agentId),
    });
  }

  /** POST /CustomerInvoices/{customerId}/invoices — إضافة فاتورة (debtAmount = balance − transfer) */
  async createCustomerInvoiceRecord(
    customerId: string,
    body: CustomerInvoiceRecordCreateDto,
    agentId?: string
  ): Promise<CustomerInvoiceRecordDto> {
    const response = await this.api.post<CustomerInvoiceRecordDto>(
      `/CustomerInvoices/${encodeURIComponent(customerId)}/invoices`,
      body,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
    return response.data;
  }

  /** PUT /CustomerInvoices/{customerId}/invoices/{invoiceId} */
  async updateCustomerInvoiceRecord(
    customerId: string,
    invoiceId: string,
    body: CustomerInvoiceRecordCreateDto,
    agentId?: string
  ): Promise<CustomerInvoiceRecordDto> {
    const response = await this.api.put<CustomerInvoiceRecordDto>(
      `/CustomerInvoices/${encodeURIComponent(customerId)}/invoices/${encodeURIComponent(invoiceId)}`,
      body,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
    return response.data;
  }

  /** DELETE /CustomerInvoices/{customerId}/invoices/{invoiceId} — 204 */
  async deleteCustomerInvoiceRecord(customerId: string, invoiceId: string, agentId?: string): Promise<void> {
    await this.api.delete(
      `/CustomerInvoices/${encodeURIComponent(customerId)}/invoices/${encodeURIComponent(invoiceId)}`,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
  }

  /** POST /CustomerInvoices/{invoiceId}/send-whatsapp — إرسال نص الفاتورة (معرّف الفاتورة) */
  async sendCustomerInvoiceWhatsApp(
    invoiceId: string,
    agentId?: string
  ): Promise<CustomerInvoiceSendWhatsAppResponse> {
    const response = await this.api.post<CustomerInvoiceSendWhatsAppResponse>(
      `/CustomerInvoices/${encodeURIComponent(invoiceId)}/send-whatsapp`,
      undefined,
      {
        params: ApiService.customerInvoicesAgentParams(agentId),
        timeout: ApiService.WHATSAPP_SEND_TIMEOUT_MS,
      }
    );
    return response.data ?? {};
  }

  /** POST /CustomerInvoices/{invoiceId}/pay-debt — تسديد جزء من الدين */
  async payCustomerInvoiceDebt(
    invoiceId: string,
    body: CustomerInvoicePayDebtRequest,
    agentId?: string
  ): Promise<CustomerInvoiceRecordDto> {
    const response = await this.api.post<CustomerInvoiceRecordDto>(
      `/CustomerInvoices/${encodeURIComponent(invoiceId)}/pay-debt`,
      body,
      { params: ApiService.customerInvoicesAgentParams(agentId) }
    );
    return response.data;
  }

  private filenameFromContentDisposition(header?: string): string | undefined {
    if (!header) return undefined;
    const star = /filename\*=(?:UTF-8''|utf-8'')([^;\s]+)/i.exec(header);
    if (star?.[1]) {
      try {
        return decodeURIComponent(star[1].replace(/["']/g, '').trim());
      } catch {
        return star[1];
      }
    }
    const plain = /filename="([^"]+)"/i.exec(header) || /filename=([^;\s]+)/i.exec(header);
    return plain?.[1]?.replace(/["']/g, '')?.trim();
  }

  /** جلب المعاملات من FTTH (transactions) — POST /providers/sas/sync-transactions. نفس آلية sync-subscribers (agentId, resellerId + اعتماديات اختيارية). */
  // ملاحظة: واجهة sync-transactions (المعاملات) تُستخدم حالياً مباشرة من الباكند ولا تحتاج استدعاء منفصل من الفرونت.

  /**
   * تفعيل مشترك واحد من قائمة المزامنة — POST /providers/sas/update-subscription.
   * السلوك: خصم من رصيد الوكيل، إنشاء فاتورة/إيصال، ومعاملات التفعيل الكاملة (منطق منفصل عن save-subscriber).
   */
  async updateSubscription(request: UpdateSubscriptionRequest): Promise<UpdateSubscriptionResponse> {
    const response = await this.api.post<UpdateSubscriptionResponse>('/providers/sas/update-subscription', request, {
      timeout: 60000,
    });
    return response.data;
  }

  /**
   * حفظ مشترك من قائمة المزامنة — POST /providers/sas/save-subscriber.
   * السلوك: يحدّث التاريخ فقط (تاريخ الانتهاء + تاريخ الاشتراك). لا إنشاء فاتورة ولا إيصال ولا خصم رصيد.
   * (التفعيل الكامل عبر update-subscription منفصل: خصم رصيد، فاتورة، ومعاملات التفعيل.)
   */
  async saveSubscriberFromSync(
    request: SaveSubscriberFromSyncRequest,
    options?: { agentId?: string; isFtth?: boolean }
  ): Promise<{ message?: string }> {
    const params: Record<string, string> = {};
    if (options?.agentId) params.agentId = options.agentId;
    if (options?.isFtth) params.isFtth = 'true';
    const response = await this.api.post<{ message?: string }>('/providers/sas/save-subscriber', request, {
      params: Object.keys(params).length ? params : undefined,
      timeout: 30000,
    });
    return response.data ?? {};
  }

  // SAS provider sync (Admin or Agent). agentId required for Admin.
  async syncFromSas(request: SasSyncRequest, agentId?: string): Promise<SasSyncResponse> {
    const params = agentId ? { agentId } : undefined;
    const response: AxiosResponse<SasSyncResponse> = await this.api.post('/providers/sas/sync', request, {
      params,
      timeout: ApiService.SAS_SYNC_TIMEOUT_MS,
    });
    return response.data;
  }

  /** مزامنة من مصفوفة مستخدمين جاهزة (مثلاً بعد لصق JSON من لوحة SAS أو postMessage) */
  async syncFromSasData(request: SasSyncFromDataRequest, agentId?: string): Promise<SasSyncResponse> {
    const params = agentId ? { agentId } : undefined;
    const response: AxiosResponse<SasSyncResponse> = await this.api.post(
      '/providers/sas/sync-from-data',
      request,
      { params, timeout: ApiService.SAS_SYNC_TIMEOUT_MS }
    );
    return response.data;
  }

  /**
   * مزامنة من JSON خام (كما هو من SAS) — للأدمن عادة.
   * يرسل النص الخام دون تعديل (حتى لا نغيّر شكل الـ JSON).
   */
  async syncFromSasJsonRaw(rawJson: string, resetOnline: boolean = true): Promise<SasSyncResponse> {
    const response: AxiosResponse<SasSyncResponse> = await this.api.post(
      '/providers/sas/sync-from-json',
      rawJson,
      {
        params: { resetOnline },
        timeout: ApiService.SAS_SYNC_TIMEOUT_MS,
        headers: { 'Content-Type': 'application/json' },
      }
    );
    return response.data;
  }

  /**
   * سحب المشتركين من رسيلر SAS وحفظهم في قاعدة البيانات — POST /providers/sas/sync-subscribers-sas?resellerId=...
   * متاح للوكيل عندما يكون نوع الخدمة SAS. يعيد عدد المشتركين الذين تمت مزامنتهم فعلياً (synced)
   * والعدد الكلي الذي رجع من لوحة SAS (total).
   */
  async syncSubscribersFromSasReseller(resellerId: string): Promise<SasSyncResponse & { total?: number }> {
    const response: AxiosResponse<SasSyncResponse & { total?: number }> = await this.api.post(
      '/providers/sas/sync-subscribers-sas',
      {},
      { params: { resellerId }, timeout: ApiService.SAS_SYNC_TIMEOUT_MS }
    );
    return response.data;
  }

  /**
   * سحب كل مشتركي FTTH من رسيلر وحفظهم في قاعدة بيانات الوكيل مع فلتر التكرار (الاسم الكامل + username) — POST /providers/sas/sync-subscribers-save?resellerId=...
   * يرجع synced (المحفوظ فعلياً)، total (قبل الفلترة)، skippedByNameUsername (التي تم تجاهلها بسبب التكرار).
   */
  async syncSubscribersSaveFromFtthReseller(resellerId: string): Promise<SasSyncResponse & { total?: number; skippedByNameUsername?: number }> {
    const response: AxiosResponse<SasSyncResponse & { total?: number; skippedByNameUsername?: number }> = await this.api.post(
      '/providers/sas/sync-subscribers-save',
      {},
      { params: { resellerId }, timeout: ApiService.SAS_SYNC_TIMEOUT_MS }
    );
    return response.data;
  }

  /** رصيد SAS الحي — GET /sas/live-balance. الوكيل من JWT، ونوع الخدمة يجب أن يكون SAS. */
  async getSasLiveBalance(): Promise<{ status: string; balance?: string | null }> {
    const response = await this.api.get<{ status: string; balance?: string | null }>('/sas/live-balance', {
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      params: { _t: Date.now() },
    });
    return response.data;
  }

  async getCallCenterTickets(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    callType?: CallContactType;
    fromDate?: string;
    toDate?: string;
    subscriberId?: string;
    agentId?: string;
  }): Promise<CallCenterPageResponse> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.callType != null) queryParams.callType = params.callType;
    if (params?.fromDate?.trim()) queryParams.fromDate = params.fromDate.trim();
    if (params?.toDate?.trim()) queryParams.toDate = params.toDate.trim();
    if (params?.subscriberId?.trim()) queryParams.subscriberId = params.subscriberId.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();

    const response = await this.api.get<CallCenterPageResponse>('/CallCenter', { params: queryParams });
    return response.data;
  }

  async getCallCenterSubscriberStats(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    agentId?: string;
  }): Promise<PaginatedResponse<CallCenterSubscriberStat>> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();

    const response = await this.api.get<PaginatedResponse<CallCenterSubscriberStat>>(
      '/CallCenter/subscriber-stats',
      { params: queryParams }
    );
    return response.data;
  }

  async searchCallCenterSubscribers(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    agentId?: string;
  }): Promise<PaginatedResponse<CallCenterSubscriberOption>> {
    const queryParams: Record<string, string | number> = {
      page: params?.page ?? 1,
      pageSize: params?.pageSize ?? 10,
    };
    if (params?.searchTerm?.trim()) queryParams.searchTerm = params.searchTerm.trim();
    if (params?.agentId?.trim()) queryParams.agentId = params.agentId.trim();

    const response = await this.api.get<PaginatedResponse<CallCenterSubscriberOption>>(
      '/CallCenter/subscribers',
      { params: queryParams }
    );
    return response.data;
  }

  async createCallTicket(
    data: CallTicketCreateRequest,
    agentId?: string
  ): Promise<CallTicket> {
    const response = await this.api.post<CallTicket>('/CallCenter', data, {
      params: agentId?.trim() ? { agentId: agentId.trim() } : undefined,
    });
    return response.data;
  }

  async getAppChatConversations(params?: {
    page?: number;
    pageSize?: number;
    searchTerm?: string;
    agentId?: string;
    unreadOnly?: boolean;
    needsHumanOnly?: boolean;
    status?: number;
  }): Promise<PaginatedResponse<import('../types').AppChatConversation>> {
    const queryParams: Record<string, string | number | boolean> = {};
    if (params?.page) queryParams.page = params.page;
    if (params?.pageSize) queryParams.pageSize = params.pageSize;
    if (params?.searchTerm) queryParams.searchTerm = params.searchTerm;
    if (params?.agentId) queryParams.agentId = params.agentId;
    if (params?.unreadOnly != null) queryParams.unreadOnly = params.unreadOnly;
    if (params?.needsHumanOnly != null) queryParams.needsHumanOnly = params.needsHumanOnly;
    if (params?.status != null) queryParams.status = params.status;
    const response = await this.api.get<PaginatedResponse<import('../types').AppChatConversation>>(
      '/AppChat',
      { params: queryParams }
    );
    return response.data;
  }

  async getAppChatConversation(
    id: string,
    agentId?: string
  ): Promise<import('../types').AppChatConversation> {
    const response = await this.api.get<import('../types').AppChatConversation>(
      `/AppChat/${encodeURIComponent(id)}`,
      { params: agentId?.trim() ? { agentId: agentId.trim() } : undefined }
    );
    return response.data;
  }

  async replyAppChat(
    id: string,
    text: string,
    agentId?: string
  ): Promise<import('../types').AppChatConversation> {
    const response = await this.api.post<import('../types').AppChatConversation>(
      `/AppChat/${encodeURIComponent(id)}/messages`,
      { text },
      { params: agentId?.trim() ? { agentId: agentId.trim() } : undefined }
    );
    return response.data;
  }

  async closeAppChat(
    id: string,
    agentId?: string
  ): Promise<import('../types').AppChatConversation> {
    const response = await this.api.post<import('../types').AppChatConversation>(
      `/AppChat/${encodeURIComponent(id)}/close`,
      {},
      { params: agentId?.trim() ? { agentId: agentId.trim() } : undefined }
    );
    return response.data;
  }

  /** عدد المتصلين الحي من SAS — GET /sas/live-online. الوكيل من JWT، ونوع الخدمة SAS. الباكند قد يرجّع onlineUsers أو online_users. */
  async getSasLiveOnline(): Promise<{ status: string; onlineUsers?: number; online_users?: number }> {
    const response = await this.api.get<{ status: string; onlineUsers?: number; online_users?: number }>('/sas/live-online', {
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      params: { _t: Date.now() },
    });
    return response.data;
  }

}

export const apiService = new ApiService();
export { ApiService };
