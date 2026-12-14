import { Platform } from 'react-native';
import { getToken, getTenantId, getCachedUser } from './authService';

export const BASE_URL = 'https://workspace-api.genmindz.in/api';
export const IMAGE_BASE_URL = 'https://workspace-api.genmindz.in';

const ensureBaseUrl = () => {
  if (__DEV__ && BASE_URL.includes('your-api')) {
    throw new Error('Set BASE_URL in employeeService.ts before testing API calls.');
  }
};

export const resolveEmployeeMediaUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;
  const trimmed = String(path).trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
    trimmed.startsWith('content://') ||
    trimmed.startsWith('data:')
  ) {
    return trimmed;
  }
  const clean = trimmed.startsWith('/') ? trimmed.slice(1) : trimmed;
  return `${IMAGE_BASE_URL}/${clean}`;
};

const getAuthHeaders = async (includeContentType = true): Promise<Record<string, string>> => {
  const token = await getToken();
  const tenantId = await getTenantId();
  const user = await getCachedUser();
  const slug =
    user?.company?.slug ||
    user?.companyDetails?.slug ||
    user?.workspaceSlug ||
    undefined;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'X-Tenant-Id': tenantId,
  };
  if (slug) {
    headers['X-Workspace-Slug'] = slug;
  }
  if (includeContentType) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
};

const parseJsonResponse = async (res: Response, fallbackMsg: string) => {
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!res.ok) {
    if (res.status === 403 && (data.subscriptionExpired || data.code === 'SUBSCRIPTION_EXPIRED')) {
      throw new Error(data.message || 'Workspace subscription has expired.');
    }
    throw new Error(data.message || data.error || `${fallbackMsg} (HTTP ${res.status})`);
  }
  return data;
};

// ── Types ────────────────────────────────────────────────────────────────────

export type EmployeeStatusType =
  | 'active'
  | 'inactive'
  | 'probation'
  | 'permanent'
  | 'contract'
  | 'notice period'
  | 'resigned'
  | 'terminated'
  | 'draft';

export const EMPLOYEE_STATUS_OPTIONS: EmployeeStatusType[] = [
  'active',
  'inactive',
  'probation',
  'permanent',
  'contract',
  'notice period',
  'resigned',
  'terminated',
  'draft',
];

export interface EmployeeUploadAsset {
  uri: string;
  name: string;
  type: string;
  file?: any;
  size?: number;
}

export interface EmployeeUploadFiles {
  profilePhoto?: EmployeeUploadAsset | null;
  panCard?: EmployeeUploadAsset | null;
  aadhaarCard?: EmployeeUploadAsset | null;
  photograph?: EmployeeUploadAsset | null;
  bankPassbook?: EmployeeUploadAsset | null;
  educationCertificates?: EmployeeUploadAsset[];
  experienceLetter?: EmployeeUploadAsset | null;
  proofOfAddress?: EmployeeUploadAsset | null;
  proofOfDOB?: EmployeeUploadAsset | null;
  offerLetter?: EmployeeUploadAsset | null;
  incomeTaxDeclaration?: EmployeeUploadAsset | null;
}

export interface Employee {
  _id: string;
  name: string;
  employeeId: string;
  role: string;
  roleRef?: {
    _id: string;
    name: string;
    key?: string;
    permissions?: string[];
  };
  status: EmployeeStatusType | string;
  email?: string;
  dashboardAccess?: boolean;
  isPasswordSet?: boolean;
  faceEnrollmentStatus?: string;
  permissions?: string[];
  createdAt?: string;
  updatedAt?: string;
  employeePersonal?: {
    profilePhoto?: string;
    fullName?: string;
    gender?: string;
    maritalStatus?: string;
    dateOfBirth?: string;
    fatherOrSpouseName?: string;
    contactNumber?: string;
    emailAddress?: string;
    currentAddress?: string;
    permanentAddress?: string;
    emergencyContactName?: string;
    emergencyContactNumber?: string;
    panCard?: string;
    aadhaarCard?: string;
    photograph?: string;
    bankPassbook?: string;
    educationCertificates?: string[];
    experienceLetter?: string;
    proofOfAddress?: string;
    proofOfDOB?: string;
    offerLetter?: string;
    incomeTaxDeclaration?: string;
  };
  employmentDetails?: {
    employeeId?: string;
    dateOfJoining?: string;
    department?: { id?: string; name: string };
    subDepartment?: { id?: string; name: string }[];
    designation?: { id?: string; name: string };
    employmentType?: string;
    workLocation?: string;
    reportingManager?: { id?: string; name: string; department?: string };
    shift?: {
      id?: string;
      name: string;
      startTime: string;
      endTime: string;
    };
    weekOff?: string[];
  };
  salaryDetails?: {
    grade?: { id?: string; name?: string } | string;
    ctc?: number | string;
    basicSalary?: number | string;
    hra?: number | string;
    specialAllowance?: number | string;
    grossSalary?: number | string;
    netSalary?: number | string;
  };
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    branchName?: string;
    accountHolderName?: string;
  };
  statutoryCompliance?: {
    panNumber?: string;
    aadhaarNumber?: string;
    pfNumber?: string;
    uanNumber?: string;
    esiNumber?: string;
  };
}

export interface EmployeePagination {
  total: number;
  currentPage: number;
  totalPages: number;
  limit: number;
}

export interface EmployeeQuota {
  maxEmployees: number;
  allowEmployeeCreation: boolean;
  activeCount: number;
  isQuotaExceeded: boolean;
}

export interface EmployeesPaginatedResponse {
  success: boolean;
  employees: Employee[];
  pagination: EmployeePagination;
  quota?: EmployeeQuota;
}

export interface CreateEmployeePayload {
  name: string;
  email: string;
  employeeId: string;
  role: string;
  permissions?: string[];
  employeePersonal?: {
    fullName: string;
    gender: string;
    dateOfBirth: string;
    contactNumber: string;
    emailAddress: string;
    permanentAddress: string;
  };
  employmentDetails?: {
    employeeId?: string;
    department?: { id?: string; name: string };
    designation?: { id?: string; name: string };
    employmentType?: string;
    workLocation?: string;
    shift?: {
      id?: string;
      name: string;
      startTime: string;
      endTime: string;
    };
    weekOff?: string[];
  };
}

// ── Existing Compatible Exports (DO NOT BREAK) ───────────────────────────────

export const fetchEmployees = async (): Promise<Employee[]> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees`, { headers });
  if (!res.ok) {
    throw new Error('Failed to fetch employees');
  }
  const json = await res.json();
  if (Array.isArray(json)) return json;
  if (json && Array.isArray(json.data)) return json.data;
  if (json && Array.isArray(json.employees)) return json.employees;
  if (json && Array.isArray(json.users)) return json.users;
  if (json && Array.isArray(json.items)) return json.items;
  return [];
};

export const createEmployee = async (
  payload: CreateEmployeePayload,
): Promise<{ success: boolean; message: string; user?: any }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to create employee');
};

export const updateEmployeeStatus = async (
  id: string,
  status: 'active' | 'inactive',
): Promise<{ success: boolean; message: string; user?: any }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/updateStatus`, {
    method: 'PUT',
    headers,
    body: JSON.stringify({ id, status }),
  });
  return parseJsonResponse(res, 'Failed to update employee status');
};

export const editEmployeeProfile = async (
  id: string,
  payload: Partial<CreateEmployeePayload>,
): Promise<{ success: boolean; message: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees/${id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to update employee profile');
};

export const fetchEmployeeById = async (
  id: string,
): Promise<{ success: boolean; employee: Employee }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees/${id}`, { headers });
  return parseJsonResponse(res, 'Failed to fetch employee details');
};

export const fetchEmployeesSelectionApi = async (
  page: number = 1,
  limit: number = 100,
): Promise<{ success: boolean; employees: Employee[] }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees-selection?page=${page}&limit=${limit}`, {
    headers,
  });
  return parseJsonResponse(res, 'Failed to fetch employees selection');
};

// ── New Complete Employee Module APIs ────────────────────────────────────────

export const fetchEmployeesPaginatedApi = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  department?: string;
  designation?: string;
  status?: string;
}): Promise<EmployeesPaginatedResponse> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams();
  qs.set('page', String(params?.page ?? 1));
  qs.set('limit', String(params?.limit ?? 12));
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.department && params.department !== 'All') qs.set('department', params.department);
  if (params?.designation && params.designation !== 'All') qs.set('designation', params.designation);
  if (params?.status && params.status !== 'All') qs.set('status', params.status);

  const res = await fetch(`${BASE_URL}/hr/employees?${qs.toString()}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load employees');
  const employees: Employee[] = Array.isArray(data?.employees)
    ? data.employees
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data)
        ? data
        : [];
  const pagination: EmployeePagination = data?.pagination || {
    total: employees.length,
    currentPage: params?.page ?? 1,
    totalPages: 1,
    limit: params?.limit ?? 12,
  };
  return {
    success: true,
    employees,
    pagination,
    quota: data?.quota,
  };
};

const appendUploadAsset = (fd: FormData, field: string, asset: EmployeeUploadAsset) => {
  if (Platform.OS === 'web' && asset.file) {
    fd.append(field, asset.file, asset.name || 'document');
  } else {
    fd.append(field, {
      uri: asset.uri,
      name: asset.name || 'document',
      type: asset.type || 'application/octet-stream',
    } as any);
  }
};

const hasAnyFiles = (files?: EmployeeUploadFiles): boolean => {
  if (!files) return false;
  if ((files.educationCertificates?.length || 0) > 0) return true;
  return Boolean(
    files.profilePhoto ||
      files.panCard ||
      files.aadhaarCard ||
      files.photograph ||
      files.bankPassbook ||
      files.experienceLetter ||
      files.proofOfAddress ||
      files.proofOfDOB ||
      files.offerLetter ||
      files.incomeTaxDeclaration
  );
};

const buildEmployeeFormData = (payload: Record<string, any>, files?: EmployeeUploadFiles): FormData => {
  const fd = new FormData();
  const jsonKeys = new Set([
    'employeePersonal',
    'employmentDetails',
    'salaryDetails',
    'bankDetails',
    'statutoryCompliance',
    'permissions',
    'deletedDocuments',
    'faceDescriptor',
    'faceDescriptors',
  ]);

  Object.entries(payload).forEach(([key, val]) => {
    if (val === undefined || val === null) return;
    if (jsonKeys.has(key) && typeof val === 'object') {
      fd.append(key, JSON.stringify(val));
    } else if (typeof val === 'boolean' || typeof val === 'number') {
      fd.append(key, String(val));
    } else if (typeof val === 'string') {
      fd.append(key, val);
    } else {
      fd.append(key, JSON.stringify(val));
    }
  });

  if (files) {
    const singleFields: Array<keyof Omit<EmployeeUploadFiles, 'educationCertificates'>> = [
      'profilePhoto',
      'panCard',
      'aadhaarCard',
      'photograph',
      'bankPassbook',
      'experienceLetter',
      'proofOfAddress',
      'proofOfDOB',
      'offerLetter',
      'incomeTaxDeclaration',
    ];
    singleFields.forEach((field) => {
      const asset = files[field];
      if (asset) appendUploadAsset(fd, field, asset);
    });
    if (Array.isArray(files.educationCertificates)) {
      files.educationCertificates.slice(0, 5).forEach((asset) => {
        appendUploadAsset(fd, 'educationCertificates', asset);
      });
    }
  }
  return fd;
};

export const createEmployeeApi = async (
  payload: Record<string, any>,
  files?: EmployeeUploadFiles,
): Promise<{ success: boolean; message: string; employee?: Employee }> => {
  ensureBaseUrl();
  const useMultipart = hasAnyFiles(files);
  const headers = await getAuthHeaders(!useMultipart);
  const body = useMultipart ? buildEmployeeFormData(payload, files) : JSON.stringify(payload);

  const res = await fetch(`${BASE_URL}/hr/employees`, {
    method: 'POST',
    headers,
    body,
  });
  return parseJsonResponse(res, 'Failed to create employee');
};

export const updateEmployeeApi = async (
  id: string,
  payload: Record<string, any>,
  files?: EmployeeUploadFiles,
): Promise<{ success: boolean; message: string; employee?: Employee }> => {
  ensureBaseUrl();
  const useMultipart = hasAnyFiles(files);
  const headers = await getAuthHeaders(!useMultipart);
  const body = useMultipart ? buildEmployeeFormData(payload, files) : JSON.stringify(payload);

  const res = await fetch(`${BASE_URL}/hr/employees/${id}`, {
    method: 'PUT',
    headers,
    body,
  });
  return parseJsonResponse(res, 'Failed to update employee');
};

export const updateMyProfileApi = async (
  id: string,
  payload: Record<string, any>,
  profilePhoto?: EmployeeUploadAsset | null,
): Promise<{ success: boolean; message: string; employee?: Employee }> => {
  ensureBaseUrl();
  const files: EmployeeUploadFiles | undefined = profilePhoto ? { profilePhoto } : undefined;
  const useMultipart = Boolean(profilePhoto);
  const headers = await getAuthHeaders(!useMultipart);
  const body = useMultipart ? buildEmployeeFormData(payload, files) : JSON.stringify(payload);

  const res = await fetch(`${BASE_URL}/hr/employees/my-profile/${id}`, {
    method: 'PUT',
    headers,
    body,
  });
  return parseJsonResponse(res, 'Failed to update profile');
};

export const deleteEmployeeApi = async (
  id: string,
): Promise<{ success: boolean; message?: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees/${id}`, {
    method: 'DELETE',
    headers,
  });
  return parseJsonResponse(res, 'Failed to delete employee');
};

/**
 * Section 1.6: Quick Status Change
 * Requires employeeId (e.g. "EMP001") and status as query params, optional reason in body.
 */
export const updateEmployeeStatusApi = async (
  employeeId: string,
  status: EmployeeStatusType | string,
  reason?: string,
): Promise<{ success: boolean; message: string; data?: any }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams({
    employeeId: String(employeeId).trim(),
    status: String(status).trim(),
  });
  const res = await fetch(`${BASE_URL}/hr/updateStatus?${qs.toString()}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(reason ? { reason } : {}),
  });
  return parseJsonResponse(res, 'Failed to update employee status');
};

/**
 * Section 1.7: Live duplicate check for email / employeeId
 */
export const checkEmployeeDuplicateApi = async (params: {
  email?: string;
  employeeId?: string;
  excludeId?: string;
}): Promise<{ exists: boolean; field?: string; message?: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams();
  if (params.email?.trim()) qs.set('email', params.email.trim());
  if (params.employeeId?.trim()) qs.set('employeeId', params.employeeId.trim());
  if (params.excludeId?.trim()) qs.set('excludeId', params.excludeId.trim());

  const res = await fetch(`${BASE_URL}/hr/employees/check-duplicate?${qs.toString()}`, {
    headers,
  });
  return parseJsonResponse(res, 'Failed to check duplicates');
};

/**
 * Section 1.8: Bulk upload Excel/CSV
 */
export const bulkUploadEmployeesApi = async (
  asset: EmployeeUploadAsset,
): Promise<{
  success: boolean;
  fileName?: string;
  totalRows?: number;
  uploaded?: number;
  failed?: number;
  failedRecords?: any[];
  message?: string;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders(false);
  const fd = new FormData();
  appendUploadAsset(fd, 'file', asset);

  const res = await fetch(`${BASE_URL}/hr/bulk-upload`, {
    method: 'POST',
    headers,
    body: fd,
  });
  return parseJsonResponse(res, 'Failed to bulk upload employees');
};

export const getEmployeeTemplateUrl = () => `${BASE_URL}/hr/download-template`;

/**
 * Section 1.8: Export Employees (.xlsx)
 */
export const exportEmployeesApi = async (): Promise<{
  blob?: Blob;
  emptyMessage?: string;
  filename: string;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders(false);
  const res = await fetch(`${BASE_URL}/hr/employees/export`, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Export failed (HTTP ${res.status})`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await res.json();
    return { emptyMessage: json.message || 'No employees found', filename: 'employees.xlsx' };
  }
  const blob = await res.blob();
  return { blob, filename: 'employees.xlsx' };
};

/**
 * Section 1.9: Password Setup & Reset Triggers
 */
export const sendPasswordSetupLinkApi = async (body: {
  id?: string;
  email?: string;
  employeeId?: string;
}): Promise<{ success: boolean; message: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees/send-password-link`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  return parseJsonResponse(res, 'Failed to send password setup link');
};

export const sendForgotPasswordEmailApi = async (
  email: string,
): Promise<{ success?: boolean; message?: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/auth/forgot-password`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ email }),
  });
  return parseJsonResponse(res, 'Failed to send reset password email');
};

// ── Section 2: Add/Edit Form Dropdown & Config APIs ──────────────────────────

export const fetchOnboardingFieldsApi = async (): Promise<{
  success: boolean;
  onboardingFields: Record<string, { status?: string; required?: boolean }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/onboarding-fields`, { headers });
  return parseJsonResponse(res, 'Failed to load onboarding rules');
};

export const fetchReportingManagersApi = async (): Promise<{
  success: boolean;
  employees: Array<{
    _id: string;
    name: string;
    email?: string;
    role?: string;
    profilePhoto?: string;
    department?: any;
    designation?: any;
    subDepartment?: any;
  }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/hr/employees-for-reporting`, { headers });
  return parseJsonResponse(res, 'Failed to load reporting managers');
};

export const fetchDepartmentsForEmployeeApi = async (
  page = 1,
  limit = 1000,
): Promise<{
  success: boolean;
  departments: Array<{
    _id: string;
    name: string;
    subDepartments?: Array<{ _id?: string; id?: string; name: string }>;
    designations?: Array<{ _id?: string; id?: string; name: string }>;
  }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/department?page=${page}&limit=${limit}`, { headers });
  return parseJsonResponse(res, 'Failed to load departments');
};

export const fetchGradesApi = async (): Promise<
  Array<{ _id: string; grade: string; basicPercentage?: number; [key: string]: any }>
> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/grades`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load salary grades');
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.grades)) return data.grades;
  if (Array.isArray(data?.data)) return data.data;
  return [];
};

export const fetchShiftsApi = async (
  limit = 1000,
): Promise<{
  success: boolean;
  shifts: Array<{ _id: string; name: string; startTime: string; endTime: string; isDefault?: boolean }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/shifts?limit=${limit}`, { headers });
  return parseJsonResponse(res, 'Failed to load work shifts');
};

export const fetchCompanyRolesApi = async (): Promise<{
  success: boolean;
  roles: Array<{
    _id: string;
    name: string;
    key?: string;
    permissions?: string[];
    parentRole?: string | null;
  }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company/roles`, { headers });
  return parseJsonResponse(res, 'Failed to load company roles');
};

export const fetchPermissionsCatalogApi = async (): Promise<{
  permissions: Array<{
    module?: string;
    label?: string;
    key: string;
    description?: string;
  }>;
}> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/permissions`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load permissions catalog');
  return {
    permissions: Array.isArray(data?.permissions) ? data.permissions : [],
  };
};

// ── Section 3: Linked Employee Detail APIs ───────────────────────────────────

export const fetchEmployeeProjectsDetailApi = async (limit = 100): Promise<any[]> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/projects?limit=${limit}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load employee projects');
  return Array.isArray(data?.items) ? data.items : Array.isArray(data?.projects) ? data.projects : [];
};

export const fetchEmployeeTasksDetailApi = async (limit = 100): Promise<any[]> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/tasks?limit=${limit}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load employee tasks');
  return Array.isArray(data?.items) ? data.items : Array.isArray(data?.tasks) ? data.tasks : [];
};

export const fetchEmployeeLeavesDetailApi = async (
  searchByEmployee: string,
  limit = 100,
): Promise<any[]> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders();
  const qs = new URLSearchParams({
    searchByEmployee: searchByEmployee.trim(),
    limit: String(limit),
  });
  const res = await fetch(`${BASE_URL}/leave-requests/all?${qs.toString()}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to load employee leaves');
  return Array.isArray(data?.data) ? data.data : Array.isArray(data?.items) ? data.items : [];
};

export const exportEmployeeActivityLogsApi = async (params: {
  userId: string;
  action?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ blob?: Blob; text?: string; filename: string }> => {
  ensureBaseUrl();
  const headers = await getAuthHeaders(false);
  const qs = new URLSearchParams();
  qs.set('userId', params.userId);
  if (params.action) qs.set('action', params.action);
  if (params.startDate) qs.set('startDate', params.startDate);
  if (params.endDate) qs.set('endDate', params.endDate);

  const res = await fetch(`${BASE_URL}/activity-logs/export?${qs.toString()}`, { headers });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.message || `Failed to export activity logs (HTTP ${res.status})`);
  }
  const contentDisposition = res.headers.get('content-disposition') || '';
  const match = contentDisposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `activity_logs_${params.userId}.xlsx`;
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    const text = await res.text();
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' });
    return { blob, text, filename };
  }
  const blob = await res.blob();
  return { blob, filename };
};
