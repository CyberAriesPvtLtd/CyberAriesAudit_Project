import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('cyberaries_user');
      const token = localStorage.getItem('cyberaries_token');
      if (!saved || !token) return null;
      const parsed = JSON.parse(saved);
      if (String(parsed?.role || '').toLowerCase() !== 'admin') return null;
      return parsed;
    } catch {
      return null;
    }
  });

  const [companies, setCompanies] = useState([]);
  const [clients, setClients] = useState([]);
  const [auditors, setAuditors] = useState([]);
  const [audits, setAudits] = useState([]);
  const [auditControls, setAuditControls] = useState({});
  const [rulebook, setRulebook] = useState([]);

  const [activities, setActivities] = useState(() => {
    try {
      const saved = localStorage.getItem('cyberaries_activities');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('cyberaries_settings');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore malformed local settings
    }
    return {
      general: {
        platformName: 'CyberAries',
        tagline: 'Cybersecurity Compliance Management Platform',
        timezone: 'UTC/GMT +5:30',
        dateFormat: 'YYYY-MM-DD',
        sessionTimeout: '30 minutes',
      },
    };
  });

  const [backendConnected, setBackendConnected] = useState(false);
  const [loadingData, setLoadingData] = useState(false);

  // Clean up any legacy mock localStorage caches from earlier versions
  useEffect(() => {
    [
      'cyberaries_companies',
      'cyberaries_clients',
      'cyberaries_auditors',
      'cyberaries_audits',
      'cyberaries_rulebook',
      'cyberaries_framework_rules',
      'cyberaries_registered_admin',
    ].forEach((k) => localStorage.removeItem(k));
  }, []);

  // ─── Helpers: Map backend payloads to frontend shapes ──────────
  const assignDisplayIds = (items, prefix) => {
    const ordered = [...items].sort((a, b) => {
      const tA = new Date(a.createdAtRaw || a.createdDate || 0).getTime();
      const tB = new Date(b.createdAtRaw || b.createdDate || 0).getTime();
      if (tA !== tB) return tA - tB;
      return String(a.id).localeCompare(String(b.id));
    });
    const codeMap = new Map();
    ordered.forEach((item, idx) => {
      codeMap.set(item.id, `${prefix}-${String(idx + 1).padStart(3, '0')}`);
    });
    return items.map((item) => ({ ...item, displayId: codeMap.get(item.id) }));
  };

  const mapCompanyFromDb = (dbCompany) => ({
    id: dbCompany.id,
    name: dbCompany.company_name,
    registrationNumber: dbCompany.registration_no,
    createdAtRaw: dbCompany.created_at || '',
    createdDate: dbCompany.created_at
      ? new Date(dbCompany.created_at).toISOString().split('T')[0]
      : '',
  });

  const mapUserToClient = (dbUser, companiesList) => {
    const company = companiesList.find((c) => c.id === dbUser.company_id);
    return {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      username: dbUser.username,
      role: dbUser.role,
      company: company?.name || 'Unassigned',
      company_id: dbUser.company_id || null,
      createdAtRaw: dbUser.created_at || '',
      createdDate: dbUser.created_at
        ? new Date(dbUser.created_at).toISOString().split('T')[0]
        : '',
    };
  };

  const mapControlFromDb = (dbControl) => {
    const rules = dbControl.framework_rules || [];
    return {
      id: dbControl.id,
      controlCode: dbControl.control_id || '',
      frameworkRules: rules.join(', '),
      frameworkRulesList: rules,
      controlDomain: dbControl.control_domain || '',
      frameworkType: dbControl.audit_type || '',
      frameworkCategory: dbControl.audit_category || '',
      frameworkSubcategory: dbControl.audit_subcategory || '',
      description: dbControl.control_desc || '',
      primaryDocuments: dbControl.primary_evidence || [],
      secondaryDocuments: dbControl.secondary_evidence || [],
      lastUpdated: dbControl.created_at || '',
    };
  };

  const mapUserToAuditor = (dbUser) => ({
    id: dbUser.id,
    name: dbUser.name,
    email: dbUser.email,
    username: dbUser.username,
    role: dbUser.role,
    company_id: dbUser.company_id || null,
    companyId: dbUser.company_id || null,
    createdAtRaw: dbUser.created_at || '',
    createdDate: dbUser.created_at
      ? new Date(dbUser.created_at).toISOString().split('T')[0]
      : '',
  });

  const mapAuditFromDb = (dbAudit, companiesList, auditorsList) => {
    const cid = dbAudit.companyID || dbAudit.company_id;
    const company = companiesList.find((c) => c.id === cid) || {};
    const auditorNames = (dbAudit.assigned_auditors || [])
      .map((id) => {
        const auditor = auditorsList.find((a) => a.id === id);
        return auditor ? auditor.name : null;
      })
      .filter(Boolean);

    return {
      id: dbAudit.id,
      company: company.name || cid || 'Unknown Company',
      companyId: cid,
      framework: dbAudit.audit_type,
      category: dbAudit.audit_category || '',
      subcategory: dbAudit.audit_subcategory || '',
      auditName: dbAudit.audit_name,
      auditors: auditorNames,
      auditor: auditorNames[0] || 'Unassigned',
      assigned_auditors: dbAudit.assigned_auditors || [],
      targetFY: dbAudit.target_fy,
      status: dbAudit.status || 'Pending',
      createdAtRaw: dbAudit.created_at || '',
      createdDate: dbAudit.created_at
        ? new Date(dbAudit.created_at).toISOString().split('T')[0]
        : '',
    };
  };

  const clearProtectedState = useCallback(() => {
    setCompanies([]);
    setClients([]);
    setAuditors([]);
    setAudits([]);
    setAuditControls({});
    setRulebook([]);
    setBackendConnected(false);
  }, []);

  // ─── Fetch Live Data from Backend (Authenticated Admin Only) ───
  const fetchDataFromBackend = useCallback(async () => {
    const token = localStorage.getItem('cyberaries_token');
    if (!token) {
      clearProtectedState();
      return;
    }

    setLoadingData(true);
    try {
      await api.testDbConnection();
      setBackendConnected(true);

      const [dbCompanies, dbUsers, dbControls, dbAudits] = await Promise.all([
        api.getCompanies(),
        api.getUsers(),
        api.getControls(),
        api.getAuditFrameworks(),
      ]);

      const mappedCompanies = assignDisplayIds(
        (dbCompanies || []).map(mapCompanyFromDb),
        'CMP'
      );
      setCompanies(mappedCompanies);

      const usersList = dbUsers || [];
      const mappedClients = assignDisplayIds(
        usersList
          .filter((u) => String(u.role).toLowerCase() === 'client')
          .map((u) => mapUserToClient(u, mappedCompanies)),
        'CL'
      );
      const mappedAuditors = assignDisplayIds(
        usersList
          .filter((u) => String(u.role).toLowerCase() === 'auditor')
          .map(mapUserToAuditor),
        'AUD'
      );

      setClients(mappedClients);
      setAuditors(mappedAuditors);

      const mappedControls = (dbControls || []).map(mapControlFromDb);
      setRulebook(mappedControls);

      const mappedAudits = assignDisplayIds(
        (dbAudits || []).map((a) =>
          mapAuditFromDb(a, mappedCompanies, mappedAuditors)
        ),
        'AF'
      );
      setAudits(mappedAudits);
    } catch (err) {
      setBackendConnected(false);
      console.error('[CyberAries] Failed to fetch admin data:', err?.response?.data?.detail || err.message);
    } finally {
      setLoadingData(false);
    }
  }, [clearProtectedState]);

  useEffect(() => {
    if (currentUser && localStorage.getItem('cyberaries_token')) {
      fetchDataFromBackend();
    } else {
      clearProtectedState();
    }
  }, [currentUser?.id, fetchDataFromBackend, clearProtectedState]);

  // Handle global 401 session expiration
  useEffect(() => {
    const handleExpired = () => {
      setCurrentUser(null);
      clearProtectedState();
    };
    window.addEventListener('admin_session_expired', handleExpired);
    return () => window.removeEventListener('admin_session_expired', handleExpired);
  }, [clearProtectedState]);

  useEffect(() => {
    localStorage.setItem('cyberaries_activities', JSON.stringify(activities));
  }, [activities]);

  useEffect(() => {
    localStorage.setItem('cyberaries_settings', JSON.stringify(settings));
  }, [settings]);

  const actorName = currentUser?.name || currentUser?.username || 'Admin';

  const logActivity = (user, type, message) => {
    const newActivity = {
      id: `ACT-${Date.now()}`,
      user: user || actorName,
      type,
      message,
      timestamp: new Date().toISOString(),
    };
    setActivities((prev) => [newActivity, ...prev].slice(0, 200));
  };

  // ─── Company Actions ──────────────────────────────────────────
  const addCompany = async (company) => {
    const created = await api.createCompany({
      company_name: company.name,
      registration_no: company.registrationNumber,
    });
    const mapped = mapCompanyFromDb(created);
    setCompanies((prev) => assignDisplayIds([...prev, mapped], 'CMP'));
    logActivity(actorName, 'Company', `Added new company: ${mapped.name}`);
    return mapped;
  };

  const updateCompany = async (updatedCompany) => {
    const updated = await api.updateCompany(updatedCompany.id, {
      company_name: updatedCompany.name,
      registration_no: updatedCompany.registrationNumber,
    });
    const mapped = mapCompanyFromDb(updated);
    setCompanies((prev) =>
      assignDisplayIds(
        prev.map((c) => (c.id === mapped.id ? mapped : c)),
        'CMP'
      )
    );
    await fetchDataFromBackend();
    logActivity(actorName, 'Company', `Updated company: ${mapped.name}`);
    return mapped;
  };

  const deleteCompany = async (companyId) => {
    await api.deleteCompany(companyId);
    setCompanies((prev) => assignDisplayIds(prev.filter((c) => c.id !== companyId), 'CMP'));
    logActivity(actorName, 'Company', `Deleted company ${companyId}`);
  };

  // ─── User Actions (Clients & Auditors) ────────────────────────
  const addClient = async (client) => {
    const company = companies.find((c) => c.id === client.companyId || c.name === client.company);
    const created = await api.createUser({
      name: client.name,
      email: client.email,
      username: client.username,
      password: client.password,
      role: 'client',
      company_id: company?.id || null,
    });
    const mapped = mapUserToClient(created, companies);
    setClients((prev) => assignDisplayIds([...prev, mapped], 'CL'));
    logActivity(actorName, 'Client', `Added new client: ${mapped.name} (${mapped.company})`);
    return mapped;
  };

  const reassignClientCompany = async (userId, companyId) => {
    const updated = await api.reassignUserCompany(userId, companyId || null);
    const mapped = mapUserToClient(updated, companies);
    setClients((prev) =>
      assignDisplayIds(
        prev.map((c) => (c.id === mapped.id ? mapped : c)),
        'CL'
      )
    );
    logActivity(actorName, 'Client', `Reassigned company for client ${mapped.name}`);
    return mapped;
  };

  const deleteUserAccount = async (userId, userLabel = userId) => {
    await api.deleteUser(userId);
    setClients((prev) => assignDisplayIds(prev.filter((c) => c.id !== userId), 'CL'));
    setAuditors((prev) => assignDisplayIds(prev.filter((a) => a.id !== userId), 'AUD'));
    logActivity(actorName, 'Security', `Deleted user account: ${userLabel}`);
  };

  const addAuditor = async (auditor) => {
    const created = await api.createUser({
      name: auditor.name,
      email: auditor.email,
      username: auditor.username,
      password: auditor.password,
      role: 'auditor',
      company_id: null,
    });
    const mapped = mapUserToAuditor(created);
    setAuditors((prev) => assignDisplayIds([...prev, mapped], 'AUD'));
    logActivity(actorName, 'Auditor', `Registered new auditor: ${mapped.name}`);
    return mapped;
  };

  // ─── Audit Framework Actions ──────────────────────────────────
  const addAudit = async (auditData) => {
    const company = companies.find(
      (c) => c.id === auditData.companyId || c.name === auditData.company
    );
    if (!company) throw new Error('Selected company not found in database.');

    const auditorIds = (auditData.auditors || [])
      .map((nameOrId) => {
        const auditor = auditors.find((a) => a.id === nameOrId || a.name === nameOrId);
        return auditor ? auditor.id : null;
      })
      .filter(Boolean);

    const payload = {
      audit_type: auditData.framework,
      audit_category: auditData.category || '',
      audit_subcategory: auditData.subcategory || '',
      audit_name: auditData.auditName,
      target_fy: auditData.targetFY,
      status: auditData.status || 'Pending',
      companyID: company.id,
      assigned_auditors: auditorIds,
    };

    const created = await api.createAuditFramework(payload);
    const mapped = mapAuditFromDb(created, companies, auditors);
    setAudits((prev) => assignDisplayIds([...prev, mapped], 'AF'));
    logActivity(actorName, 'Audit', `Created new audit ${mapped.auditName || mapped.id} for ${company.name}`);
    return mapped;
  };

  const updateAudit = async (auditData) => {
    const company = companies.find(
      (c) => c.id === auditData.companyId || c.name === auditData.company
    );

    const auditorIds = (auditData.auditors || [])
      .map((nameOrId) => {
        const auditor = auditors.find((a) => a.id === nameOrId || a.name === nameOrId);
        return auditor ? auditor.id : null;
      })
      .filter(Boolean);

    const payload = {
      audit_type: auditData.framework,
      audit_category: auditData.category || '',
      audit_subcategory: auditData.subcategory || '',
      audit_name: auditData.auditName,
      target_fy: auditData.targetFY,
      assigned_auditors: auditorIds,
    };
    if (company?.id) {
      payload.companyID = company.id;
    }

    const updated = await api.updateAuditFramework(auditData.id, payload);
    const mapped = mapAuditFromDb(updated, companies, auditors);
    setAudits((prev) =>
      assignDisplayIds(
        prev.map((a) => (a.id === auditData.id ? mapped : a)),
        'AF'
      )
    );
    // Keep cached control assignments in sync when framework auditors change
    if (auditControls[auditData.id]) {
      fetchAuditControls(auditData.id).catch(() => {});
    }
    logActivity(actorName, 'Audit', `Updated details for audit ${auditData.displayId || auditData.auditName || auditData.id}`);
    return mapped;
  };

  const deleteAudit = async (auditId) => {
    await api.deleteAuditFramework(auditId);
    setAudits((prev) => assignDisplayIds(prev.filter((a) => a.id !== auditId), 'AF'));
    setAuditControls((prev) => {
      const next = { ...prev };
      delete next[auditId];
      return next;
    });
    logActivity(actorName, 'Audit', `Deleted audit ${auditId}`);
  };

  const updateSettings = (section, data) => {
    setSettings((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        ...data,
      },
    }));
    logActivity(actorName, 'Settings', `Updated ${section} preferences.`);
  };

  // ─── Authentication Actions ───────────────────────────────────
  const loginAdmin = async (username, password) => {
    try {
      const response = await api.login(username, password);
      const roleVal = String(response?.user?.role || '').toLowerCase();
      if (roleVal !== 'admin') {
        return {
          success: false,
          error: 'Access denied. Administrator role is required for this portal.',
        };
      }

      const userData = {
        ...response.user,
        mustChangePassword: response.must_change_password,
      };

      localStorage.setItem('cyberaries_token', response.access_token);
      localStorage.setItem('cyberaries_user', JSON.stringify(userData));
      setCurrentUser(userData);
      logActivity(userData.name || userData.username, 'Security', 'Admin signed in.');

      return { success: true, mustChangePassword: response.must_change_password };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.detail || 'Invalid credentials',
      };
    }
  };

  const updateCurrentUserProfile = (updatedUser) => {
    const merged = { ...currentUser, ...updatedUser };
    setCurrentUser(merged);
    localStorage.setItem('cyberaries_user', JSON.stringify(merged));
  };

  const logout = () => {
    if (currentUser) {
      logActivity(actorName, 'Security', 'Admin logged out.');
    }
    localStorage.removeItem('cyberaries_user');
    localStorage.removeItem('cyberaries_token');
    setCurrentUser(null);
    clearProtectedState();
  };

  const uploadFramework = async (file) => {
    const result = await api.uploadControlsExcel(file);
    await fetchDataFromBackend();
    logActivity(
      actorName,
      'Framework',
      `Uploaded framework file "${file.name}" — ${result.inserted} inserted, ${result.updated} updated.`
    );
    return result;
  };

  const assignClientToAuditor = async (auditorIdentifier, companyIdentifier) => {
    const auditor = auditors.find(
      (a) =>
        a.id === auditorIdentifier ||
        a.name === auditorIdentifier ||
        (typeof auditorIdentifier === 'object' &&
          (a.id === auditorIdentifier?.id || a.name === auditorIdentifier?.name))
    );
    const company = companies.find(
      (c) =>
        c.id === companyIdentifier ||
        c.name === companyIdentifier ||
        (typeof companyIdentifier === 'object' &&
          (c.id === companyIdentifier?.id || c.name === companyIdentifier?.name))
    );

    if (!auditor || !company) {
      throw new Error('Auditor or Company not found for assignment.');
    }

    await api.reassignUserCompany(auditor.id, company.id);

    const companyFrameworks = await api.getAuditFrameworks();
    const matchingFws = companyFrameworks.filter(
      (fw) => fw.companyID === company.id || fw.company_id === company.id
    );

    await Promise.all(
      matchingFws.map(async (fw) => {
        const currentAuditors = Array.isArray(fw.assigned_auditors) ? [...fw.assigned_auditors] : [];
        if (!currentAuditors.includes(auditor.id)) {
          currentAuditors.push(auditor.id);
          await api.updateAuditFramework(fw.id, { assigned_auditors: currentAuditors });
        }
      })
    );

    await fetchDataFromBackend();
    logActivity(actorName, 'Auditor', `Assigned company ${company.name} to auditor ${auditor.name}`);
  };

  const removeClientFromAuditor = async (auditorIdentifier, companyIdentifier) => {
    const auditor = auditors.find(
      (a) =>
        a.id === auditorIdentifier ||
        a.name === auditorIdentifier ||
        (typeof auditorIdentifier === 'object' &&
          (a.id === auditorIdentifier?.id || a.name === auditorIdentifier?.name))
    );
    const company = companies.find(
      (c) =>
        c.id === companyIdentifier ||
        c.name === companyIdentifier ||
        (typeof companyIdentifier === 'object' &&
          (c.id === companyIdentifier?.id || c.name === companyIdentifier?.name))
    );

    if (!auditor || !company) {
      throw new Error('Auditor or Company not found for removal.');
    }

    if (auditor.company_id === company.id) {
      await api.reassignUserCompany(auditor.id, null);
    }

    const companyFrameworks = await api.getAuditFrameworks();
    const matchingFws = companyFrameworks.filter(
      (fw) => fw.companyID === company.id || fw.company_id === company.id
    );

    await Promise.all(
      matchingFws.map(async (fw) => {
        const currentAuditors = Array.isArray(fw.assigned_auditors) ? [...fw.assigned_auditors] : [];
        if (currentAuditors.includes(auditor.id)) {
          const updatedAuditors = currentAuditors.filter((id) => id !== auditor.id);
          await api.updateAuditFramework(fw.id, { assigned_auditors: updatedAuditors });
        }
      })
    );

    await fetchDataFromBackend();
    logActivity(actorName, 'Auditor', `Removed company ${company.name} from auditor ${auditor.name}`);
  };

  // ─── Audit Control Actions ────────────────────────────────────
  const mapAuditControlFromDb = (ac) => {
    const ctrl = ac.control || {};
    let assignedAuditorName = 'Unassigned';
    if (ac.assigned_to) {
      const auditor = auditors.find((a) => a.id === ac.assigned_to);
      assignedAuditorName = auditor ? auditor.name : 'Unknown Auditor';
    }
    return {
      id: ac.id,
      controlId: ctrl.framework_rules || [],
      controlCode: ctrl.control_id || '',
      description: ctrl.control_desc || '',
      domain: ctrl.control_domain || '',
      category: ctrl.audit_category || '',
      subcategory: ctrl.audit_subcategory || '',
      framework: ctrl.audit_type || '',
      primaryDocuments: ctrl.primary_evidence || [],
      secondaryDocuments: ctrl.secondary_evidence || [],
      assignedAuditorId: ac.assigned_to || null,
      assignedAuditor: assignedAuditorName,
      status: ac.assigned_to ? 'Assigned' : ac.status || 'Unassigned',
      complianceStatus: ac.compliance_status || null,
      auditId: ac.framework_id,
      createdAt: ctrl.created_at || ac.created_at || null,
    };
  };

  const getAuditControls = (auditId) => {
    if (auditControls[auditId] && Array.isArray(auditControls[auditId])) {
      return auditControls[auditId];
    }
    return [];
  };

  const fetchAuditControls = async (auditId) => {
    try {
      const dbControls = await api.getAuditControlsByFramework(auditId);
      if (dbControls && Array.isArray(dbControls)) {
        const mapped = dbControls.map(mapAuditControlFromDb);
        mapped.sort((a, b) => {
          const timeA = new Date(a.createdAt || 0).getTime();
          const timeB = new Date(b.createdAt || 0).getTime();
          if (timeA !== timeB) return timeA - timeB;
          const codeA = String(a.controlCode || a.id);
          const codeB = String(b.controlCode || b.id);
          return codeA.localeCompare(codeB, undefined, { numeric: true, sensitivity: 'base' });
        });
        setAuditControls((prev) => ({ ...prev, [auditId]: mapped }));
        return mapped;
      }
      return [];
    } catch (err) {
      console.error('[CyberAries] Failed to fetch audit controls:', err.response?.data?.detail || err.message);
      return [];
    }
  };

  const assignControlsToAuditor = async (auditId, controlIds, auditorName) => {
    let auditorId = null;
    let newStatus = 'Pending';
    let displayStatus = 'Unassigned';
    let resolvedAuditorName = 'Unassigned';

    if (auditorName && auditorName !== 'Unassigned') {
      const auditor = auditors.find((a) => a.name === auditorName || a.id === auditorName);
      if (!auditor) {
        throw new Error(`Auditor "${auditorName}" not found.`);
      }
      auditorId = auditor.id;
      newStatus = 'Assigned';
      displayStatus = 'Assigned';
      resolvedAuditorName = auditor.name;
    }

    await Promise.all(
      controlIds.map((ctrlId) =>
        api.updateAuditControl(ctrlId, {
          assigned_to: auditorId,
          status: newStatus,
        })
      )
    );

    setAuditControls((prev) => {
      const currentList = prev[auditId] || [];
      const updatedList = currentList.map((ctrl) => {
        if (controlIds.includes(ctrl.id)) {
          return {
            ...ctrl,
            assignedAuditor: resolvedAuditorName,
            assignedAuditorId: auditorId,
            status: displayStatus,
          };
        }
        return ctrl;
      });
      return { ...prev, [auditId]: updatedList };
    });

    logActivity(
      actorName,
      'Audit Control',
      `Assigned ${controlIds.length} control(s) in audit ${auditId} to ${resolvedAuditorName}`
    );
  };

  const reassignControlAuditor = async (auditId, controlId, newAuditorName) => {
    await assignControlsToAuditor(auditId, [controlId], newAuditorName);
  };

  const syncAuditStatusLocal = useCallback((auditId, newStatus) => {
    if (!auditId || !newStatus) return;
    setAudits((prev) =>
      prev.map((a) => (a.id === auditId ? { ...a, status: newStatus } : a))
    );
  }, []);

  const getAuditControlMetrics = (auditId) => {
    const list = getAuditControls(auditId);
    const total = list.length;
    const assigned = list.filter((c) => Boolean(c.assignedAuditorId)).length;
    const unassigned = total - assigned;

    const auditorSet = new Set(
      list
        .filter((c) => Boolean(c.assignedAuditorId))
        .map((c) => {
          const aud = auditors.find((a) => a.id === c.assignedAuditorId);
          return aud ? aud.name : c.assignedAuditor;
        })
        .filter((name) => name && name !== 'Unassigned')
    );

    const auditorsCount = auditorSet.size;
    const assignedAuditorsList = Array.from(auditorSet);
    const progressPct = total > 0 ? Math.round((assigned / total) * 100) : 0;

    let assignmentStatus = 'Unassigned';
    if (unassigned === 0 && total > 0) {
      assignmentStatus = 'Fully Assigned';
    } else if (assigned > 0 && unassigned > 0) {
      assignmentStatus = 'Partially Assigned';
    }

    return {
      total,
      assigned,
      unassigned,
      auditorsCount,
      assignedAuditorsList,
      progressPct,
      assignmentStatus,
    };
  };

  return (
    <AppContext.Provider
      value={{
        currentUser,
        companies,
        clients,
        auditors,
        audits,
        auditControls,
        rulebook,
        activities,
        settings,
        backendConnected,
        loadingData,
        addCompany,
        updateCompany,
        deleteCompany,
        addClient,
        reassignClientCompany,
        deleteUserAccount,
        addAuditor,
        addAudit,
        updateAudit,
        deleteAudit,
        uploadFramework,
        updateSettings,
        loginAdmin,
        updateCurrentUserProfile,
        logout,
        assignClientToAuditor,
        removeClientFromAuditor,
        fetchDataFromBackend,
        getAuditControls,
        fetchAuditControls,
        assignControlsToAuditor,
        reassignControlAuditor,
        syncAuditStatusLocal,
        getAuditControlMetrics,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
