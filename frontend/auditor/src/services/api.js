import axios from 'axios';
import { attachWriteGuard } from './writeGuard';

// Base URL — reads from Vite env variable, falls back to localhost for dev
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

attachWriteGuard(axiosClient);

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('cyberaries_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor to catch 401 Unauthorized (session expired)
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const isLoginRequest = error.config && error.config.url && error.config.url.includes('/auth/login');
      if (!isLoginRequest) {
        localStorage.removeItem('cyberaries_token');
        localStorage.removeItem('cyberaries_user');
        sessionStorage.setItem('auditor_session_expired_message', 'Your session has expired. Please log in again to continue.');
        window.dispatchEvent(new Event('auditor_session_expired'));
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login?expired=1';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ─── Authentication Endpoints ─────────────────────────────────────

export const login = async (username, password) => {
  const { data } = await axiosClient.post('/auth/login', {
    username,
    password,
  });
  return data;
};

export const changePassword = async (userId, current_password, new_password) => {
  const { data } = await axiosClient.put(`/auth/change-password/${userId}`, {
    current_password,
    new_password,
  });
  return data;
};

// ─── Master Controls Endpoints ──────────────────────────────────────

export const getControls = async () => {
  const { data } = await axiosClient.get('/controls');
  return data;
};

// ─── Auditor Dashboard / Assigned Audits ────────────────────────────

export const getAuditFrameworks = async () => {
  const { data } = await axiosClient.get('/audit-framework/');
  return data;
};

export const getAuditFrameworkById = async (frameworkId) => {
  const { data } = await axiosClient.get(`/audit-framework/${frameworkId}`);
  return data;
};

export const getCompanies = async () => {
  const { data } = await axiosClient.get('/company/');
  return data;
};

export const getAuditControls = async () => {
  const { data } = await axiosClient.get('/audit-control/');
  return data;
};

// ─── Evidence Review ────────────────────────────────────────────────

export const getEvidenceByCompany = async (companyId) => {
  const { data } = await axiosClient.get(`/evidence-files/company/${companyId}`);
  return data;
};

export const getEvidenceForAuditControl = async (auditControlId) => {
  const { data } = await axiosClient.get(`/evidence-files/audit-control/${auditControlId}`);
  return data;
};

export const getEvidenceBatch = async (auditControlIds) => {
  const ids = auditControlIds.join(',');
  const { data } = await axiosClient.get(`/evidence-files/batch?audit_control_ids=${ids}`);
  return data;
};

/*
 * Reuses the same evidence preview/download endpoint already used by the
 * Client frontend: GET /evidence-files/presign-download/{evidence_item_id}
 */
export const getEvidenceDownloadUrl = async (evidenceItemId) => {
  const { data } = await axiosClient.get(`/evidence-files/presign-download/${evidenceItemId}`);
  return data;
};

/*
 * Auditor Notes — updates evidence_files.auditor_notes via the existing
 * PUT /evidence-files/{evidence_item_id}/auditor-notes endpoint.
 */
export const updateEvidenceNotes = async (evidenceItemId, auditor_notes) => {
  const { data } = await axiosClient.put(
    `/evidence-files/${evidenceItemId}/auditor-notes`,
    { auditor_notes }
  );
  return data;
};

/*
 * Client Feedback — updates evidence_files.client_feedback via the
 * PUT /evidence-files/{evidence_item_id}/client-feedback endpoint.
 */
export const updateClientFeedback = async (evidenceItemId, client_feedback) => {
  const { data } = await axiosClient.put(
    `/evidence-files/${evidenceItemId}/client-feedback`,
    { client_feedback }
  );
  return data;
};

/*
 * Evidence Status — updates evidence_files.status via the existing
 * PUT /evidence-files/{evidence_item_id} endpoint.
 */
export const updateEvidenceStatus = async (evidenceItemId, status, userId, client_feedback = null) => {
  const payload = { status, reviewed_by: userId };
  if (client_feedback !== null && client_feedback !== undefined) {
    payload.client_feedback = client_feedback;
  }
  const { data } = await axiosClient.put(
    `/evidence-files/${evidenceItemId}`,
    payload
  );
  return data;
};

/*
 * Audit Control Endpoints
 */
export const getAuditControlById = async (auditControlId) => {
  const { data } = await axiosClient.get(`/audit-control/${auditControlId}`);
  return data;
};

export const updateAuditControl = async (id, updates) => {
  const { data } = await axiosClient.put(`/audit-control/${id}`, updates);
  return data;
};

export const getAuditControlsByFramework = async (frameworkId) => {
  const { data } = await axiosClient.get(`/audit-control/framework/${frameworkId}`);
  return data;
};

/*
 * Control Evaluation — updates compliance status, risk, and non-compliance observations.
 * PATCH /audit-control/{audit_control_id}/evaluate
 */
export const evaluateAuditControl = async (auditControlId, evaluationData) => {
  const { data } = await axiosClient.patch(
    `/audit-control/${auditControlId}/evaluate`,
    evaluationData
  );
  return data;
};

/*
 * AI Synthesize — generates standardized executive report note & non-compliance observations.
 * POST /audit-control/{audit_control_id}/ai-synthesize
 */
export const aiSynthesizeControl = async (auditControlId, { raw_note = '', compliance_status = 'Non-Compliant' } = {}) => {
  const { data } = await axiosClient.post(
    `/audit-control/${auditControlId}/ai-synthesize`,
    { raw_note, compliance_status }
  );
  return data;
};

// ─── Report Generation & Download ─────────────────────────────────

export const generateAuditReport = async (frameworkId) => {
  const { data } = await axiosClient.post(`/api/reports/generate/${frameworkId}`);
  return data;
};

export const getAuditReports = async (frameworkId) => {
  try {
    const { data } = await axiosClient.get(`/api/reports/list/${frameworkId}`);
    return data;
  } catch (err) {
    console.warn('[CyberAries] Could not fetch remote reports:', err.message);
    return null;
  }
};

export const getReportSummary = async (frameworkId) => {
  try {
    const { data } = await axiosClient.get(`/api/reports/summary/${frameworkId}`);
    return data;
  } catch (err) {
    console.warn('[CyberAries] Could not fetch report summary:', err.message);
    return null;
  }
};

export const updateAuditReportStatus = async (frameworkId, reportId, status) => {
  const { data } = await axiosClient.put(`/api/reports/${frameworkId}/${reportId}/status`, { status });
  return data;
};

export const deleteAuditReport = async (frameworkId, reportId) => {
  const { data } = await axiosClient.delete(`/api/reports/${frameworkId}/${reportId}`);
  return data;
};

export const getReportPreview = async (frameworkId) => {
  const { data } = await axiosClient.get(`/api/reports/preview/${frameworkId}`);
  return data;
};

export const downloadAuditReport = async (frameworkId) => {
  try {
    const response = await axiosClient.get(`/api/reports/download/${frameworkId}`, {
      responseType: 'blob',
    });

    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const fileName = match ? match[1] : 'CSCRF_Audit_Report.docx';

    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fileName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);

    return fileName;
  } catch (err) {
    let message = err.message || 'Failed to download report.';
    const body = err.response?.data;
    try {
      let text = null;
      if (typeof Blob !== 'undefined' && body instanceof Blob) {
        text = await body.text();
      } else if (typeof body === 'string') {
        text = body;
      } else if (body && typeof body === 'object' && body.detail) {
        text = JSON.stringify(body);
      }
      if (text) {
        const parsed = JSON.parse(text);
        if (typeof parsed.detail === 'string') message = parsed.detail;
      }
    } catch {
      /* keep fallback error message */
    }
    throw new Error(message);
  }
};

// Default export for convenience
const api = {
  login,
  changePassword,
  getControls,
  getAuditFrameworks,
  getCompanies,
  getAuditControls,
  getAuditControlById,
  updateAuditControl,
  getAuditControlsByFramework,
  evaluateAuditControl,
  aiSynthesizeControl,
  generateAuditReport,
  getReportPreview,
  downloadAuditReport,
  getAuditReports,
  getReportSummary,
  updateAuditReportStatus,
  deleteAuditReport,
  getEvidenceByCompany,
  getEvidenceForAuditControl,
  getEvidenceBatch,
  getEvidenceDownloadUrl,
  updateEvidenceNotes,
  updateClientFeedback,
  updateEvidenceStatus,
};

export default api;
