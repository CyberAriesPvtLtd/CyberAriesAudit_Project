import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api, { uploadEvidenceFile, deleteEvidenceItem as apiDeleteEvidenceItem } from '../services/api';

const ClientContext = createContext();

const formatBytesForContext = (bytes, decimals = 2) => {
  if (!bytes || bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + ' ' + sizes[i];
};

const defaultSettings = {
  timezone: 'UTC/GMT +5:30',
  dateFormat: 'YYYY-MM-DD',
  sessionTimeout: '60 minutes',
  alertsEnabled: true,
  weeklyDigest: false,
};

export const ClientProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('cc_user');
      const token = localStorage.getItem('cc_token');
      if (saved && token) {
        const parsed = JSON.parse(saved);
        if ((parsed?.role || '').toLowerCase() === 'client') {
          if (parsed.companyName) {
            parsed.companyName = parsed.companyName.replace(/\s*\(Demo\)\s*/gi, '').trim();
            localStorage.setItem('cc_user', JSON.stringify(parsed));
          }
          return parsed;
        }
      }
    } catch {
      /* ignore corrupt storage */
    }
    localStorage.removeItem('cc_user');
    localStorage.removeItem('cc_token');
    return null;
  });

  const [assignedAudits, setAssignedAudits] = useState([]);
  const [clientAudits, setClientAudits] = useState([]);
  const [currentAudit, setCurrentAudit] = useState(() => localStorage.getItem('cc_current_audit') || '');
  const [allControls, setAllControls] = useState({});
  const [auditControlMap, setAuditControlMap] = useState({});
  const [allFindings, setAllFindings] = useState({});
  const [activities, setActivities] = useState([]);

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('cc_settings');
      return saved ? JSON.parse(saved) : defaultSettings;
    } catch {
      return defaultSettings;
    }
  });

  const resetWorkspaceState = useCallback(() => {
    setAssignedAudits([]);
    setClientAudits([]);
    setCurrentAudit('');
    setAllControls({});
    setAuditControlMap({});
    setAllFindings({});
    setActivities([]);
    localStorage.removeItem('cc_current_audit');
    localStorage.removeItem('cc_all_controls');
    localStorage.removeItem('cc_all_findings');
    localStorage.removeItem('cc_activities');
  }, []);

  // Listen for global session expiration
  useEffect(() => {
    const handleExpired = () => {
      setCurrentUser(null);
      resetWorkspaceState();
    };
    window.addEventListener('cyberaries_session_expired', handleExpired);
    return () => window.removeEventListener('cyberaries_session_expired', handleExpired);
  }, [resetWorkspaceState]);

  // ─── Fetch real data from backend ─────────────────────────────
  const fetchClientData = useCallback(async () => {
    if (!currentUser?.companyId) return;

    try {
      if (!currentUser?.companyName && currentUser?.companyId) {
        try {
          const comp = await api.getCompanyById(currentUser.companyId);
          if (comp?.company_name) {
            setCurrentUser(prev => {
              if (!prev) return prev;
              const updated = {
                ...prev,
                companyName: comp.company_name,
                industry: comp.industry || null,
                registrationNo: comp.registration_no || null,
              };
              localStorage.setItem('cc_user', JSON.stringify(updated));
              return updated;
            });
          }
        } catch (compErr) {
          console.warn('[CyberAries] Could not fetch company name in fetchClientData:', compErr.message);
        }
      }

      // 1. Get the company's assigned audit frameworks
      const frameworks = await api.getCompanyAuditFrameworks(currentUser.companyId);
      if (!frameworks || frameworks.length === 0) {
        setAssignedAudits([]);
        setClientAudits([]);
        setAllControls({});
        setAllFindings({});
        return;
      }

      const sortedFrameworks = [...frameworks].sort((a, b) => {
        if (a.created_at && b.created_at) {
          return new Date(b.created_at) - new Date(a.created_at);
        }
        return String(b.id).localeCompare(String(a.id));
      });
      const auditNames = sortedFrameworks.map(f => f.audit_name || `${f.audit_type} Assessment`);
      setAssignedAudits(auditNames);
      setClientAudits(sortedFrameworks);

      setCurrentAudit(prev => (prev && auditNames.includes(prev) ? prev : auditNames[0]));

      // 2. For each framework, fetch its AuditControls (with nested Controls & Evidence)
      const controlsByAudit = {};
      const findingsByAudit = {};
      const acMap = {};

      for (const fw of frameworks) {
        const auditName = fw.audit_name || `${fw.audit_type} Assessment`;
        try {
          const auditControls = await api.getAuditControlsByFramework(fw.id);

          const controlsWithEvidence = await Promise.all(
            (auditControls || []).map(async (ac) => {
              const ctrl = ac.control || {};
              const rules = ctrl.framework_rules || [];
              const primaryDocs = ctrl.primary_evidence || [];
              const secondaryDocs = ctrl.secondary_evidence || [];

              let evidenceFiles = [];
              try {
                const linkedEvidence = await api.getEvidenceForAuditControl(ac.id);
                if (linkedEvidence && linkedEvidence.length > 0) {
                  evidenceFiles = linkedEvidence.map(link => {
                    const item = link.evidence_item;
                    if (!item) return null;
                    return {
                      name: item.file_name,
                      size: item.file_size ? formatBytesForContext(item.file_size) : '—',
                      date: item.created_at ? new Date(item.created_at).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                      type: item.file_name.split('.').pop().toUpperCase(),
                      uploadedBy: item.uploaded_by || 'Client',
                      status: item.status || 'Pending Review',
                      auditorNotes: item.auditor_notes || '',
                      clientFeedback: item.client_feedback || (item.status === 'Rejected' ? (item.auditor_notes || '') : ''),
                      evidenceItemId: item.id,
                      linkId: link.id,
                    };
                  }).filter(Boolean);
                }
              } catch {
                // Evidence fetch failed — continue without evidence data
              }

              const hasRejectedEvidence = evidenceFiles.some(f => f.status === 'Rejected');
              const derivedClientStatus =
                ac.status === 'Completed'
                  ? 'Completed'
                  : hasRejectedEvidence
                    ? 'Action Required'
                    : evidenceFiles.length > 0
                      ? 'In Progress'
                      : (!ac.status || ac.status === 'Pending' || ac.status === 'Pending Review')
                        ? 'Action Required'
                        : ac.status;

              return {
                id: ac.id,
                framework_id: ac.framework_id || fw.id,
                frameworkId: ac.framework_id || fw.id,
                name: ctrl.control_desc || 'Untitled Control',
                reportDesc: ctrl.report_desc || '',
                domain: ctrl.control_domain || '',
                standard: rules.join(', ') || ctrl.control_id || '',
                status: derivedClientStatus,
                complianceStatus: ac.compliance_status || null,
                riskRating: ac.risk_rating || null,
                auditorNotes: ac.auditor_notes || ac.ai_notes || '',
                rootCauseAnalysis: ac.root_cause_analysis || '',
                impactAnalysis: ac.impact_analysis || '',
                recommendation: ac.recommendation || '',
                remediationDays: ac.remediation_days || null,
                managementResponse: ac.management_response || '',
                evaluatedAt: ac.evaluated_at || null,
                description: ctrl.control_desc || '',
                primaryEvidence: primaryDocs,
                secondaryEvidence: secondaryDocs,
                primary_evidence: primaryDocs,
                secondary_evidence: secondaryDocs,
                requiredEvidence: [...primaryDocs, ...secondaryDocs].join(', ') || 'Evidence documents required',
                evidenceFiles,
                frameworkCategory: ctrl.audit_category || '',
                frameworkSubcategory: ctrl.audit_subcategory || '',
                createdAt: ctrl.created_at || ac.created_at || null,
                controlCode: ctrl.control_id || ac.control_id || '',
              };
            })
          );

          controlsWithEvidence.sort((a, b) => {
            const timeA = new Date(a.createdAt || 0).getTime();
            const timeB = new Date(b.createdAt || 0).getTime();
            if (timeA !== timeB) return timeA - timeB;
            const codeA = String(a.controlCode || a.standard || a.id);
            const codeB = String(b.controlCode || b.standard || b.id);
            return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
          });

          controlsByAudit[auditName] = controlsWithEvidence;

          // Build live findings — strictly ONE unified item per control
          const derivedFindings = [];
          controlsWithEvidence.forEach(c => {
            const rejectedFiles = (c.evidenceFiles || []).filter(f => f.status === 'Rejected');
            const isIssueStatus =
              c.complianceStatus === 'Non-Compliant' ||
              c.complianceStatus === 'Partially Compliant';

            if (rejectedFiles.length === 0 && !isIssueStatus) return;

            const hasRejected = rejectedFiles.length > 0;
            const latestRejectedDate = rejectedFiles
              .map(rf => rf.date)
              .filter(Boolean)
              .sort()
              .slice(-1)[0] || '';
            const evalDate = c.evaluatedAt ? new Date(c.evaluatedAt).toISOString().split('T')[0] : '';

            const findingType = (isIssueStatus && hasRejected)
              ? `${c.complianceStatus} • Revision Needed`
              : isIssueStatus
                ? `${c.complianceStatus} Observation`
                : 'Evidence Revision Requested';

            const observationText = isIssueStatus
              ? (c.auditorNotes || c.recommendation || c.rootCauseAnalysis || 'Auditor compliance observation recorded.')
              : '';

            derivedFindings.push({
              id: c.id,
              controlId: c.id,
              controlName: c.standard || c.name,
              type: findingType,
              complianceStatus: isIssueStatus ? c.complianceStatus : null,
              severity: c.riskRating || (hasRejected ? 'High' : 'Medium'),
              status: hasRejected ? 'Pending Response' : 'Open',
              description: observationText,
              rejectedFiles: rejectedFiles.map(rf => ({
                id: rf.evidenceItemId || rf.name,
                name: rf.name,
                feedback: rf.clientFeedback || rf.auditorNotes || `Uploaded evidence "${rf.name}" requires revision.`,
                date: rf.date || '',
              })),
              recommendation: c.recommendation,
              remediationDays: c.remediationDays,
              date: evalDate || latestRejectedDate,
            });
          });
          findingsByAudit[auditName] = derivedFindings;

          acMap[auditName] = {};
          controlsWithEvidence.forEach(c => {
            acMap[auditName][c.id] = c.id;
          });
        } catch (err) {
          console.warn(`[CyberAries] Failed to fetch controls for ${auditName}:`, err.message);
          controlsByAudit[auditName] = [];
          findingsByAudit[auditName] = [];
        }
      }

      setAllControls(controlsByAudit);
      setAllFindings(findingsByAudit);
      setAuditControlMap(acMap);
    } catch (err) {
      console.error('[CyberAries] Failed to fetch client data:', err.message);
    }
  }, [currentUser?.companyId, currentUser?.companyName]);

  useEffect(() => {
    if (currentUser?.companyId) {
      fetchClientData();
    }
  }, [currentUser?.companyId, fetchClientData]);

  useEffect(() => {
    localStorage.setItem('cc_current_audit', currentAudit);
  }, [currentAudit]);

  useEffect(() => {
    localStorage.setItem('cc_settings', JSON.stringify(settings));
  }, [settings]);

  const controls = allControls[currentAudit] || [];
  const findings = allFindings[currentAudit] || [];

  const addActivityLog = (userLabel, type, message) => {
    const newLog = {
      id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      user: userLabel,
      type,
      message,
      timestamp: new Date().toISOString(),
    };
    setActivities(prev => [newLog, ...prev]);
  };

  const switchAudit = (auditName) => {
    if (allControls[auditName]) {
      setCurrentAudit(auditName);
      addActivityLog(currentUser?.fullName || 'Client', 'System', `Switched active workspace view to: ${auditName}`);
    }
  };

  // Auth Operations
  const login = async (email, password) => {
    try {
      const response = await api.login(email, password);
      const role = (response.user?.role || '').toLowerCase();
      if (role !== 'client') {
        return { success: false, error: 'Access denied. Client portal account required.' };
      }

      let companyName = '';
      let companyIndustry = null;
      let registrationNo = null;
      if (response.user.company_id) {
        try {
          const comp = await api.getCompanyById(response.user.company_id);
          companyName = comp?.company_name || '';
          companyIndustry = comp?.industry || null;
          registrationNo = comp?.registration_no || null;
        } catch (compErr) {
          console.warn('[CyberAries] Could not fetch company name on login:', compErr.message);
        }
      }

      const userData = {
        id: response.user.id,
        fullName: response.user.name,
        email: response.user.email,
        username: response.user.username,
        role: response.user.role,
        companyId: response.user.company_id,
        companyName,
        industry: companyIndustry,
        registrationNo,
        token: response.access_token,
        avatarInitials: response.user.name
          ? response.user.name.split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase()
          : 'CL',
      };

      setCurrentUser(userData);
      localStorage.setItem('cc_user', JSON.stringify(userData));
      localStorage.setItem('cc_token', response.access_token);
      addActivityLog(userData.fullName, 'System', 'Client logged in successfully.');

      return { success: true };
    } catch (err) {
      console.error('[CyberAries] Client login failed:', err.response?.data?.detail || err.message);
      return { success: false, error: err.response?.data?.detail || 'Invalid credentials' };
    }
  };

  const logout = () => {
    localStorage.removeItem('cc_user');
    localStorage.removeItem('cc_token');
    setCurrentUser(null);
    resetWorkspaceState();
  };

  // Evidence Management
  const uploadEvidence = async (controlId, file, onProgress) => {
    if (!currentUser?.companyId || !currentUser?.id) {
      return { success: false, error: 'You must be logged in with a company account to upload evidence.' };
    }

    try {
      const result = await uploadEvidenceFile({
        file,
        companyId: currentUser.companyId,
        uploadedBy: currentUser.id,
        auditControlId: controlId,
        onProgress,
      });

      const fileName = file.name;
      const fileSize = formatBytesForContext(file.size);

      setAllControls(prev => {
        const currentList = prev[currentAudit] || [];
        const updatedList = currentList.map(c => {
          if (c.id === controlId) {
            return {
              ...c,
              evidenceFile: fileName,
              evidenceSize: fileSize,
              evidenceDate: new Date().toISOString().split('T')[0],
              status: c.status === 'Completed' ? 'Completed' : 'In Progress',
              evidenceItemId: result.evidence.id,
              evidenceFiles: [
                ...(c.evidenceFiles || []),
                {
                  name: fileName,
                  size: fileSize,
                  date: new Date().toISOString().split('T')[0],
                  type: fileName.split('.').pop().toUpperCase(),
                  uploadedBy: currentUser?.fullName || 'Client',
                  status: 'Pending Review',
                  evidenceItemId: result.evidence.id
                }
              ]
            };
          }
          return c;
        });
        return { ...prev, [currentAudit]: updatedList };
      });

      addActivityLog(currentUser?.fullName || 'Client', 'Document', `Uploaded evidence file: "${fileName}" under ${currentAudit}.`);

      return { success: true, evidenceItemId: result.evidence.id };
    } catch (err) {
      console.error('[CyberAries] Evidence upload failed:', err.response?.data?.detail || err.message);
      return { success: false, error: err.response?.data?.detail || 'Upload failed. Please try again.' };
    }
  };

  const deleteEvidence = async (controlId, evidenceItemId) => {
    let fileName = '';
    const currentListSnapshot = allControls[currentAudit] || [];
    const foundControl = currentListSnapshot.find(c => c.id === controlId);
    const foundFile = foundControl?.evidenceFiles?.find(f => f.evidenceItemId === evidenceItemId);
    if (foundFile) fileName = foundFile.name;

    if (evidenceItemId) {
      await apiDeleteEvidenceItem(evidenceItemId);
    }

    setAllControls(prev => {
      const currentList = prev[currentAudit] || [];
      const updatedList = currentList.map(c => {
        if (c.id === controlId) {
          const newFiles = (c.evidenceFiles || []).filter(f => f.evidenceItemId !== evidenceItemId);
          return {
            ...c,
            evidenceFiles: newFiles,
            status: c.status === 'Completed' ? 'Completed' : (newFiles.length > 0 ? 'In Progress' : 'Action Required'),
          };
        }
        return c;
      });
      return {
        ...prev,
        [currentAudit]: updatedList
      };
    });

    if (fileName) {
      addActivityLog(currentUser?.fullName || 'Client', 'Document', `Removed evidence file: "${fileName}" under ${currentAudit}.`);
    }
  };

  const updateProfile = (profileData) => {
    setCurrentUser(prev => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        ...profileData,
        avatarInitials: profileData.fullName
          ? profileData.fullName.split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase()
          : prev.avatarInitials
      };
      localStorage.setItem('cc_user', JSON.stringify(updated));
      return updated;
    });

    addActivityLog(profileData.fullName || currentUser?.fullName || 'Client', 'System', 'Account profile details updated.');
  };

  const updatePreferences = (preferencesData) => {
    setSettings(prev => ({
      ...prev,
      ...preferencesData,
    }));
    addActivityLog(currentUser?.fullName || 'Client', 'System', 'Portal preferences updated.');
  };

  return (
    <ClientContext.Provider value={{
      currentUser,
      assignedAudits,
      clientAudits,
      currentAudit,
      controls,
      findings,
      allControls,
      auditControlMap,
      activities,
      settings,
      login,
      logout,
      switchAudit,
      uploadEvidence,
      deleteEvidence,
      updateProfile,
      updatePreferences,
      fetchClientData,
    }}>
      {children}
    </ClientContext.Provider>
  );
};

export const useClient = () => useContext(ClientContext);
