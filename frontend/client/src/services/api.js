// CyberAries Audit — Client Portal API Service (Frontend Demo Mode)
// Runs completely locally using demoStore.js with zero backend dependency.
// Note: Frontend demo authentication is for demonstration purposes only.

import { runTrackedWrite } from './writeGuard';
import {
  DEMO_ACCOUNTS,
  demoLogin,
  demoChangePassword,
  demoGetCompanyById,
  demoGetCompanyAuditFrameworks,
  demoGetAuditControlsByFramework,
  demoGetControls,
  demoGetEvidenceByCompany,
  demoGetEvidenceForAuditControl,
  demoGetEvidenceDownloadUrl,
  demoLinkEvidenceToControl,
  demoUnlinkEvidence,
  demoDeleteEvidenceItem,
  demoUploadEvidenceFile,
  demoGetAuditReports,
  demoDownloadAuditReport,
  resetDemoDb,
} from '../data/demoStore';

export { DEMO_ACCOUNTS, resetDemoDb };

// ─── Authentication Endpoints ─────────────────────────────────────

export const login = async (username, password) => {
  return demoLogin(username, password, 'client');
};

export const changePassword = async (userId, current_password, new_password) => {
  return runTrackedWrite('Updating password…', () =>
    demoChangePassword(userId, current_password, new_password)
  );
};

// ─── Company Endpoints ─────────────────────────────────────────────

export const getCompanyById = async (companyId) => {
  return demoGetCompanyById(companyId);
};

// ─── Audit Framework Endpoints ────────────────────────────────────

export const getCompanyAuditFrameworks = async (companyId) => {
  return demoGetCompanyAuditFrameworks(companyId);
};

// ─── Audit Control Endpoints ──────────────────────────────────────

export const getAuditControlsByFramework = async (frameworkId) => {
  return demoGetAuditControlsByFramework(frameworkId);
};

// ─── Master Controls Endpoints ──────────────────────────────────────

export const getControls = async () => {
  return demoGetControls();
};

// ─── Evidence Endpoints ────────────────────────────────────────────

export const getPresignedUploadUrl = async (_companyId, fileName, mimeType, fileSize) => {
  return {
    upload_url: 'demo://local',
    storage_key: `demo/${Date.now()}_${fileName}`,
    evidence_item_id: `EV-DEMO-${Date.now()}`,
    upload_method: 'DEMO',
    upload_fields: null,
    max_file_size_bytes: 50 * 1024 * 1024,
    mime_type: mimeType,
    file_size: fileSize,
  };
};

export const uploadFileToStorage = async (_uploadUrl, _file, onProgress) => {
  if (onProgress) onProgress(100);
};

export const confirmEvidenceUpload = async () => {
  return { evidence: null, linked_audit_control_ids: [] };
};

export const getCompanyEvidence = async (companyId) => {
  return demoGetEvidenceByCompany(companyId);
};

export const getEvidenceForAuditControl = async (auditControlId) => {
  return demoGetEvidenceForAuditControl(auditControlId);
};

export const getEvidenceDownloadUrl = async (evidenceItemId) => {
  return demoGetEvidenceDownloadUrl(evidenceItemId);
};

export const linkEvidenceToControl = async (auditControlId, evidenceItemId) => {
  return runTrackedWrite('Linking evidence…', () =>
    demoLinkEvidenceToControl(auditControlId, evidenceItemId)
  );
};

export const unlinkEvidence = async (auditControlEvidenceId) => {
  return runTrackedWrite('Removing evidence link…', () =>
    demoUnlinkEvidence(auditControlEvidenceId)
  );
};

export const deleteEvidenceItem = async (evidenceItemId) => {
  return runTrackedWrite('Removing evidence…', () =>
    demoDeleteEvidenceItem(evidenceItemId)
  );
};

export const uploadEvidenceFile = async ({
  file,
  companyId,
  uploadedBy,
  auditControlId,
  onProgress,
}) =>
  runTrackedWrite('Saving demo evidence…', () =>
    demoUploadEvidenceFile({ file, companyId, uploadedBy, auditControlId, onProgress })
  );

// ─── Report Download ──────────────────────────────────────────────

export const getAuditReports = async (frameworkId) => {
  return demoGetAuditReports(frameworkId);
};

export const downloadAuditReport = async (frameworkId) => {
  return demoDownloadAuditReport(frameworkId);
};

const api = {
  login,
  changePassword,
  getCompanyById,
  getCompanyAuditFrameworks,
  getAuditControlsByFramework,
  getControls,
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
