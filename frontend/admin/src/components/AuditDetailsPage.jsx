import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import Modal from './Modal';
import ReportPreviewModal from './ReportPreviewModal';
import {
  ArrowLeft,
  Search,
  UserCheck,
  Layers,
  CheckCircle2,
  AlertCircle,
  Zap,
  RefreshCw,
  Edit,
  ClipboardList,
  ChevronDown,
  X,
  FileText,
  Download,
  ShieldCheck,
  RotateCcw,
  Trash2,
  Eye,
} from 'lucide-react';

export default function AuditDetailsPage({ audit: auditProp, onBack: onBackProp, onOpenEdit }) {
  const { auditId: paramAuditId } = useParams();
  const navigate = useNavigate();

  const {
    audits,
    auditControls,
    auditors,
    assignControlsToAuditor,
    reassignControlAuditor,
    syncAuditStatusLocal,
    getAuditControlMetrics,
    fetchAuditControls,
  } = useApp();

  const audit = useMemo(() => {
    if (auditProp) return auditProp;
    if (paramAuditId) {
      return audits.find((a) => a.id === paramAuditId) || null;
    }
    return null;
  }, [auditProp, paramAuditId, audits]);

  const handleBack = () => {
    if (onBackProp) {
      onBackProp();
    } else {
      navigate('/audit-management');
    }
  };

  const [isLoadingControls, setIsLoadingControls] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Report & Admin Approval state
  const [reportSummary, setReportSummary] = useState(null);
  const [reports, setReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [isCompilingDraft, setIsCompilingDraft] = useState(false);
  const [busyReportId, setBusyReportId] = useState(null);
  const [isDownloadingDocx, setIsDownloadingDocx] = useState(false);
  const [previewReport, setPreviewReport] = useState(null);

  const loadReportData = useCallback(async (fwId) => {
    if (!fwId) return;
    setLoadingReports(true);
    try {
      const [summaryRes, listRes] = await Promise.all([
        api.getReportSummary(fwId),
        api.getAuditReports(fwId),
      ]);
      setReportSummary(summaryRes || null);
      setReports(Array.isArray(listRes) ? listRes : []);
      if (summaryRes?.framework_status) {
        syncAuditStatusLocal(fwId, summaryRes.framework_status);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to load report approval status.');
    } finally {
      setLoadingReports(false);
    }
  }, [syncAuditStatusLocal]);

  useEffect(() => {
    if (!audit) return;
    const auditId = audit.id;
    if (!auditControls[auditId] || auditControls[auditId].length === 0) {
      setIsLoadingControls(true);
      fetchAuditControls(auditId).finally(() => setIsLoadingControls(false));
    }
    loadReportData(auditId);
  }, [audit?.id]);

  const handleCompileDraft = async () => {
    if (!audit?.id || isCompilingDraft) return;
    setErrorMsg('');
    setSuccessMsg('');
    setIsCompilingDraft(true);
    try {
      const res = await api.generateAuditReport(audit.id);
      if (res?.framework_status) {
        syncAuditStatusLocal(audit.id, res.framework_status);
      }
      setSuccessMsg(`Compiled ${res?.report?.name || 'draft report'} successfully.`);
      await loadReportData(audit.id);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to compile draft report.');
    } finally {
      setIsCompilingDraft(false);
    }
  };

  const handleDownloadReport = async () => {
    if (!audit?.id || isDownloadingDocx) return;
    setErrorMsg('');
    setIsDownloadingDocx(true);
    try {
      await api.downloadAuditReport(audit.id);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to download DOCX report.');
    } finally {
      setIsDownloadingDocx(false);
    }
  };

  const handleUpdateReportStatus = async (reportId, targetStatus) => {
    if (!audit?.id || busyReportId) return;
    if (
      targetStatus === 'Draft' &&
      !window.confirm('Revoke this approved report back to Draft? Client download access will be locked immediately.')
    ) {
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusyReportId(reportId);
    try {
      const res = await api.updateAuditReportStatus(audit.id, reportId, targetStatus);
      if (res?.framework_status) {
        syncAuditStatusLocal(audit.id, res.framework_status);
      }
      setSuccessMsg(
        targetStatus === 'Approved'
          ? 'Report approved and released to the client portal.'
          : 'Report reverted to Draft. Client access is now locked.'
      );
      setPreviewReport((prev) =>
        prev && prev.id === reportId
          ? { ...prev, ...(res?.report || {}), status: targetStatus }
          : prev
      );
      await loadReportData(audit.id);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to update report status.');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteReport = async (reportId, reportStatus) => {
    if (!audit?.id || busyReportId) return;
    const prompt = reportStatus === 'Approved'
      ? 'Delete this APPROVED report? The client will lose access and audit status may revert to In Progress.'
      : 'Delete this draft report?';
    if (!window.confirm(prompt)) return;
    setErrorMsg('');
    setSuccessMsg('');
    setBusyReportId(reportId);
    try {
      const res = await api.deleteAuditReport(audit.id, reportId);
      if (res?.framework_status) {
        syncAuditStatusLocal(audit.id, res.framework_status);
      }
      setSuccessMsg('Report deleted.');
      await loadReportData(audit.id);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to delete report.');
    } finally {
      setBusyReportId(null);
    }
  };

  const controls = useMemo(() => {
    if (!audit) return [];
    const rawControls = (auditControls && auditControls[audit.id]) || [];

    return rawControls.map((ctrl) => {
      let resolvedName = ctrl.assignedAuditor;
      if (ctrl.assignedAuditorId) {
        const auditor = auditors.find((a) => a.id === ctrl.assignedAuditorId);
        if (auditor) {
          resolvedName = auditor.name;
        }
      }
      return {
        ...ctrl,
        assignedAuditor: resolvedName,
      };
    });
  }, [auditControls, audit, auditors]);

  const { dynamicDomains, dynamicCategories } = useMemo(() => {
    const domains = new Set();
    const categories = new Set();

    controls.forEach((ctrl) => {
      if (ctrl.domain) domains.add(ctrl.domain);
      if (ctrl.category) categories.add(ctrl.category);
    });

    return {
      dynamicDomains: Array.from(domains).sort(),
      dynamicCategories: Array.from(categories).sort(),
    };
  }, [controls]);

  const metrics = useMemo(() => {
    if (!audit || controls.length === 0) {
      return {
        total: 0,
        assigned: 0,
        unassigned: 0,
        auditorsCount: 0,
        assignedAuditorsList: [],
        progressPct: 0,
        assignmentStatus: 'Unassigned',
      };
    }
    return getAuditControlMetrics(audit.id);
  }, [getAuditControlMetrics, audit, controls]);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDomains, setSelectedDomains] = useState([]);
  const [isDomainDropdownOpen, setIsDomainDropdownOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [selectedAuditorFilter, setSelectedAuditorFilter] = useState('');
  const [isQuickUnassigned, setIsQuickUnassigned] = useState(false);

  const [selectedControlIds, setSelectedControlIds] = useState([]);
  const [bulkAuditor, setBulkAuditor] = useState('');

  const [isReassignModalOpen, setIsReassignModalOpen] = useState(false);
  const [controlToReassign, setControlToReassign] = useState(null);
  const [newAuditorName, setNewAuditorName] = useState('');

  const domainDropdownRef = useRef(null);
  useEffect(() => {
    function handleClickOutside(event) {
      if (domainDropdownRef.current && !domainDropdownRef.current.contains(event.target)) {
        setIsDomainDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const filteredControls = useMemo(() => {
    return controls.filter((ctrl) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        q === '' ||
        (Array.isArray(ctrl.controlId)
          ? ctrl.controlId.some((rule) => rule.toLowerCase().includes(q))
          : String(ctrl.controlId).toLowerCase().includes(q)) ||
        (ctrl.controlCode && ctrl.controlCode.toLowerCase().includes(q)) ||
        (ctrl.description && ctrl.description.toLowerCase().includes(q));

      const matchesDomain = selectedDomains.length === 0 || selectedDomains.includes(ctrl.domain);
      const matchesCategory = !selectedCategory || ctrl.category === selectedCategory;

      const isCtrlAssigned = Boolean(ctrl.assignedAuditorId);
      let matchesStatus = true;
      if (isQuickUnassigned) {
        matchesStatus = !isCtrlAssigned;
      } else if (selectedStatus === 'Assigned') {
        matchesStatus = isCtrlAssigned;
      } else if (selectedStatus === 'Unassigned') {
        matchesStatus = !isCtrlAssigned;
      }

      let matchesAuditor = true;
      if (selectedAuditorFilter) {
        if (selectedAuditorFilter === 'Unassigned') {
          matchesAuditor = !isCtrlAssigned;
        } else {
          matchesAuditor = ctrl.assignedAuditor === selectedAuditorFilter;
        }
      }

      return matchesSearch && matchesDomain && matchesCategory && matchesStatus && matchesAuditor;
    });
  }, [controls, searchQuery, selectedDomains, selectedCategory, selectedStatus, selectedAuditorFilter, isQuickUnassigned]);

  const allFilteredSelected =
    filteredControls.length > 0 &&
    filteredControls.every((c) => selectedControlIds.includes(c.id));

  const handleSelectAll = (e) => {
    if (e.target.checked) {
      const newSelections = new Set(selectedControlIds);
      filteredControls.forEach((c) => newSelections.add(c.id));
      setSelectedControlIds(Array.from(newSelections));
    } else {
      const filteredIds = new Set(filteredControls.map((c) => c.id));
      setSelectedControlIds((prev) => prev.filter((id) => !filteredIds.has(id)));
    }
  };

  const handleToggleControlSelect = (id) => {
    setSelectedControlIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkAssignSubmit = async (e) => {
    e.preventDefault();
    if (selectedControlIds.length === 0 || !bulkAuditor) return;
    setErrorMsg('');
    try {
      await assignControlsToAuditor(audit.id, selectedControlIds, bulkAuditor);
      setSelectedControlIds([]);
      setBulkAuditor('');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to assign selected controls.');
    }
  };

  const handleOpenReassignModal = (ctrl) => {
    setControlToReassign(ctrl);
    setNewAuditorName(ctrl.assignedAuditor !== 'Unassigned' ? ctrl.assignedAuditor : '');
    setErrorMsg('');
    setIsReassignModalOpen(true);
  };

  const handleConfirmReassign = async (e) => {
    e.preventDefault();
    if (!controlToReassign || !newAuditorName) return;
    setErrorMsg('');
    try {
      await reassignControlAuditor(audit.id, controlToReassign.id, newAuditorName);
      setIsReassignModalOpen(false);
      setControlToReassign(null);
      setNewAuditorName('');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to reassign control.');
    }
  };

  const availableAuditors = useMemo(() => {
    const fwAuditorIds = audit?.assigned_auditors || [];
    if (fwAuditorIds.length > 0) {
      return auditors.filter((a) => fwAuditorIds.includes(a.id)).map((a) => a.name);
    }
    return auditors.map((a) => a.name);
  }, [audit?.assigned_auditors, auditors]);

  if (!audit) {
    return (
      <div className="page-container" style={{ padding: '32px 16px', textAlign: 'center' }}>
        <h2>Audit Not Found</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>
          The requested audit record could not be loaded.
        </p>
        <button className="btn btn-primary" onClick={() => navigate('/audit-management')}>
          ← Back to Audit Management
        </button>
      </div>
    );
  }

  return (
    <div className="audit-details-page" style={{ padding: '0 4px 32px 4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            className="btn btn-secondary"
            onClick={handleBack}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13.5px', fontWeight: '600' }}
          >
            <ArrowLeft size={16} /> Back to Audit Management
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 className="page-title" style={{ margin: 0, fontSize: '22px' }}>
                {audit.auditName || `${audit.framework} Audit`}
              </h1>
              <span className="badge badge-active" style={{ fontSize: '12px' }}>
                {audit.framework}
              </span>
            </div>
            <span style={{ fontSize: '13.5px', color: 'var(--text-secondary)', fontWeight: '500' }}>
              {audit.company} • Audit ID: <strong>{audit.displayId || audit.id}</strong>
            </span>
          </div>
        </div>

        {onOpenEdit && (
          <button className="btn btn-outline" onClick={() => onOpenEdit(audit)} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}>
            <Edit size={14} /> Edit Audit Specifications
          </button>
        )}
      </div>

      {errorMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px', fontSize: '13.5px' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', marginBottom: '16px', backgroundColor: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', borderRadius: '8px', fontSize: '13.5px' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Summary Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Total Controls</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{metrics.total}</div>
          </div>
          <div style={{ padding: '8px', backgroundColor: '#F1F5F9', borderRadius: '8px', color: 'var(--text-secondary)' }}><Layers size={20} /></div>
        </div>

        <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#15803D', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Assigned Controls</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#166534', marginTop: '2px' }}>{metrics.assigned}</div>
          </div>
          <div style={{ padding: '8px', backgroundColor: '#DCFCE7', borderRadius: '8px', color: '#166534' }}><CheckCircle2 size={20} /></div>
        </div>

        <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#C2410C', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Unassigned Controls</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: '#9A3412', marginTop: '2px' }}>{metrics.unassigned}</div>
          </div>
          <div style={{ padding: '8px', backgroundColor: '#FFEDD5', borderRadius: '8px', color: '#9A3412' }}><AlertCircle size={20} /></div>
        </div>

        <div className="card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Control Auditors</div>
            <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--text-primary)', marginTop: '2px' }}>{metrics.auditorsCount}</div>
          </div>
          <div style={{ padding: '8px', backgroundColor: '#E0F2FE', borderRadius: '8px', color: '#0369A1' }}><UserCheck size={20} /></div>
        </div>

        <div className="card" style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Assignment Progress</span>
            <span style={{ fontSize: '14px', fontWeight: '700', color: 'var(--primary)' }}>{metrics.progressPct}% Assigned</span>
          </div>
          <div style={{ width: '100%', height: '8px', backgroundColor: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${metrics.progressPct}%`, height: '100%', backgroundColor: metrics.progressPct === 100 ? '#10B981' : 'var(--primary)', transition: 'width 0.4s ease' }}></div>
          </div>
        </div>
      </div>

      {/* Audit Overview Specifications */}
      <div className="card" style={{ padding: '20px 24px', marginBottom: '24px' }}>
        <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ClipboardList size={18} style={{ color: 'var(--primary)' }} /> Audit Overview Specifications
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', fontSize: '13.5px' }}>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Audit ID</span>
            <strong style={{ color: 'var(--text-primary)' }}>{audit.displayId || audit.id}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Audit Name</span>
            <strong style={{ color: 'var(--text-primary)' }}>{audit.auditName}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Company</span>
            <strong style={{ color: 'var(--text-primary)' }}>{audit.company}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Framework Standard</span>
            <strong style={{ color: 'var(--text-primary)' }}>{audit.framework}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Category / Subcategory</span>
            <strong style={{ color: 'var(--text-primary)' }}>
              {audit.category || '—'}
              {audit.subcategory ? ` / ${audit.subcategory}` : ''}
            </strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Target FY</span>
            <strong style={{ color: 'var(--text-primary)' }}>{audit.targetFY || '—'}</strong>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Assigned Auditor(s)</span>
            <span style={{ color: 'var(--text-primary)', fontWeight: '600' }}>
              {metrics.assignedAuditorsList.length > 0
                ? metrics.assignedAuditorsList.join(', ')
                : audit.auditors?.length > 0
                  ? audit.auditors.join(', ')
                  : 'Unassigned'}
            </span>
          </div>
          <div>
            <span style={{ color: 'var(--text-secondary)', fontSize: '12px', display: 'block', fontWeight: '600' }}>Status</span>
            <span className={`badge ${audit.status === 'Completed' ? 'badge-completed' : audit.status === 'Pending' ? 'badge-pending' : 'badge-in_progress'}`} style={{ marginTop: '2px', display: 'inline-block' }}>
              {audit.status}
            </span>
          </div>
        </div>
      </div>

      {/* Final Report & Admin Approval Section */}
      {(() => {
        const evalTotal = reportSummary?.total_controls ?? metrics.total;
        const evalDone = reportSummary?.evaluated_controls ?? 0;
        const evalPct = evalTotal > 0 ? Math.round((evalDone / evalTotal) * 100) : 0;
        const allEvaluated = Boolean(reportSummary?.all_controls_evaluated);
        const hasApproved = Boolean(reportSummary?.has_approved_report);
        const readyForApproval = Boolean(reportSummary?.ready_for_approval);
        const approvalPill = hasApproved
          ? { label: 'Approved & Released', cls: 'badge-completed' }
          : readyForApproval
            ? { label: 'Ready for Admin Approval', cls: 'badge-in_progress' }
            : allEvaluated
              ? { label: 'All Evaluated — Compile Draft', cls: 'badge-in_progress' }
              : { label: `Evaluation In Progress (${evalDone}/${evalTotal})`, cls: 'badge-pending' };

        return (
          <div className="card" style={{ padding: '20px 24px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <ShieldCheck size={18} style={{ color: 'var(--primary)' }} />
                <h3 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                  Final Report &amp; Admin Approval
                </h3>
                <span className={`badge ${approvalPill.cls}`} style={{ fontSize: '11.5px' }}>
                  {approvalPill.label}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => loadReportData(audit.id)}
                  disabled={loadingReports}
                >
                  <RefreshCw size={13} /> Refresh
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => setPreviewReport(reports[0] || { status: 'Draft' })}
                  disabled={reports.length === 0 && evalDone === 0}
                >
                  <Eye size={13} /> Preview Report
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={handleDownloadReport}
                  disabled={isDownloadingDocx || (reports.length === 0 && evalDone === 0)}
                >
                  <Download size={13} /> {isDownloadingDocx ? 'Downloading...' : 'Download DOCX'}
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={handleCompileDraft}
                  disabled={isCompilingDraft || evalTotal === 0}
                >
                  <FileText size={13} /> {isCompilingDraft ? 'Compiling...' : 'Compile Draft'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px', padding: '12px 16px', backgroundColor: '#F8FAFC', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
              <div style={{ flex: '1 1 260px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '6px' }}>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                    Overall Control Evaluation Readiness
                  </span>
                  <span style={{ fontWeight: '700', color: allEvaluated ? '#15803D' : '#C2410C' }}>
                    {evalDone} / {evalTotal} evaluated ({evalPct}%)
                  </span>
                </div>
                <div style={{ width: '100%', height: '8px', backgroundColor: '#E2E8F0', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ width: `${evalPct}%`, height: '100%', backgroundColor: allEvaluated ? '#10B981' : '#F59E0B', transition: 'width 0.3s ease' }} />
                </div>
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '380px' }}>
                {allEvaluated
                  ? 'All controls across all assigned auditors are evaluated. Approving a report unlocks client download and marks the audit Completed.'
                  : 'Final approval is locked until every mapped control is evaluated (not saved as draft) across all assigned auditors.'}
              </div>
            </div>

            {loadingReports && reports.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                Loading report versions...
              </div>
            ) : reports.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '20px', color: 'var(--text-secondary)', fontSize: '13px', backgroundColor: '#F8FAFC', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                No draft or approved reports compiled yet. An auditor or admin can compile a full-framework draft above.
              </div>
            ) : (
              <div className="table-responsive" style={{ overflowX: 'auto', width: '100%' }}>
                <table className="excel-table auto-layout-table" style={{ width: '100%', minWidth: '780px' }}>
                  <thead>
                    <tr>
                      <th style={{ width: '32%' }}>Report Version</th>
                      <th style={{ width: '15%' }}>Generated</th>
                      <th style={{ width: '10%' }}>Status</th>
                      <th style={{ width: '19%' }}>Approval Sign-Off</th>
                      <th style={{ width: '24%', textAlign: 'center' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((rep) => {
                      const isApproved = String(rep.status || '').toLowerCase() === 'approved';
                      const isBusy = busyReportId === rep.id;
                      return (
                        <tr key={rep.id}>
                          <td style={{ fontWeight: '600', fontSize: '13px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <FileText size={14} style={{ color: 'var(--primary)' }} />
                              {rep.name}
                            </span>
                          </td>
                          <td style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                            {rep.date}
                            {rep.generated_by_name ? ` • by ${rep.generated_by_name}` : ''}
                          </td>
                          <td>
                            <span className={`badge ${isApproved ? 'badge-completed' : 'badge-pending'}`}>
                              {rep.status}
                            </span>
                          </td>
                          <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                            {isApproved ? (
                              rep.approved_by_name ? (
                                <>
                                  <strong>{rep.approved_by_name}</strong>
                                  {rep.approved_at ? ` • ${new Date(rep.approved_at).toLocaleDateString()}` : ''}
                                </>
                              ) : (
                                <span>Legacy approval (pre-admin sign-off)</span>
                              )
                            ) : (
                              <span>Awaiting Admin Approval</span>
                            )}
                          </td>
                          <td className="actions-td" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div className="table-actions-row" style={{ justifyContent: 'center' }}>
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                title="Preview report matrix"
                                onClick={() => setPreviewReport(rep)}
                              >
                                <Eye size={12} /> Preview
                              </button>
                              {!isApproved ? (
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  disabled={!allEvaluated || isBusy}
                                  title={allEvaluated ? 'Approve and release this report to the client' : `Requires all ${evalTotal} controls evaluated (${evalDone}/${evalTotal})`}
                                  onClick={() => handleUpdateReportStatus(rep.id, 'Approved')}
                                >
                                  <ShieldCheck size={12} /> {isBusy ? 'Saving...' : 'Approve'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  disabled={isBusy}
                                  onClick={() => handleUpdateReportStatus(rep.id, 'Draft')}
                                >
                                  <RotateCcw size={12} /> Revoke
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn btn-outline btn-sm"
                                style={{ color: '#DC2626', borderColor: '#FCA5A5' }}
                                disabled={isBusy}
                                title="Delete report"
                                onClick={() => handleDeleteReport(rep.id, rep.status)}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Mapped Controls Section */}
      <div className="card" style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: '700', color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              MAPPED CONTROLS
            </h3>
            <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
              Total Controls: <strong>{metrics.total}</strong> • Assigned: <strong style={{ color: '#166534' }}>{metrics.assigned}</strong> • Unassigned: <strong style={{ color: '#C2410C' }}>{metrics.unassigned}</strong>
            </span>
          </div>
        </div>

        {/* Control Filters */}
        <div style={{ backgroundColor: '#F8FAFC', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '14px 16px', marginBottom: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 240px', backgroundColor: '#FFFFFF', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '6px 12px' }}>
              <Search size={16} style={{ color: 'var(--text-secondary)' }} />
              <input
                type="text"
                placeholder="Search Controls..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '13px', color: 'var(--text-primary)' }}
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery('')} style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--text-secondary)', fontSize: '12px' }}>
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              className={`btn ${isQuickUnassigned ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => {
                setIsQuickUnassigned((prev) => {
                  const next = !prev;
                  setSelectedStatus(next ? 'Unassigned' : 'All');
                  return next;
                });
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12.5px',
                fontWeight: '600',
                padding: '6px 14px',
                borderRadius: '20px',
                borderColor: isQuickUnassigned ? 'var(--primary)' : 'var(--border-color)',
                color: isQuickUnassigned ? '#FFFFFF' : '#C2410C',
                backgroundColor: isQuickUnassigned ? 'var(--primary)' : '#FFF7ED',
              }}
            >
              <Zap size={14} /> Unassigned Controls ({metrics.unassigned})
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
            <div className="custom-multi-select-container" style={{ position: 'relative' }} ref={domainDropdownRef}>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>
                Filter by Domain
              </label>
              <div
                className={`multi-select-box form-input ${isDomainDropdownOpen ? 'focused' : ''}`}
                onClick={() => setIsDomainDropdownOpen(!isDomainDropdownOpen)}
                style={{ justifyContent: 'space-between', cursor: 'pointer', padding: '6px 10px', minHeight: '34px', fontSize: '12.5px', background: '#fff' }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', alignItems: 'center', flex: 1 }}>
                  {selectedDomains.length > 0 ? (
                    selectedDomains.map((dom) => (
                      <span key={dom} className="chip-tag" style={{ margin: 0, padding: '2px 6px', fontSize: '11px' }}>
                        {dom}
                        <button
                          type="button"
                          className="chip-remove-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDomains((prev) => prev.filter((d) => d !== dom));
                          }}
                        >
                          <X size={10} />
                        </button>
                      </span>
                    ))
                  ) : (
                    <span style={{ color: '#94A3B8' }}>All Domains</span>
                  )}
                </div>
                <ChevronDown size={14} style={{ color: 'var(--text-secondary)' }} />
              </div>

              {isDomainDropdownOpen && (
                <div className="multi-select-dropdown-menu" style={{ top: '100%', marginTop: '4px', zIndex: 100 }}>
                  {dynamicDomains.map((d) => {
                    const isSelected = selectedDomains.includes(d);
                    return (
                      <div
                        key={d}
                        className={`multi-select-option ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedDomains((prev) =>
                            isSelected ? prev.filter((item) => item !== d) : [...prev, d]
                          );
                        }}
                      >
                        <span style={{ fontSize: '12.5px' }}>{d}</span>
                        {isSelected && <span style={{ fontSize: '12px', fontWeight: '700' }}>✓</span>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>
                Filter by Category
              </label>
              <select className="form-input" value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} style={{ padding: '6px 10px', fontSize: '12.5px' }}>
                <option value="">All Categories</option>
                {dynamicCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>
                Filter by Assignment Status
              </label>
              <select
                className="form-input"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  if (e.target.value !== 'Unassigned') setIsQuickUnassigned(false);
                }}
                style={{ padding: '6px 10px', fontSize: '12.5px' }}
              >
                <option value="All">All Statuses</option>
                <option value="Assigned">Assigned</option>
                <option value="Unassigned">Unassigned</option>
              </select>
            </div>

            <div>
              <label style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px', display: 'block' }}>
                Filter by Auditor
              </label>
              <select className="form-input" value={selectedAuditorFilter} onChange={(e) => setSelectedAuditorFilter(e.target.value)} style={{ padding: '6px 10px', fontSize: '12.5px' }}>
                <option value="">All Auditors</option>
                {availableAuditors.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
                <option value="Unassigned">Unassigned Only</option>
              </select>
            </div>
          </div>
        </div>

        {/* Bulk Assignment Bar */}
        {selectedControlIds.length > 0 && (
          <div style={{ backgroundColor: '#1E293B', color: '#FFFFFF', padding: '12px 18px', borderRadius: 'var(--radius-md)', marginBottom: '16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ backgroundColor: 'var(--primary)', color: '#FFFFFF', fontWeight: '700', padding: '3px 10px', borderRadius: '12px', fontSize: '12px' }}>
                {selectedControlIds.length} Controls Selected
              </span>
              <span style={{ fontSize: '13px', color: '#CBD5E1' }}>Assign selected controls to an auditor:</span>
            </div>

            <form onSubmit={handleBulkAssignSubmit} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <select
                className="form-input"
                value={bulkAuditor}
                onChange={(e) => setBulkAuditor(e.target.value)}
                style={{ padding: '6px 12px', fontSize: '13px', backgroundColor: '#334155', color: '#FFFFFF', borderColor: '#475569', borderRadius: 'var(--radius-sm)', minWidth: '180px' }}
                required
              >
                <option value="">Assign To Auditor ▼</option>
                {availableAuditors.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
                <option value="Unassigned">Unassign Controls</option>
              </select>

              <button type="submit" className="btn btn-primary" style={{ padding: '6px 14px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <UserCheck size={14} /> Assign Controls
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSelectedControlIds([])}
                style={{ padding: '6px 12px', fontSize: '12px', backgroundColor: 'transparent', color: '#94A3B8', borderColor: '#475569' }}
              >
                Clear
              </button>
            </form>
          </div>
        )}

        {/* Controls Table */}
        {isLoadingControls ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-secondary)' }}>
            <RefreshCw size={28} style={{ animation: 'spin 1s linear infinite', marginBottom: '12px' }} />
            <p style={{ fontSize: '15px', fontWeight: '500' }}>Loading controls from database...</p>
          </div>
        ) : filteredControls.length === 0 && controls.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0', color: 'var(--text-secondary)' }}>
            <ClipboardList size={36} style={{ marginBottom: '12px', opacity: 0.4 }} />
            <p style={{ fontSize: '15px', fontWeight: '500' }}>No controls found for this audit.</p>
            <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Controls are auto-generated when an audit matches controls in the Rulebook.</p>
          </div>
        ) : (
          <div className="table-responsive" style={{ overflowX: 'auto' }}>
            <table className="excel-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid var(--border-color)' }}>
                  <th style={{ width: '40px', textAlign: 'center', padding: '10px' }}>
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={handleSelectAll}
                      style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                    />
                  </th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', fontWeight: '700', fontSize: '12.5px' }}>Control ID</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', fontWeight: '700', fontSize: '12.5px' }}>Control Description</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', fontWeight: '700', fontSize: '12.5px' }}>Domain / Category</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', fontWeight: '700', fontSize: '12.5px' }}>Framework</th>
                  <th style={{ padding: '12px 14px', textAlign: 'left', fontWeight: '700', fontSize: '12.5px' }}>Assigned Auditor</th>
                  <th style={{ padding: '12px 14px', textAlign: 'center', fontWeight: '700', fontSize: '12.5px' }}>Assignment Status</th>
                  <th style={{ padding: '12px 14px', textAlign: 'right', fontWeight: '700', fontSize: '12.5px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredControls.map((ctrl) => {
                  const isSelected = selectedControlIds.includes(ctrl.id);
                  const isAssigned = Boolean(ctrl.assignedAuditorId);

                  return (
                    <tr
                      key={ctrl.id}
                      style={{
                        borderBottom: '1px solid var(--border-color)',
                        backgroundColor: isSelected ? '#EFF6FF' : 'transparent',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <td style={{ textAlign: 'center', padding: '10px' }}>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleControlSelect(ctrl.id)}
                          style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                        />
                      </td>

                      <td style={{ padding: '12px 14px', fontWeight: '600', fontSize: '12.5px', color: 'var(--text-primary)' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {(Array.isArray(ctrl.controlId) ? ctrl.controlId : [ctrl.controlId]).map((rule, idx) => (
                            <span key={idx} style={{ fontFamily: 'monospace', backgroundColor: '#F1F5F9', padding: '2px 8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontSize: '12px', display: 'inline-block', width: 'fit-content' }}>
                              {rule}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', maxWidth: '350px' }}>
                        <div style={{ fontSize: '12.5px', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', whiteSpace: 'normal' }}>
                          {ctrl.description}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', fontSize: '12.5px' }}>
                        <div style={{ fontWeight: '600', color: 'var(--text-primary)', marginBottom: '2px' }}>{ctrl.domain}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {ctrl.category}{ctrl.subcategory ? ` / ${ctrl.subcategory}` : ''}
                        </div>
                      </td>

                      <td style={{ padding: '12px 14px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>{ctrl.framework}</td>

                      <td style={{ padding: '12px 14px', fontSize: '13px' }}>
                        {isAssigned ? (
                          <span className="badge badge-active" style={{ fontSize: '12px', fontWeight: '600', backgroundColor: '#E0F2FE', color: '#0369A1' }}>
                            {ctrl.assignedAuditor}
                          </span>
                        ) : (
                          <span className="badge" style={{ fontSize: '11.5px', backgroundColor: '#FFF7ED', color: '#C2410C', border: '1px solid #FFEDD5' }}>
                            Unassigned
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span className={`badge ${isAssigned ? 'badge-completed' : 'badge-pending'}`} style={{ fontSize: '11.5px', fontWeight: '600' }}>
                          {isAssigned ? 'Assigned' : 'Unassigned'}
                        </span>
                      </td>

                      <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          className="btn btn-outline"
                          onClick={() => handleOpenReassignModal(ctrl)}
                          style={{ padding: '4px 10px', fontSize: '12px', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        >
                          <RefreshCw size={12} /> {isAssigned ? 'Reassign' : 'Assign'}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {filteredControls.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-secondary)', fontSize: '13.5px', fontStyle: 'italic' }}>
                      No controls match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* REASSIGN SINGLE CONTROL MODAL */}
      <Modal isOpen={isReassignModalOpen} onClose={() => setIsReassignModalOpen(false)} title="Reassign Control Auditor">
        {controlToReassign && (
          <form onSubmit={handleConfirmReassign}>
            <div style={{ backgroundColor: 'var(--bg-hover)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '14px', marginBottom: '16px' }}>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '4px' }}>
                Control ID:{' '}
                {Array.isArray(controlToReassign.controlId) && controlToReassign.controlId.length > 0
                  ? controlToReassign.controlId.join(', ')
                  : controlToReassign.controlCode}
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-primary)', marginBottom: '6px' }}>
                {controlToReassign.description}
              </div>
              <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                {controlToReassign.domain} • {controlToReassign.category}
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Current Auditor: </span>
              <strong style={{ fontSize: '13.5px', color: 'var(--text-primary)' }}>
                {controlToReassign.assignedAuditor || 'Unassigned'}
              </strong>
            </div>

            <div className="form-group">
              <label className="form-label">Select New Auditor</label>
              <select className="form-input" value={newAuditorName} onChange={(e) => setNewAuditorName(e.target.value)} required>
                <option value="">Select Auditor ▼</option>
                {availableAuditors.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
                <option value="Unassigned">Unassign Control</option>
              </select>
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsReassignModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <CheckCircle2 size={16} /> Confirm Reassignment
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ReportPreviewModal
        isOpen={Boolean(previewReport)}
        onClose={() => setPreviewReport(null)}
        frameworkId={audit.id}
        companyName={audit.company}
        auditName={audit.auditName}
        report={previewReport?.id ? previewReport : null}
        canApprove={Boolean(reportSummary?.all_controls_evaluated)}
        approveDisabledReason={`Requires all ${reportSummary?.total_controls ?? metrics.total} controls evaluated (${reportSummary?.evaluated_controls ?? 0}/${reportSummary?.total_controls ?? metrics.total})`}
        approving={Boolean(previewReport?.id && busyReportId === previewReport.id)}
        onApprove={(_fwId, repId) => handleUpdateReportStatus(repId, 'Approved')}
        onDownload={() => handleDownloadReport()}
      />
    </div>
  );
}
