import { Platform } from 'react-native';
import { getToken, getTenantId, getCachedUser } from './authService';

export const BASE_URL = 'https://workspace-api.genmindz.in/api';
export const IMAGE_BASE_URL = 'https://workspace-api.genmindz.in';

export const resolveProjectMediaUrl = (path?: string | null): string | undefined => {
  if (!path) return undefined;
  const trimmed = String(path).trim();
  if (!trimmed) return undefined;
  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('file://') ||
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

export interface ProjectReceipt {
  receiptNo: string;
  amount: number;
  date: string;
  paymentMode: string;
  referenceNo?: string;
  notes?: string;
}

export interface ProjectDocument {
  _id?: string;
  name: string;
  url: string;
  uploadedAt?: string;
}

export interface ProjectUploadAsset {
  uri: string;
  name: string;
  type: string;
  file?: any;
  size?: number;
}

export interface Project {
  _id: string;
  name: string;
  description?: string;
  details?: string;
  technology?: string;
  status?: 'in_progress' | 'completed' | 'pending' | 'on_hold' | string;
  priority?: 'High' | 'Medium' | 'Low' | string;
  projectType?: string;
  company?:
    | {
        _id: string;
        company?: string;
        name: string;
        email?: string;
        phone?: string;
      }
    | string;
  client?: string;
  developers?: any[];
  startDate?: string;
  deadlineDate?: string;
  endDate?: string;
  deadlineHours?: number;
  timeSpentSeconds?: number;
  projectValue?: number;
  paymentDetails?: {
    totalAgreedAmount?: number;
    paidAmount?: number;
    balanceAmount?: number;
    receipts?: ProjectReceipt[];
  };
  documents?: ProjectDocument[];
  isAMC?: boolean;
  progress?: number;
  tasksTotal?: number;
  tasksCompleted?: number;
  team?: any[];
  createdAt?: string;
  updatedAt?: string;
  [key: string]: any;
}

export interface ProjectTask {
  _id: string;
  title: string;
  status?: string;
  priority?: string;
  dueDate?: string;
  assignees?: Array<{ _id: string; name: string; email?: string }>;
  project?: { _id: string; name: string };
}

export interface DepartmentItem {
  _id: string;
  name: string;
  subDepartments?: any[];
}

export interface FetchProjectsFilters {
  search?: string;
  priority?: string;
  status?: string;
  projectType?: string;
  _id?: string;
}

// ── 1.1 List, Search, Filter & Single Project Fetch (/api/projects) ──────────

export const fetchProjectsApi = async (
  page: number = 1,
  limit: number = 100,
  filters?: FetchProjectsFilters
): Promise<{ success: boolean; items: Project[]; total: number; page: number; limit: number }> => {
  const query = new URLSearchParams();
  query.append('page', String(page));
  query.append('limit', String(limit));
  if (filters?.search?.trim()) query.append('search', filters.search.trim());
  if (filters?.priority && filters.priority !== 'All') query.append('priority', filters.priority);
  if (filters?.status && filters.status !== 'All') query.append('status', filters.status);
  if (filters?.projectType && filters.projectType !== 'All') {
    query.append('projectType', filters.projectType);
  }
  if (filters?._id) query.append('_id', filters._id);

  const headers = await getAuthHeaders();
  const res = await fetch(`${BASE_URL}/projects?${query.toString()}`, { headers });
  const json = await parseJsonResponse(res, 'Failed to fetch projects list');

  let items: Project[] = [];
  if (Array.isArray(json)) {
    items = json;
  } else if (Array.isArray(json.items)) {
    items = json.items;
  } else if (Array.isArray(json.projects)) {
    items = json.projects;
  } else if (Array.isArray(json.data)) {
    items = json.data;
  }

  return {
    success: true,
    items,
    total: json.total ?? items.length,
    page: json.page ?? page,
    limit: json.limit ?? limit,
  };
};

// ── 1.2 Create Project (POST /api/projects) ──────────────────────────────────

const appendDocumentFiles = (formData: FormData, files: ProjectUploadAsset[]) => {
  files.slice(0, 5).forEach((f) => {
    if (Platform.OS === 'web' && f.file) {
      formData.append('documents', f.file);
    } else {
      formData.append('documents', {
        uri: f.uri,
        name: f.name || 'document.pdf',
        type: f.type || 'application/octet-stream',
      } as any);
    }
  });
};

export const createProjectApi = async (
  payload: Record<string, any>,
  documentFiles: ProjectUploadAsset[] = []
): Promise<{ success: boolean; project: Project }> => {
  if (documentFiles.length > 0) {
    const formData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (Array.isArray(v)) {
        formData.append(k, JSON.stringify(v));
      } else if (String(v).trim() !== '') {
        formData.append(k, String(v));
      }
    });
    appendDocumentFiles(formData, documentFiles);

    const headers = await getAuthHeaders(false);
    const res = await fetch(`${BASE_URL}/projects`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return parseJsonResponse(res, 'Failed to create project');
  }

  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/projects`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to create project');
};

// ── 1.3 Edit Project (PUT /api/projects/:id) ─────────────────────────────────

export const updateProjectApi = async (
  id: string,
  payload: Record<string, any>,
  documentFiles: ProjectUploadAsset[] = []
): Promise<{ success: boolean; project: Project }> => {
  if (documentFiles.length > 0) {
    const formData = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v === undefined || v === null) return;
      if (Array.isArray(v)) {
        formData.append(k, JSON.stringify(v));
      } else {
        formData.append(k, String(v));
      }
    });
    appendDocumentFiles(formData, documentFiles);

    const headers = await getAuthHeaders(false);
    const res = await fetch(`${BASE_URL}/projects/${id}`, {
      method: 'PUT',
      headers,
      body: formData,
    });
    return parseJsonResponse(res, 'Failed to update project');
  }

  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/projects/${id}`, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to update project');
};

// ── 1.4 Update Project Status (PATCH /api/projects/:id/status) ───────────────

export const updateProjectStatusApi = async (
  id: string,
  status: 'in_progress' | 'completed' | 'pending' | 'on_hold'
): Promise<{ success: boolean; project: Project }> => {
  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/projects/${id}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse(res, 'Failed to update project status');
};

// ── 1.5 Delete Project (DELETE /api/projects/:id) ────────────────────────────

export const deleteProjectApi = async (id: string): Promise<{ success: boolean }> => {
  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/projects/${id}`, {
    method: 'DELETE',
    headers,
  });
  return parseJsonResponse(res, 'Failed to delete project');
};

// ── 1.6 Record Project Payment (POST /api/projects/:id/payments) ─────────────

export const recordProjectPaymentApi = async (
  id: string,
  payload: {
    totalAgreedAmount?: number;
    amount?: number;
    paymentMode?: string;
    referenceNo?: string;
    notes?: string;
  }
): Promise<{ success: boolean; message?: string; project: Project }> => {
  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/projects/${id}/payments`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res, 'Failed to record project payment');
};

// ── 1.7 Export Projects (GET /api/projects/export) ───────────────────────────

export const exportProjectsApi = async (
  format: 'csv' | 'xlsx' = 'csv',
  filters?: FetchProjectsFilters
): Promise<{ blob: Blob; text: string; filename: string }> => {
  const query = new URLSearchParams();
  query.append('format', format);
  if (filters?.search?.trim()) query.append('search', filters.search.trim());
  if (filters?.priority && filters.priority !== 'All') query.append('priority', filters.priority);
  if (filters?.status && filters.status !== 'All') query.append('status', filters.status);
  if (filters?.projectType && filters.projectType !== 'All') {
    query.append('projectType', filters.projectType);
  }

  const headers = await getAuthHeaders(false);
  const res = await fetch(`${BASE_URL}/projects/export?${query.toString()}`, { headers });
  if (!res.ok) {
    throw new Error(`Failed to export projects (${res.status})`);
  }
  const blob = await res.blob();
  const text = format === 'csv' ? await blob.text() : '';
  return { blob, text, filename: format === 'xlsx' ? 'projects.xlsx' : 'projects.csv' };
};

// ── 1.8 List Tasks Under a Project (GET /api/projects/:id/tasks) ─────────────

export const fetchProjectTasksApi = async (
  projectId: string,
  page: number = 1,
  limit: number = 10
): Promise<{ success: boolean; items: ProjectTask[]; total: number; page: number; limit: number }> => {
  const headers = await getAuthHeaders(true);
  const res = await fetch(
    `${BASE_URL}/projects/${projectId}/tasks?page=${page}&limit=${limit}`,
    { headers }
  );
  const data = await parseJsonResponse(res, 'Failed to fetch project tasks');
  return {
    success: true,
    items: data.items || [],
    total: data.total ?? (data.items?.length || 0),
    page: data.page ?? page,
    limit: data.limit ?? limit,
  };
};

// ── 2. Department Filter (GET /api/department) ───────────────────────────────

export const fetchDepartmentsApi = async (
  page: number = 1,
  limit: number = 100
): Promise<{ success: boolean; departments: DepartmentItem[]; pagination?: any }> => {
  const headers = await getAuthHeaders(true);
  const res = await fetch(`${BASE_URL}/department?page=${page}&limit=${limit}`, { headers });
  const data = await parseJsonResponse(res, 'Failed to fetch departments');
  return {
    success: true,
    departments: data.departments || data.items || data.data || [],
    pagination: data.pagination,
  };
};
