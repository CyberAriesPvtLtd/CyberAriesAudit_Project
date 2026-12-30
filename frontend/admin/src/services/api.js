// CyberAries Audit — Admin Console API Service (Frontend Demo Mode)
// Runs completely locally using demoStore.js with zero backend dependency.
// Note: Frontend demo authentication is for demonstration purposes only.

import { runTrackedWrite } from './writeGuard';
import {
  DEMO_ACCOUNTS,
  demoTestConnection,
  demoLogin,
  demoChangePassword,
  demoGetCompanies,
  demoGetCompanyById,
  demoCreateCompany,
  demoUpdateCompany,
  demoDeleteCompany,
  demoGetUsers,
  demoGetUserById,
  demoCreateUser,
  demoUpdateUser,
  demoReassignUserCompany,
  demoDeleteUser,
  demoGetControls,
  demoCreateControl,
  demoUploadControlsExcel,
  demoGetAuditFrameworks,
  demoGetAuditFrameworkById,
  demoCreateAuditFramework,
  demoUpdateAuditFramework,
  demoDeleteAuditFramework,
  demoGetAuditControlsByFramework,
  demoUpdateAuditControl,
  demoGetAuditReports,
  demoGetReportSummary,
  demoGenerateAuditReport,
  demoUpdateAuditReportStatus,
  demoDeleteAuditReport,
  demoGetReportPreview,
  demoDownloadAuditReport,
  resetDemoDb,
} from '../data/demoStore';

export { DEMO_ACCOUNTS, resetDemoDb };

// ─── Health Check ───────────────────────────────────────────────

export const testDbConnection = async () => {
  return demoTestConnection();
};

// ─── Authentication Endpoints ─────────────────────────────────────

export const login = async (username, password) => {
  return demoLogin(username, password, 'admin');
};

export const changePassword = async (userId, current_password, new_password) => {
  return runTrackedWrite('Updating password…', () =>
    demoChangePassword(userId, current_password, new_password)
  );
};

// ─── Company Endpoints ──────────────────────────────────────────

export const getCompanies = async () => {
  return demoGetCompanies();
};

export const getCompanyById = async (id) => {
  return demoGetCompanyById(id);
};

export const createCompany = async (payload) => {
  return runTrackedWrite('Adding company…', () => demoCreateCompany(payload));
};

export const updateCompany = async (id, payload) => {
  return runTrackedWrite('Updating company…', () => demoUpdateCompany(id, payload));
};

export const deleteCompany = async (id) => {
  return runTrackedWrite('Deleting company…', () => demoDeleteCompany(id));
};

// ─── User Endpoints (Clients & Auditors) ────────────────────────

export const getUsers = async () => {
  return demoGetUsers();
};

export const getUserById = async (id) => {
  return demoGetUserById(id);
};

export const createUser = async (payload) => {
  return runTrackedWrite('Creating user account…', () => demoCreateUser(payload));
};

export const updateUser = async (id, updates) => {
  return runTrackedWrite('Updating user account…', () => demoUpdateUser(id, updates));
};

export const reassignUserCompany = async (userId, companyId) => {
  return runTrackedWrite('Reassigning company…', () => demoReassignUserCompany(userId, companyId));
};

export const deleteUser = async (id) => {
  return runTrackedWrite('Deleting user account…', () => demoDeleteUser(id));
};

// ─── Controls Endpoints ───────────────────────────────────────────

export const getControls = async () => {
  return demoGetControls();
};

export const createControl = async (controlData) => {
  return runTrackedWrite('Adding control…', () => demoCreateControl(controlData));
};

export const uploadControlsExcel = async (file) => {
  return runTrackedWrite('Validating framework Excel…', () => demoUploadControlsExcel(file));
};

// ─── Audit Framework Endpoints ────────────────────────────────────

export const getAuditFrameworks = async () => {
  return demoGetAuditFrameworks();
};

export const getAuditFrameworkById = async (id) => {
  return demoGetAuditFrameworkById(id);
};

export const createAuditFramework = async (frameworkData) => {
  return runTrackedWrite('Creating audit…', () => demoCreateAuditFramework(frameworkData));
};

export const updateAuditFramework = async (id, updates) => {
  return runTrackedWrite('Updating audit…', () => demoUpdateAuditFramework(id, updates));
};

export const deleteAuditFramework = async (id) => {
  return runTrackedWrite('Deleting audit…', () => demoDeleteAuditFramework(id));
};

// ─── Audit Control Endpoints ──────────────────────────────────────

export const getAuditControlsByFramework = async (frameworkId) => {
  return demoGetAuditControlsByFramework(frameworkId);
};

export const updateAuditControl = async (id, updates) => {
  return runTrackedWrite('Updating audit control…', () => demoUpdateAuditControl(id, updates));
};

// ─── Report Endpoints ─────────────────────────────────────────────

export const getAuditReports = async (frameworkId) => {
  return demoGetAuditReports(frameworkId);
};

export const getReportSummary = async (frameworkId) => {
  return demoGetReportSummary(frameworkId);
};

export const generateAuditReport = async (frameworkId) => {
  return runTrackedWrite('Compiling draft report…', () =>
    demoGenerateAuditReport(frameworkId, 'Arjun Sharma')
  );
};

export const updateAuditReportStatus = async (frameworkId, reportId, status) => {
  return runTrackedWrite('Updating report release status…', () =>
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
  testDbConnection,
  getCompanies,
  getCompanyById,
  createCompany,
  updateCompany,
  deleteCompany,
  getUsers,
  getUserById,
  createUser,
  updateUser,
  reassignUserCompany,
  deleteUser,
  login,
  changePassword,
  getControls,
  createControl,
  uploadControlsExcel,
  getAuditFrameworks,
  getAuditFrameworkById,
  createAuditFramework,
  updateAuditFramework,
  deleteAuditFramework,
  getAuditControlsByFramework,
  updateAuditControl,
  getAuditReports,
  getReportSummary,
  generateAuditReport,
  updateAuditReportStatus,
  deleteAuditReport,
  getReportPreview,
  downloadAuditReport,
};

export default api;
