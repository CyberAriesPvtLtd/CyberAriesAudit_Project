// CyberAries Audit — Auditor Portal API Service (Frontend Demo Mode)
// Runs completely locally using demoStore.js with zero backend dependency.
// Note: Frontend demo authentication is for demonstration purposes only.

import { runTrackedWrite } from './writeGuard';
import {
  DEMO_ACCOUNTS,
  demoLogin,
  demoChangePassword,
  demoGetControls,
  demoGetAuditFrameworks,
  demoGetAuditFrameworkById,
  demoGetCompanies,
  demoGetAuditControls,
  demoGetAuditControlById,
  demoUpdateAuditControl,
  demoGetAuditControlsByFramework,
  demoEvaluateAuditControl,
  demoAiSynthesizeControl,
  demoGetEvidenceByCompany,
  demoGetEvidenceForAuditControl,
  demoGetEvidenceBatch,
  demoGetEvidenceDownloadUrl,
  demoUpdateEvidenceNotes,
  demoUpdateClientFeedback,
  demoUpdateEvidenceStatus,
  demoGenerateAuditReport,
  demoGetAuditReports,
  demoGetReportSummary,
  demoUpdateAuditReportStatus,
  demoDeleteAuditReport,
  demoGetReportPreview,
  demoDownloadAuditReport,
  resetDemoDb,
} from '../data/demoStore';

export { DEMO_ACCOUNTS, resetDemoDb };

// ─── Authentication Endpoints ─────────────────────────────────────

export const login = async (username, password) => {
  return demoLogin(username, password, 'auditor');
};

export const changePassword = async (userId, current_password, new_password) => {
  return runTrackedWrite('Updating password…', () =>
    demoChangePassword(userId, current_password, new_password)
  );
};

// ─── Master Controls Endpoints ──────────────────────────────────────

export const getControls = async () => {
  return demoGetControls();
};

// ─── Auditor Dashboard / Assigned Audits ────────────────────────────

export const getAuditFrameworks = async () => {
  return demoGetAuditFrameworks();
};

export const getAuditFrameworkById = async (frameworkId) => {
  return demoGetAuditFrameworkById(frameworkId);
};

export const getCompanies = async () => {
  return demoGetCompanies();
};

export const getAuditControls = async () => {
  return demoGetAuditControls();
};

// ─── Evidence Review ────────────────────────────────────────────────

export const getEvidenceByCompany = async (companyId) => {
  return demoGetEvidenceByCompany(companyId);
};

export const getEvidenceForAuditControl = async (auditControlId) => {
  return demoGetEvidenceForAuditControl(auditControlId);
};

export const getEvidenceBatch = async (auditControlIds) => {
  return demoGetEvidenceBatch(auditControlIds);
};

export const getEvidenceDownloadUrl = async (evidenceItemId) => {
  return demoGetEvidenceDownloadUrl(evidenceItemId);
};

export const updateEvidenceNotes = async (evidenceItemId, auditor_notes) => {
  return runTrackedWrite('Saving auditor notes…', () =>
    demoUpdateEvidenceNotes(evidenceItemId, auditor_notes)
  );
};

export const updateClientFeedback = async (evidenceItemId, client_feedback) => {
  return runTrackedWrite('Saving client feedback…', () =>
    demoUpdateClientFeedback(evidenceItemId, client_feedback)
  );
};

export const updateEvidenceStatus = async (evidenceItemId, status, userId, client_feedback = null) => {
  return runTrackedWrite('Updating evidence status…', () =>
    demoUpdateEvidenceStatus(evidenceItemId, status, userId, client_feedback)
  );
};

// ─── Audit Control Endpoints ────────────────────────────────────────

export const getAuditControlById = async (auditControlId) => {
  return demoGetAuditControlById(auditControlId);
};

export const updateAuditControl = async (id, updates) => {
  return runTrackedWrite('Updating audit control…', () =>
    demoUpdateAuditControl(id, updates)
  );
};

export const getAuditControlsByFramework = async (frameworkId) => {
  return demoGetAuditControlsByFramework(frameworkId);
};

export const evaluateAuditControl = async (auditControlId, evaluationData) => {
  return runTrackedWrite('Saving control evaluation…', () =>
    demoEvaluateAuditControl(auditControlId, evaluationData)
  );
};

export const aiSynthesizeControl = async (auditControlId, payload = {}) => {
  return runTrackedWrite('Generating observation draft…', () =>
    demoAiSynthesizeControl(auditControlId, payload)
  );
};

// ─── Report Generation & Download ─────────────────────────────────

export const generateAuditReport = async (frameworkId) => {
  return runTrackedWrite('Compiling draft report…', () =>
    demoGenerateAuditReport(frameworkId, 'Vikram Deshmukh')
  );
};

export const getAuditReports = async (frameworkId) => {
  return demoGetAuditReports(frameworkId);
};

export const getReportSummary = async (frameworkId) => {
  return demoGetReportSummary(frameworkId);
};

export const updateAuditReportStatus = async (frameworkId, reportId, status) => {
  return runTrackedWrite('Updating report status…', () =>
    demoUpdateAuditReportStatus(frameworkId, reportId, status)
  );
};

export const deleteAuditReport = async (frameworkId, reportId) => {
  return runTrackedWrite('Deleting report…', () =>
    demoDeleteAuditReport(frameworkId, reportId)
  );
};

export const getReportPreview = async (frameworkId) => {
  return demoGetReportPreview(frameworkId);
};

export const downloadAuditReport = async (frameworkId) => {
  return demoDownloadAuditReport(frameworkId);
};

const api = {
  login,
  changePassword,
  getControls,
  getAuditFrameworks,
  getAuditFrameworkById,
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
