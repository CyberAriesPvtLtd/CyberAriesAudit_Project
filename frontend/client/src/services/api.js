import axios from 'axios';
import { attachWriteGuard, runTrackedWrite } from './writeGuard';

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

// Attach the JWT token to every request so protected endpoints work.
axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('cc_token');
  if (token) {
    if (config.headers.set) {
      config.headers.set('Authorization', `Bearer ${token}`);
    } else {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
  }
  return config;
}, (error) => {
  return Promise.reject(error);
});

// Response interceptor to catch 401 Unauthorized (session expired)
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const isLoginRequest = error.config && error.config.url && error.config.url.includes('/auth/login');
      if (!isLoginRequest) {
        localStorage.removeItem('cc_token');
        localStorage.removeItem('cc_user');
        sessionStorage.setItem('session_expired_message', 'Your session has expired. Please log in again to continue.');
        window.dispatchEvent(new Event('cyberaries_session_expired'));
        if (!window.location.hash.includes('/login')) {
          window.location.hash = '#/login?expired=1';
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

// ─── Company Endpoints ─────────────────────────────────────────────

export const getCompanyById = async (companyId) => {
  const { data } = await axiosClient.get(`/company/${companyId}`);
  return data;
};

// ─── Audit Framework Endpoints ────────────────────────────────────

export const getCompanyAuditFrameworks = async (companyId) => {
  const { data } = await axiosClient.get(`/audit-framework/company/${companyId}`);
  return data;
};

// ─── Audit Control Endpoints ──────────────────────────────────────

export const getAuditControlsByFramework = async (frameworkId) => {
  const { data } = await axiosClient.get(`/audit-control/framework/${frameworkId}`);
  return data;
};

// ─── Evidence Endpoints ────────────────────────────────────────────

// ─── Master Controls Endpoints ──────────────────────────────────────

export const getControls = async () => {
  const { data } = await axiosClient.get('/controls');
  return data;
};

// Step 1 of upload: ask the backend for a presigned S3 POST upload policy.
export const getPresignedUploadUrl = async (companyId, fileName, mimeType, fileSize) => {
  const { data } = await axiosClient.post(
    `/evidence-files/presign?company_id=${encodeURIComponent(companyId)}`,
    { file_name: fileName, mime_type: mimeType, file_size: fileSize }
  );
  return data; // { upload_url, storage_key, evidence_item_id, upload_method, upload_fields, max_file_size_bytes }
};

// The actual byte transfer — goes straight to S3/MinIO/RustFS, not through our API.
// Uses presigned POST policy (enforcing max size at the storage layer), with PUT fallback.
export const uploadFileToStorage = async (
  uploadUrl,
  file,
  onProgress,
  uploadMethod = 'POST',
  uploadFields = null
) => {
  if (uploadMethod === 'POST' && uploadFields && typeof uploadFields === 'object') {
    const formData = new FormData();
    Object.entries(uploadFields).forEach(([key, value]) => {
      formData.append(key, value);
    });
    // S3 requires the file field to be last in the multipart form body.
    formData.append('file', file);
    await axios.post(uploadUrl, formData, {
      timeout: 60000,
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) {
          onProgress(Math.round((evt.loaded * 100) / evt.total));
        }
      },
    });
    return;
  }

  await axios.put(uploadUrl, file, {
    timeout: 60000,
    headers: { 'Content-Type': file.type || 'application/octet-stream' },
    onUploadProgress: (evt) => {
      if (onProgress && evt.total) {
        onProgress(Math.round((evt.loaded * 100) / evt.total));
      }
    },
  });
};

// Step 2 of upload: tell the backend the file landed, so it creates the
// EvidenceItem row and runs the auto-link logic across matching audits.
export const confirmEvidenceUpload = async (evidenceItemId, payload) => {
  const { data } = await axiosClient.post(
    `/evidence-files/confirm/${evidenceItemId}`,
    payload
  );
  return data; // { evidence, linked_audit_control_ids }
};

// The company's full evidence library — used for the "you already have
// this evidence, reuse it?" picker.
export const getCompanyEvidence = async (companyId) => {
  const { data } = await axiosClient.get(`/evidence-files/company/${companyId}`);
  return data;
};

// Evidence currently linked to one audit control.
export const getEvidenceForAuditControl = async (auditControlId) => {
  const { data } = await axiosClient.get(`/evidence-files/audit-control/${auditControlId}`);
  return data;
};

// Get a temporary presigned download URL from MinIO for preview/download.
export const getEvidenceDownloadUrl = async (evidenceItemId) => {
  const { data } = await axiosClient.get(`/evidence-files/presign-download/${evidenceItemId}`);
  return data; // { download_url, file_name, mime_type, file_size }
};

// Manually attach an existing evidence item to a control (the "reuse"
// action, when the auto-linker didn't already cover it).
export const linkEvidenceToControl = async (auditControlId, evidenceItemId, linkedByUser) => {
  const { data } = await axiosClient.post('/evidence-files/link', {
    audit_control_id: auditControlId,
    evidence_item_id: evidenceItemId,
    linked_by_user: linkedByUser,
  });
  return data;
};

export const unlinkEvidence = async (auditControlEvidenceId) => {
  const { data } = await axiosClient.delete(`/evidence-files/link/${auditControlEvidenceId}`);
  return data;
};

export const deleteEvidenceItem = async (evidenceItemId) => {
  const { data } = await axiosClient.delete(`/evidence-files/${evidenceItemId}`);
  return data;
};

// Full flow, composed: presign -> upload bytes -> confirm.
// Returns the same shape as confirmEvidenceUpload's response.
export const uploadEvidenceFile = async ({
  file, companyId, uploadedBy, auditControlId, onProgress,
}) => runTrackedWrite('Uploading evidence…', async () => {
  const {
    upload_url,
    storage_key,
    evidence_item_id,
    upload_method,
    upload_fields,
  } = await getPresignedUploadUrl(
    companyId, file.name, file.type, file.size
  );

  await uploadFileToStorage(upload_url, file, onProgress, upload_method, upload_fields);

  return confirmEvidenceUpload(evidence_item_id, {
    file_name: file.name,
    storage_key,
    file_size: file.size,
    mime_type: file.type,
    uploaded_by: uploadedBy,
    company_id: companyId,
    audit_control_id: auditControlId || null,
  });
});

// ─── Report Download ──────────────────────────────────────────────

export const getAuditReports = async (frameworkId) => {
  const { data } = await axiosClient.get(`/api/reports/list/${frameworkId}`);
  return data;
};

export const downloadAuditReport = async (frameworkId) => {
  try {
    const response = await axiosClient.get(`/api/reports/download/${frameworkId}`, {
      responseType: 'blob',
    });

    const disposition = response.headers['content-disposition'] || '';
    const match = disposition.match(/filename="?([^";]+)"?/i);
    const fileName = match ? match[1] : 'CSCRF_Final_Report.docx';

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
  getCompanyById,
  getCompanyAuditFrameworks,
  getAuditControlsByFramework,
  getPresignedUploadUrl,
  uploadFileToStorage,
  confirmEvidenceUpload,
  getCompanyEvidence,
  getEvidenceForAuditControl,
  getEvidenceDownloadUrl,
  linkEvidenceToControl,
  unlinkEvidence,
  deleteEvidenceItem,
  uploadEvidenceFile,
  getAuditReports,
  downloadAuditReport,
};

export default api;
