import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);



export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Monorepo states
  const [assignedClients, setAssignedClients] = useState([]);
  const [clientAuditsMappingState, setClientAuditsMapping] = useState({});
  const [selectedClient, setSelectedClient] = useState("");
  const [selectedAudit, setSelectedAudit] = useState("");
  const [auditsData, setAuditsData] = useState({});
  const [auditReports, setAuditReports] = useState(() => {
    try {
      const saved = localStorage.getItem('cyberaries_audit_reports');
      return saved ? JSON.parse(saved) : {};
    } catch (e) {
      return {};
    }
  });

  // Listen for global auditor session expiration
  useEffect(() => {
    const handleExpired = () => {
      setUser(null);
      setAssignedClients([]);
      setClientAuditsMapping({});
      setSelectedClient('');
      setSelectedAudit('');
      setAuditsData({});
      localStorage.removeItem('auditor_audits_data');
    };
    window.addEventListener('auditor_session_expired', handleExpired);
    return () => window.removeEventListener('auditor_session_expired', handleExpired);
  }, []);

  useEffect(() => {
    const loadRealData = async () => {
      if (!user) return;
      try {
        const companiesList = await api.getCompanies();
        const frameworksList = await api.getAuditFrameworks();
        const controlsList = await api.getAuditControls();

        const isAuditorOrAdmin = user.role === 'admin';
        const myFrameworkIds = new Set();
        frameworksList.forEach(fw => {
          const isFwAssigned = (fw.assigned_auditors || []).includes(user.id);
          if (isFwAssigned || isAuditorOrAdmin) {
            myFrameworkIds.add(fw.id);
          }
        });
        controlsList.forEach(ctrl => {
          if (ctrl.assigned_to === user.id || isAuditorOrAdmin) {
            myFrameworkIds.add(ctrl.framework_id);
          }
        });

        const newAssignedClients = new Set();
        const newClientAuditsMapping = {};
        const newAuditsData = {};

        const companyMap = {};
        companiesList.forEach(c => { companyMap[c.id] = c.company_name; });

        if (user.company_id && companyMap[user.company_id]) {
          const directCompanyName = companyMap[user.company_id];
          newAssignedClients.add(directCompanyName);
          if (!newClientAuditsMapping[directCompanyName]) {
            newClientAuditsMapping[directCompanyName] = [];
          }
        }

        for (const fw of frameworksList) {
          if (!myFrameworkIds.has(fw.id)) continue;

          const cid = fw.companyID || fw.company_id;
          const companyName = companyMap[cid] || cid;
          const auditName = fw.audit_name || fw.auditName;

          newAssignedClients.add(companyName);

          if (!newClientAuditsMapping[companyName]) {
            newClientAuditsMapping[companyName] = [];
          }
          if (!newClientAuditsMapping[companyName].includes(auditName)) {
            newClientAuditsMapping[companyName].push(auditName);
          }

          if (!newAuditsData[companyName]) {
            newAuditsData[companyName] = {};
          }

          const fwControls = controlsList.filter(c => c.framework_id === fw.id);
          const isFwAssigned = (fw.assigned_auditors || []).includes(user.id);
          const assignedControls = fwControls.filter(c =>
            c.assigned_to === user.id ||
            isAuditorOrAdmin ||
            (!c.assigned_to && isFwAssigned) ||
            (!c.assigned_to && (fw.assigned_auditors || []).length === 0)
          );

          // Stable canonical sorting: guarantees controls never jump on status update, file upload, or evaluation
          assignedControls.sort((a, b) => {
            const timeA = new Date(a.control?.created_at || a.created_at || 0).getTime();
            const timeB = new Date(b.control?.created_at || b.created_at || 0).getTime();
            if (timeA !== timeB) return timeA - timeB;
            const codeA = String(a.control?.control_id || a.control_id || a.id);
            const codeB = String(b.control?.control_id || b.control_id || b.id);
            return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
          });

          let pending = 0;
          let completed = 0;
          let aiReview = 0;

          assignedControls.forEach(c => {
             if (c.status === "Pending Review") pending++;
             else if (c.status === "Completed" || c.status === "Approved") completed++;
             else if (c.status === "Under AI Analysis") aiReview++;
          });

          let mappedEvidence = [];
          const assignedControlIds = assignedControls.map(c => c.id);
          
          if (assignedControlIds.length > 0) {
            try {
              const batchEvidence = await api.getEvidenceBatch(assignedControlIds);
              for (const link of batchEvidence) {
                const ev = link.evidence_item;
                const ac = assignedControls.find(c => c.id === link.audit_control_id);
                if (ev && ac) {
                  mappedEvidence.push({
                    id: ev.id,
                    fileName: ev.file_name,
                    client: ev.user?.name || companyName,
                    controlId: (ac.control?.framework_rules && ac.control.framework_rules.length > 0) ? ac.control.framework_rules.join(', ') : (ac.control?.control_id || ac.control_id),
                    controlDesc: ac.control?.control_desc || 'No description available',
                    date: new Date(ev.created_at).toLocaleDateString(),
                    status: ev.status,
                    auditor_notes: ev.auditor_notes || '',
                    reviewed_by: ev.reviewed_by || null,
                    reviewed_at: ev.reviewed_at ? new Date(ev.reviewed_at).toLocaleDateString() : null,
                  });
                }
              }
            } catch (err) {
              console.error("Failed to fetch batch evidence", err);
            }
          }

          newAuditsData[companyName][auditName] = {
            framework_id: fw.id,
            company_id: cid,
            status: fw.status || 'Pending',
            controls: assignedControls,
            stats: {
              assigned: assignedControls.length,
              pending,
              completed,
              aiReview
            },
            evidence: mappedEvidence,
            findings: [],
            reports: (auditReports && auditReports[fw.id]) ? auditReports[fw.id] : [],
            progress: {
              score: assignedControls.length ? Math.round((completed / assignedControls.length) * 100) : 0,
              completed: completed,
              total: assignedControls.length
            }
          };
        }

        const assignedArray = Array.from(newAssignedClients);
        setAssignedClients(assignedArray);
        setClientAuditsMapping(newClientAuditsMapping);
        setAuditsData(newAuditsData);

        if (assignedArray.length > 0) {
          const firstClient = assignedArray[0];
          setSelectedClient(firstClient);
          if (newClientAuditsMapping[firstClient] && newClientAuditsMapping[firstClient].length > 0) {
            setSelectedAudit(newClientAuditsMapping[firstClient][0]);
          }
        } else {
          setSelectedClient("");
          setSelectedAudit("");
        }

      } catch (err) {
        console.warn("[CyberAries] Auditor data loading from backend:", err.message);
        setAssignedClients([]);
        setClientAuditsMapping({});
        setAuditsData({});
        setSelectedClient("");
        setSelectedAudit("");
      }
    };

    loadRealData();
  }, [user]);

  useEffect(() => {
    // Check for existing session in localStorage on mount
    const storedUser = localStorage.getItem('cyberaries_user');
    const storedToken = localStorage.getItem('cyberaries_token');
    if (storedUser && storedToken && storedToken.split('.').length === 3) {
      try {
        const parsed = JSON.parse(storedUser);
        const role = (parsed?.role || '').toLowerCase();
        if (role === 'auditor' || role === 'admin') {
          setUser(parsed);
        } else {
          localStorage.removeItem('cyberaries_user');
          localStorage.removeItem('cyberaries_token');
        }
      } catch (e) {
        localStorage.removeItem('cyberaries_user');
        localStorage.removeItem('cyberaries_token');
      }
    } else {
      localStorage.removeItem('cyberaries_user');
      localStorage.removeItem('cyberaries_token');
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    localStorage.setItem('auditor_audits_data', JSON.stringify(auditsData));
  }, [auditsData]);

  const switchClient = (clientName) => {
    if (assignedClients.includes(clientName)) {
      setSelectedClient(clientName);
      // Auto select first audit of new client
      const clientAudits = clientAuditsMappingState[clientName] || [];
      if (clientAudits.length > 0) {
        setSelectedAudit(clientAudits[0]);
      }
    }
  };

  const switchAudit = (auditName) => {
    const clientAudits = clientAuditsMappingState[selectedClient] || [];
    if (clientAudits.includes(auditName)) {
      setSelectedAudit(auditName);
    }
  };

  const updateEvidenceStatus = async (evidenceId, newStatus, clientFeedback = null) => {
    await api.updateEvidenceStatus(evidenceId, newStatus, user?.id, clientFeedback);

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit] || {};
      const list = auditData.evidence || [];

      const updatedList = list.map(ev => {
        if (ev.id === evidenceId) {
          return {
            ...ev,
            status: newStatus,
            ...(clientFeedback !== null ? { client_feedback: clientFeedback } : {})
          };
        }
        return ev;
      });

      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            evidence: updatedList
          }
        }
      };
    });
  };

  const updateEvidenceNotes = async (evidenceId, notes) => {
    await api.updateEvidenceNotes(evidenceId, notes);

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit] || {};
      const list = auditData.evidence || [];

      const updatedList = list.map(ev => {
        if (ev.id === evidenceId) {
          return { ...ev, auditor_notes: notes };
        }
        return ev;
      });

      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            evidence: updatedList
          }
        }
      };
    });
  };

  const updateClientFeedback = async (evidenceId, feedback) => {
    await api.updateClientFeedback(evidenceId, feedback);

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit] || {};
      const list = auditData.evidence || [];

      const updatedList = list.map(ev => {
        if (ev.id === evidenceId) {
          return { ...ev, client_feedback: feedback };
        }
        return ev;
      });

      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            evidence: updatedList
          }
        }
      };
    });
  };

  const login = async (email, password) => {
    setIsLoading(true);
    try {
      const response = await api.login(email, password);
      const role = (response.user?.role || '').toLowerCase();
      if (role !== 'auditor' && role !== 'admin') {
        setIsLoading(false);
        return { success: false, error: 'Access denied. Auditor or Administrator role required.' };
      }

      const userData = {
        id: response.user.id,
        email: response.user.email,
        name: response.user.name,
        username: response.user.username,
        role: response.user.role,
        company_id: response.user.company_id,
        token: response.access_token,
      };

      localStorage.setItem('cyberaries_user', JSON.stringify(userData));
      localStorage.setItem('cyberaries_token', response.access_token);
      setUser(userData);
      setIsLoading(false);

      return { success: true };
    } catch (err) {
      setIsLoading(false);
      console.error('[CyberAries] Auditor login failed:', err.response?.data?.detail || err.message);
      return { success: false, error: err.response?.data?.detail || 'Invalid credentials or server unreachable' };
    }
  };

  const logout = () => {
    localStorage.removeItem('cyberaries_user');
    localStorage.removeItem('cyberaries_token');
    localStorage.removeItem('auditor_audits_data');
    setUser(null);
    setAssignedClients([]);
    setClientAuditsMapping({});
    setSelectedClient('');
    setSelectedAudit('');
    setAuditsData({});
  };

  const saveControlEvaluation = async (controlId, evaluationData, isSubmitted = false) => {
    const auditorId = user?.id;
    const storageKey = auditorId ? `auditor_eval_${auditorId}_${controlId}` : null;
    const payload = {
      ...evaluationData,
      controlId,
      auditorId,
      auditorName: user?.name || 'Auditor',
      isSubmitted,
      isDraft: !isSubmitted,
      updatedAt: new Date().toISOString(),
    };

    // 1. Persist draft snapshot to localStorage when user id is available
    if (storageKey && auditorId) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(payload));
        const regKey = `auditor_evaluations_store_${auditorId}`;
        const existingReg = JSON.parse(localStorage.getItem(regKey) || '{}');
        existingReg[controlId] = payload;
        localStorage.setItem(regKey, JSON.stringify(existingReg));
      } catch (e) {
        console.error("Failed to save evaluation to localStorage", e);
      }
    }

    // 2. Persist to backend
    const idToUpdate = evaluationData.auditControlId || controlId;
    let syncedFrameworkStatus = null;
    if (idToUpdate) {
      const backendPayload = {
        compliance_status: evaluationData.complianceStatus || null,
        risk_rating: evaluationData.riskRating || null,
        similar_issue: evaluationData.similarIssue === 'Yes' ? true : (evaluationData.similarIssue === 'No' ? false : null),
        root_cause_analysis: evaluationData.rootCause || null,
        impact_analysis: evaluationData.impactAnalysis || null,
        recommendation: evaluationData.recommendations || null,
        remediation_days: evaluationData.remediationDays ? Number(evaluationData.remediationDays) : null,
        management_response: evaluationData.managementResponse || null,
        auditor_notes: evaluationData.auditorNotes || null,
      };
      let syncedFrameworkStatus = null;
      let updatedControlFromApi = null;
      if (api.evaluateAuditControl) {
        updatedControlFromApi = await api.evaluateAuditControl(idToUpdate, backendPayload);
        const fwId = auditsData[selectedClient]?.[selectedAudit]?.framework_id;
        if (fwId && api.getAuditFrameworkById) {
          const refreshedFw = await api.getAuditFrameworkById(fwId).catch(() => null);
          if (refreshedFw?.status) syncedFrameworkStatus = refreshedFw.status;
        }
      } else if (api.updateAuditControl) {
        updatedControlFromApi = await api.updateAuditControl(idToUpdate, {
          status: isSubmitted ? (evaluationData.complianceStatus || 'Completed') : 'In Progress',
          evaluation: payload
        });
      }

      // 3. Update active audit controls & stats in real-time using backend truth
      setAuditsData(prev => {
        const clientData = prev[selectedClient] || {};
        const auditData = clientData[selectedAudit] || {};
        const controls = auditData.controls || [];
        const targetId = updatedControlFromApi?.id || evaluationData.auditControlId || controlId;

        const updatedControls = controls.map(c => {
          if (
            String(c.id) === String(targetId) ||
            String(c.control_id) === String(controlId) ||
            String(c.control?.id) === String(controlId) ||
            String(c.control?.control_id) === String(controlId)
          ) {
            return {
              ...c,
              compliance_status: updatedControlFromApi?.compliance_status ?? (evaluationData.complianceStatus || c.compliance_status),
              risk_rating: updatedControlFromApi?.risk_rating ?? (evaluationData.riskRating || c.risk_rating),
              status: updatedControlFromApi?.status || (evaluationData.complianceStatus ? 'Completed' : (isSubmitted ? 'Completed' : 'In Progress')),
              evaluated_at: updatedControlFromApi?.evaluated_at ?? c.evaluated_at,
              similar_issue: evaluationData.similarIssue === 'Yes' ? true : (evaluationData.similarIssue === 'No' ? false : null),
              root_cause_analysis: evaluationData.rootCause || c.root_cause_analysis,
              impact_analysis: evaluationData.impactAnalysis || c.impact_analysis,
              recommendation: evaluationData.recommendations || c.recommendation,
              remediation_days: evaluationData.remediationDays ? Number(evaluationData.remediationDays) : c.remediation_days,
              management_response: evaluationData.managementResponse || c.management_response,
              auditor_notes: evaluationData.auditorNotes || c.auditor_notes,
            };
          }
          return c;
        });

        const total = updatedControls.length;
        const completedCount = updatedControls.filter(
          c => c.status === 'Completed' || c.status === 'Approved'
        ).length;
        return {
          ...prev,
          [selectedClient]: {
            ...clientData,
            [selectedAudit]: {
              ...auditData,
              status: syncedFrameworkStatus || auditData.status || 'Pending',
              controls: updatedControls,
              stats: {
                ...(auditData.stats || {}),
                assigned: total,
                completed: completedCount,
                pending: Math.max(0, total - completedCount)
              },
              progress: {
                score: total ? Math.round((completedCount / total) * 100) : 0,
                completed: completedCount,
                total
              }
            }
          }
        };
      });
    }

    return payload;
  };

  const getControlEvaluation = (controlId) => {
    const auditorId = user?.id;
    if (!auditorId) return null;
    const storageKey = `auditor_eval_${auditorId}_${controlId}`;
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.error("Failed to load evaluation from localStorage", e);
    }
    return null;
  };

  // Report persistence helpers
  const saveAuditReport = (frameworkId, report) => {
    if (!frameworkId || !report) return;
    setAuditReports(prev => {
      const existing = prev[frameworkId] || [];
      const filtered = existing.filter(r => r.id !== report.id);
      const updated = [report, ...filtered];
      const nextState = { ...prev, [frameworkId]: updated };
      try {
        localStorage.setItem('cyberaries_audit_reports', JSON.stringify(nextState));
      } catch (e) {
        console.error('Failed to save audit reports to localStorage', e);
      }
      return nextState;
    });

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit];
      if (!auditData) return prev;
      const currentReports = auditData.reports || [];
      const updatedReports = [report, ...currentReports.filter(r => r.id !== report.id)];
      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            reports: updatedReports,
          }
        }
      };
    });
  };

  const updateAuditReportStatus = (frameworkId, reportId, status) => {
    if (!frameworkId || !reportId) return;
    setAuditReports(prev => {
      const existing = prev[frameworkId] || [];
      const updated = existing.map(r => r.id === reportId ? { ...r, status } : r);
      const nextState = { ...prev, [frameworkId]: updated };
      try {
        localStorage.setItem('cyberaries_audit_reports', JSON.stringify(nextState));
      } catch (e) {
        console.error('Failed to update audit report in localStorage', e);
      }
      return nextState;
    });

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit];
      if (!auditData) return prev;
      const currentReports = auditData.reports || [];
      const updatedReports = currentReports.map(r => r.id === reportId ? { ...r, status } : r);
      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            reports: updatedReports,
          }
        }
      };
    });

    api.updateAuditReportStatus(frameworkId, reportId, status)
      .then((res) => {
        if (res?.framework_status) {
          setAuditsData(prev => {
            const next = { ...prev };
            for (const clientKey of Object.keys(next)) {
              const clientAudits = { ...(next[clientKey] || {}) };
              let changed = false;
              for (const auditKey of Object.keys(clientAudits)) {
                if (clientAudits[auditKey]?.framework_id === frameworkId) {
                  clientAudits[auditKey] = {
                    ...clientAudits[auditKey],
                    status: res.framework_status,
                  };
                  changed = true;
                }
              }
              if (changed) next[clientKey] = clientAudits;
            }
            return next;
          });
        }
      })
      .catch(e => console.warn(e));
  };

  const deleteAuditReport = (frameworkId, reportId) => {
    if (!frameworkId || !reportId) return;
    setAuditReports(prev => {
      const existing = prev[frameworkId] || [];
      const updated = existing.filter(r => r.id !== reportId);
      const nextState = { ...prev, [frameworkId]: updated };
      try {
        localStorage.setItem('cyberaries_audit_reports', JSON.stringify(nextState));
      } catch (e) {
        console.error('Failed to delete audit report from localStorage', e);
      }
      return nextState;
    });

    setAuditsData(prev => {
      const clientData = prev[selectedClient] || {};
      const auditData = clientData[selectedAudit];
      if (!auditData) return prev;
      const currentReports = auditData.reports || [];
      const updatedReports = currentReports.filter(r => r.id !== reportId);
      return {
        ...prev,
        [selectedClient]: {
          ...clientData,
          [selectedAudit]: {
            ...auditData,
            reports: updatedReports,
          }
        }
      };
    });

    api.deleteAuditReport(frameworkId, reportId)
      .then((res) => {
        if (res?.framework_status) {
          setAuditsData(prev => {
            const next = { ...prev };
            for (const clientKey of Object.keys(next)) {
              const clientAudits = { ...(next[clientKey] || {}) };
              let changed = false;
              for (const auditKey of Object.keys(clientAudits)) {
                if (clientAudits[auditKey]?.framework_id === frameworkId) {
                  clientAudits[auditKey] = {
                    ...clientAudits[auditKey],
                    status: res.framework_status,
                  };
                  changed = true;
                }
              }
              if (changed) next[clientKey] = clientAudits;
            }
            return next;
          });
        }
      })
      .catch(e => console.warn(e));
  };

  // Get active selected data
  const clientData = auditsData[selectedClient] || {};
  const rawAuditData = clientData[selectedAudit] || {
    framework_id: null,
    company_id: null,
    status: 'Pending',
    stats: { assigned: 0, pending: 0, completed: 0, aiReview: 0 },
    controls: [],
    evidence: [],
    findings: [],
    reports: [],
    progress: { score: 0, completed: 0, total: 0 }
  };
  const activeFwId = rawAuditData.framework_id;
  const activeAuditData = {
    ...rawAuditData,
    reports: (activeFwId && auditReports[activeFwId] && auditReports[activeFwId].length > 0)
      ? auditReports[activeFwId]
      : (rawAuditData.reports || [])
  };

  const value = {
    user,
    isAuthenticated: !!user,
    isLoading,
    assignedClients,
    clientAuditsMapping: clientAuditsMappingState,
    selectedClient,
    selectedAudit,
    activeAuditData,
    auditsData,
    switchClient,
    switchAudit,
    updateEvidenceStatus,
    updateEvidenceNotes,
    updateClientFeedback,
    saveControlEvaluation,
    getControlEvaluation,
    saveAuditReport,
    updateAuditReportStatus,
    deleteAuditReport,
    login,
    logout
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
