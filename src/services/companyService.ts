import { Platform } from 'react-native';
import { getToken, getTenantId, getCachedUser } from './authService';

export const BASE_URL = 'https://workspace-api.genmindz.in/api';
export const IMAGE_BASE_URL = 'https://workspace-api.genmindz.in';

export const resolveMediaUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;
  const trimmed = String(path).trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('file://') || trimmed.startsWith('data:')) {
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

export interface ClientCompany {
  _id: string;
  company?: string;
  companyId?: string;
  logo?: string;
  name: string;
  companyType?: 'Company' | 'Individual' | string;
  industry?: string;
  email?: string;
  phone?: string;
  alternatePhone?: string;
  website?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  country?: string;
  pincode?: string;
  gstNumber?: string;
  panNumber?: string;
  contactPersonName?: string;
  designation?: string;
  contactPersonEmail?: string;
  contactPersonPhone?: string;
  projectCount?: number;
  projects?: number;
  totalCost?: number;
  daysRemaining?: number;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface CompanyReceipt {
  receiptNo: string;
  amount: number;
  date: string;
  paymentMode: string;
  referenceNo?: string;
  notes?: string;
  projectName?: string;
  projectId?: string;
}

export interface CompanyOverviewResponse {
  success: boolean;
  company: ClientCompany;
  financials: {
    totalAgreedAmount: number;
    totalPaid: number;
    balanceAmount: number;
    receipts: CompanyReceipt[];
  };
  metrics: {
    totalProjects: number;
    completedProjects: number;
    totalTasks: number;
    completedTasks: number;
    totalTime: string;
    totalOrderValue: number;
    revenue: number;
  };
  recentProjects: any[];
}

export interface QuotationItem {
  description: string;
  details?: string;
  hsnSac?: string;
  quantity: number;
  unit?: string;
  rate: number;
  discountPercent?: number;
}

export interface CompanyQuotation {
  _id: string;
  quotationNo: string;
  subject: string;
  quotationDate?: string;
  validUntil?: string;
  companyRef?: any;
  leadRef?: any;
  clientName?: string;
  clientCompany?: string;
  clientEmail?: string;
  clientPhone?: string;
  clientGst?: string;
  clientAddress?: string;
  items?: QuotationItem[];
  subtotal?: number;
  discountType?: string;
  discountValue?: number;
  discountAmount?: number;
  taxType?: string;
  taxRate?: number;
  taxAmount?: number;
  additionalCharges?: number;
  roundOff?: number;
  totalAmount?: number;
  paymentTerms?: string;
  notes?: string;
  termsAndConditions?: string;
  status: string;
  statusReason?: string;
  revision?: number;
  createdAt?: string;
}

export interface UploadFileAsset {
  uri: string;
  name: string;
  type: string;
  file?: any;
}

// ── 1. Client Company Directory & Overview APIs (/api/company) ───────────────

export const fetchCompaniesApi = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}): Promise<{
  success: boolean;
  items: ClientCompany[];
  total: number;
  totalRevenue: number;
  page: number;
  limit: number;
}> => {
  const query = new URLSearchParams();
  query.append('page', String(params?.page ?? 1));
  query.append('limit', String(params?.limit ?? 10));
  if (params?.search) query.append('search', params.search);

  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company?${query.toString()}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to fetch companies');
  return {
    success: true,
    items: data.items || data.companies || data.data || [],
    total: data.total ?? (data.items?.length || 0),
    totalRevenue: data.totalRevenue ?? 0,
    page: data.page ?? (params?.page ?? 1),
    limit: data.limit ?? (params?.limit ?? 10),
  };
};

export const fetchCompanySelectionApi = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
}) => {
  const query = new URLSearchParams();
  query.append('page', String(params?.page ?? 1));
  query.append('limit', String(params?.limit ?? 25));
  if (params?.search) query.append('search', params.search);

  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company/selection?${query.toString()}`, { headers });
  return parseJsonResponse(res, 'Failed to fetch company selection');
};

export const createCompanyApi = async (
  payload: Record<string, any>,
  logoFile?: UploadFileAsset | null
): Promise<{ success: boolean; company: ClientCompany }> => {
  if (logoFile) {
    const formData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        formData.append(k, String(v));
      }
    });
    if (Platform.OS === 'web' && logoFile.file) {
      formData.append('logo', logoFile.file);
    } else {
      formData.append('logo', {
        uri: logoFile.uri,
        name: logoFile.name || 'logo.jpg',
        type: logoFile.type || 'image/jpeg',
      } as any);
    }

    const headers = await getAuthHeaders(false);
    const res = await fetch(`${BASE_URL}/company`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return parseJsonResponse(res, 'Failed to create company');
  }

  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/company`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to create company');
};

export const updateCompanyApi = async (
  id: string,
  payload: Record<string, any>,
  logoFile?: UploadFileAsset | null
): Promise<{ success: boolean; company: ClientCompany }> => {
  if (logoFile) {
    const formData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined && v !== null) {
        formData.append(k, String(v));
      }
    });
    if (Platform.OS === 'web' && logoFile.file) {
      formData.append('logo', logoFile.file);
    } else {
      formData.append('logo', {
        uri: logoFile.uri,
        name: logoFile.name || 'logo.jpg',
        type: logoFile.type || 'image/jpeg',
      } as any);
    }

    const headers = await getAuthHeaders(false);
    const res = await fetch(`${BASE_URL}/company/${id}`, {
      method: 'PUT',
      headers,
      body: formData,
    });
    return parseJsonResponse(res, 'Failed to update company');
  }

  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/company/${id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to update company');
};

export const deleteCompanyApi = async (id: string): Promise<{ success: boolean }> => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company/${id}`, {
    method: 'DELETE',
    headers,
  });
  return parseJsonResponse(res, 'Failed to delete company');
};

export const exportCompaniesApi = async (
  format: 'csv' | 'xlsx' = 'csv',
  search = ''
): Promise<{ blob: Blob; text: string; filename: string }> => {
  const query = new URLSearchParams();
  query.append('format', format);
  if (search) query.append('search', search);

  const headers = await getAuthHeaders(false);
  const res = await fetch(`${BASE_URL}/company/export?${query.toString()}`, { headers });
  if (!res.ok) {
    throw new Error(`Failed to export companies (${res.status})`);
  }
  const blob = await res.blob();
  const text = format === 'csv' ? await blob.text() : '';
  return { blob, text, filename: format === 'xlsx' ? 'companies.xlsx' : 'companies.csv' };
};

export const fetchCompanyProjectsApi = async (
  companyId: string,
  page = 1,
  limit = 10
): Promise<{
  success: boolean;
  company: ClientCompany;
  items: any[];
  total: number;
  page: number;
  limit: number;
}> => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company/${companyId}/projects?page=${page}&limit=${limit}`, { headers });
  return parseJsonResponse(res, 'Failed to fetch company projects');
};

export const fetchCompanyOverviewApi = async (companyId: string): Promise<CompanyOverviewResponse> => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/company/${companyId}/overview`, { headers });
  return parseJsonResponse(res, 'Failed to fetch company overview');
};

// ── 2. Company-Integrated Operations (Projects, Payments & Quotations) ───────

export const updateProjectStatusApi = async (
  projectId: string,
  status: 'in_progress' | 'completed' | 'pending' | 'on_hold'
) => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/projects/${projectId}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse(res, 'Failed to update project status');
};

export const recordProjectPaymentApi = async (
  projectId: string,
  payload: {
    totalAgreedAmount?: number;
    amount?: number;
    paymentMode?: string;
    referenceNo?: string;
    notes?: string;
  }
) => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/projects/${projectId}/payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to record project payment');
};

export const fetchQuotationsApi = async (params?: {
  companyId?: string;
  leadId?: string;
  status?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}): Promise<{ success: boolean; quotations: CompanyQuotation[]; total: number }> => {
  const query = new URLSearchParams();
  if (params?.companyId) query.append('companyId', params.companyId);
  if (params?.leadId) query.append('leadId', params.leadId);
  if (params?.status && params.status !== 'All') query.append('status', params.status);
  if (params?.search) query.append('search', params.search);
  if (params?.startDate) query.append('startDate', params.startDate);
  if (params?.endDate) query.append('endDate', params.endDate);

  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations?${query.toString()}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to fetch quotations');
  return {
    success: true,
    quotations: data.quotations || data.items || [],
    total: data.total ?? (data.quotations?.length || 0),
  };
};

export const fetchNextQuotationNumberApi = async (verticalId?: string, verticalName?: string) => {
  const query = new URLSearchParams();
  if (verticalId) query.append('verticalId', verticalId);
  if (verticalName) query.append('verticalName', verticalName);
  const qs = query.toString() ? `?${query.toString()}` : '';
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations/next-number${qs}`, { headers });
  return parseJsonResponse(res, 'Failed to fetch next quotation number');
};

export const fetchQuotationLookupApi = async () => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations/lookup`, { headers });
  return parseJsonResponse(res, 'Failed to fetch quotation lookup data');
};

export const createQuotationApi = async (payload: Record<string, any>) => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to create quotation');
};

export const updateQuotationApi = async (id: string, payload: Record<string, any>) => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations/${id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to update quotation');
};

export const updateQuotationStatusApi = async (
  id: string,
  status: string,
  statusReason?: string
) => {
  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/quotations/${id}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status, statusReason }),
  });
  return parseJsonResponse(res, 'Failed to update quotation status');
};

/**
 * Defensive client-side company scoping for project lists.
 * Keeps a project if its explicit client-company reference fields match `companyId`/`companyObj`,
 * or if the backend projection omitted client reference fields altogether.
 */
export const filterProjectsForCompany = (
  projects: any[] | undefined | null,
  companyId: string,
  companyObj?: Partial<ClientCompany> | null
): any[] => {
  if (!Array.isArray(projects)) return [];
  const targetId = String(companyId || '').trim();
  const targetName = String(companyObj?.name || '').trim().toLowerCase();
  const targetCode = String(companyObj?.companyId || '').trim().toLowerCase();

  return projects.filter((proj) => {
    if (!proj || typeof proj !== 'object') return false;

    const extractId = (val: any): string | null => {
      if (!val) return null;
      if (typeof val === 'string') return val.trim() || null;
      if (typeof val === 'object' && val._id) return String(val._id).trim();
      return null;
    };

    const candidateIds = [
      extractId(proj.clientCompany),
      extractId(proj.companyRef),
      extractId(proj.clientCompanyRef),
      extractId(proj.clientId),
      proj.client && typeof proj.client === 'object' ? extractId(proj.client) : null,
    ].filter((x): x is string => Boolean(x));

    if (candidateIds.length > 0 && targetId) {
      return candidateIds.includes(targetId);
    }

    const candidateNames = [
      proj.clientName,
      proj.clientCompanyName,
      proj.companyName,
      typeof proj.client === 'string' ? proj.client : proj.client?.name,
      proj.clientCompany && typeof proj.clientCompany === 'object' ? proj.clientCompany.name : null,
      proj.companyRef && typeof proj.companyRef === 'object' ? proj.companyRef.name : null,
    ]
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim().toLowerCase());

    if (candidateNames.length > 0 && (targetName || targetCode)) {
      return candidateNames.some((n) => n === targetName || (targetCode && n === targetCode));
    }

    return true;
  });
};
