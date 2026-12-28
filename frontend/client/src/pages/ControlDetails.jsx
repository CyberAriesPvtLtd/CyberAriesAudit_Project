import React, { useState, useEffect, useRef } from 'react';
import { useClient } from '../context/ClientContext';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Upload,
  FileText,
  Download,
  Trash2,
  Eye,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Info,
  ShieldCheck,
  FileCheck,
  Loader,
  Clock,
  X
} from 'lucide-react';
import { getEvidenceDownloadUrl } from '../services/api';
import Modal from '../components/Modal';
import './ControlDetails.css';

// Helper to derive primary (mandatory) and secondary (supporting/optional) deliverables
const deriveDeliverables = (control) => {
  const rawPrimary = control.primaryEvidence || control.primary_evidence || [];
  const rawSecondary = control.secondaryEvidence || control.secondary_evidence || [];

  let primary = Array.isArray(rawPrimary) ? rawPrimary.filter(Boolean) : (rawPrimary ? [rawPrimary] : []);
  let secondary = Array.isArray(rawSecondary) ? rawSecondary.filter(Boolean) : (rawSecondary ? [rawSecondary] : []);

  // Fallback domain-based deliverables if primary is empty
  if (primary.length === 0 && secondary.length === 0) {
    const domain = (control.domain || control.control_domain || '').toLowerCase();
    const desc = (control.description || control.control_desc || '').toLowerCase();

    if (domain.includes('gv') || domain.includes('govern')) {
      primary = ['Approved Enterprise Cybersecurity Policy Standard', 'Governance Risk Framework Charter'];
      secondary = ['Annual Board / CISO Review Minutes'];
    } else if (desc.includes('mfa') || desc.includes('password') || desc.includes('access') || domain.includes('pr')) {
      primary = ['Access Control Standard Operating Procedure', 'Active Directory MFA & RBAC Configuration Export'];
      secondary = ['Privileged Account Exception Registry'];
    } else if (desc.includes('log') || desc.includes('siem') || domain.includes('de')) {
      primary = ['Centralized SIEM Log Ingestion Architecture', 'Audit Trail Immutability Verification Report'];
      secondary = ['180-Day Log Retention Configuration Export'];
    } else if (domain.includes('rs') || desc.includes('incident')) {
      primary = ['Cyber Incident Response Management Plan', 'SEBI Notification Workflow Standard'];
      secondary = ['Quarterly Incident Drill Workpapers'];
    } else if (domain.includes('rc') || desc.includes('backup') || desc.includes('dr')) {
      primary = ['Disaster Recovery & Business Continuity Plan', 'Automated Backup Restoration Log'];
      secondary = ['Annual DR Drill Sign-off Certificate'];
    } else {
      primary = ['Approved Policy & Procedure Standard', 'System Security Baseline Configuration Artifact'];
      secondary = ['Technical Implementation Audit Workpapers'];
    }
  }

  return { primary, secondary };
};

export default function ControlDetails() {
  const { currentUser, controls, uploadEvidence, deleteEvidence, currentAudit, fetchClientData } = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  // Parse control query ID
  const query = new URLSearchParams(location.search);
  const controlId = query.get('id') || (controls[0]?.id || '');

  const control = controls.find(c => String(c.id) === String(controlId)) || controls[0];

  // Derive separated primary and secondary deliverables
  const { primary, secondary } = control ? deriveDeliverables(control) : { primary: [], secondary: [] };
  const allDeliverables = [...primary, ...secondary];

  // ─── Stepper navigation across controls ─────────────────────────────
  const currentIndex = control ? controls.findIndex(c => String(c.id) === String(control.id)) : -1;
  const prevControl = currentIndex > 0 ? controls[currentIndex - 1] : null;
  const nextControl = currentIndex >= 0 && currentIndex < controls.length - 1 ? controls[currentIndex + 1] : null;
  const completedControlsCount = controls.filter(c => c.status === 'Completed').length;
  const pendingControlsCount = controls.length - completedControlsCount;

  const handleNavigateControl = (targetControl) => {
    if (!targetControl) return;
    navigate(`/control-details?id=${encodeURIComponent(targetControl.id)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ─── Uploaded files state ───────────────────────────────────────
  const buildFilesFromControl = () => {
    if (!control || !control.evidenceFiles) return [];
    return control.evidenceFiles.map((file, idx) => ({
      name: file.name,
      size: file.size,
      date: file.date,
      type: file.type,
      uploadedBy: file.uploadedBy,
      status: file.status || 'Pending Review',
      auditorNotes: file.auditorNotes || file.auditor_notes || '',
      clientFeedback: file.clientFeedback || file.client_feedback || (file.status === 'Rejected' ? (file.auditorNotes || file.auditor_notes || '') : ''),
      requirement: file.requirement || allDeliverables[idx] || (idx < primary.length ? primary[idx] : 'Supporting Deliverable'),
      evidenceItemId: file.evidenceItemId,
    }));
  };

  const [uploadedFiles, setUploadedFiles] = useState(buildFilesFromControl);
  const [fileToReplace, setFileToReplace] = useState(null);

  // Fetch latest data on page load to ensure auditor feedback is fresh
  useEffect(() => {
    if (fetchClientData) {
      fetchClientData();
    }
  }, [fetchClientData]);

  // Sync from control whenever it changes (e.g. after a fresh fetch or navigation)
  useEffect(() => {
    if (control) {
      setUploadedFiles(buildFilesFromControl());
      setActiveReqForUpload(null);
      setErrorMsg('');
      setSuccessNotification(false);
    }
  }, [control?.id, control?.evidenceFiles]);

  // States for upload workflow
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadFileName, setUploadFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewFile, setPreviewFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Track which requirement is being uploaded to (null if generic drag & drop)
  const [activeReqForUpload, setActiveReqForUpload] = useState(null);

  // Show successful upload alert banner
  const [successNotification, setSuccessNotification] = useState(false);

  // If control doesn't exist, redirect back
  useEffect(() => {
    if (!control && controls.length > 0) {
      navigate('/my-audits');
    }
  }, [control, controls.length, navigate]);

  if (!control) return null;

  // ─── Deliverables Mapping Logic ─────────────────────────────────
  const getMatchingFileForDeliverable = (delivName, index, isPrimary) => {
    // 1. Direct match on requirement property
    const directMatch = uploadedFiles.find(f => f.requirement === delivName);
    if (directMatch) return directMatch;

    // 2. Fallback index matching if uploaded generically
    if (isPrimary && index < uploadedFiles.length) {
      return uploadedFiles[index];
    }
    return null;
  };

  const missingPrimaryCount = primary.filter((doc, idx) => !getMatchingFileForDeliverable(doc, idx, true)).length;
  const isAllPrimaryUploaded = missingPrimaryCount === 0;

  // File size formatter
  const formatBytes = (bytes, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // Drag and drop event handlers
  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = async (file) => {
    setErrorMsg('');
    setSuccessNotification(false);

    // Limit to 2MB (2 * 1024 * 1024 bytes) — also enforced by backend & S3 POST policy
    const limit = 2 * 1024 * 1024;
    if (file.size > limit) {
      setErrorMsg('File limit exceeded! The evidence file must not exceed 2 MB in size.');
      return;
    }

    // Allowed extensions: PDF, DOC, DOCX, PNG, JPG, JPEG, ZIP
    const extension = file.name.split('.').pop().toLowerCase();
    const allowedExtensions = ['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'zip'];
    if (!allowedExtensions.includes(extension)) {
      setErrorMsg('Unsupported format! Allowed formats: PDF, DOC, DOCX, PNG, JPG, JPEG, ZIP.');
      return;
    }

    setUploadFileName(file.name);
    setUploading(true);
    setUploadProgress(0);

    const result = await uploadEvidence(control.id, file, (pct) => {
      setUploadProgress(pct);
    });

    setUploading(false);

    if (!result.success) {
      setErrorMsg(result.error || 'Upload failed. Please try again.');
      setActiveReqForUpload(null);
      return;
    }

    // Determine target requirement: active selection > first missing primary > first secondary > generic
    const targetDeliverable = activeReqForUpload ||
      primary.find((doc, idx) => !getMatchingFileForDeliverable(doc, idx, true)) ||
      secondary.find((doc, idx) => !getMatchingFileForDeliverable(doc, idx, false)) ||
      'Mandatory Evidence';

    const newFile = {
      name: file.name,
      size: formatBytes(file.size),
      date: new Date().toISOString().split('T')[0],
      type: extension.toUpperCase(),
      uploadedBy: currentUser?.fullName || 'Client',
      status: 'Pending Review',
      auditorNotes: '',
      requirement: targetDeliverable,
      evidenceItemId: result.evidenceItemId,
    };

    if (fileToReplace) {
      if (fileToReplace.evidenceItemId) {
        try {
          await deleteEvidence(control.id, fileToReplace.evidenceItemId);
        } catch (delErr) {
          console.error('[CyberAries] Failed to delete replaced file:', delErr);
        }
      }
      setUploadedFiles(prevFiles => prevFiles.map(f => {
        if (f.evidenceItemId === fileToReplace.evidenceItemId || f.name === fileToReplace.name) {
          return newFile;
        }
        return f;
      }));
      setFileToReplace(null);
    } else {
      setUploadedFiles(prevFiles => [...prevFiles, newFile]);
    }

    setSuccessNotification(true);
    setActiveReqForUpload(null);
  };

  const triggerFileSelect = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleUploadForDeliverable = (delivName) => {
    setActiveReqForUpload(delivName);
    setFileToReplace(null);
    triggerFileSelect();
  };

  const handleReuploadClick = (fileItem) => {
    setActiveReqForUpload(fileItem.requirement || 'Reuploaded Evidence');
    setFileToReplace(fileItem);
    triggerFileSelect();
  };

  const handleDeleteFile = async (fileItem) => {
    setErrorMsg('');
    try {
      await deleteEvidence(control.id, fileItem.evidenceItemId);
      const updated = uploadedFiles.filter(f => f.evidenceItemId !== fileItem.evidenceItemId);
      setUploadedFiles(updated);
      setSuccessNotification(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || 'Failed to delete evidence file.');
    }
  };

  // ─── Preview: fetch real presigned URL from MinIO ───────────────
  const handlePreviewFile = async (fileItem) => {
    setPreviewFile(fileItem);
    setPreviewOpen(true);
    setPreviewUrl(null);
    setPreviewLoading(true);

    if (fileItem.evidenceItemId) {
      try {
        const result = await getEvidenceDownloadUrl(fileItem.evidenceItemId);
        setPreviewUrl(result.download_url);
      } catch (err) {
        console.error('[CyberAries] Failed to get preview URL:', err.message);
      }
    }
    setPreviewLoading(false);
  };

  // ─── Download presigned URL ─────────────────────────────────────
  const handleDownloadFile = async (fileItem) => {
    if (!fileItem.evidenceItemId) {
      alert('No backend reference for this file. Download unavailable.');
      return;
    }

    try {
      const result = await getEvidenceDownloadUrl(fileItem.evidenceItemId);
      window.open(result.download_url, '_blank');
    } catch (err) {
      console.error('[CyberAries] Download failed:', err.message);
      alert('Failed to generate download link. Please try again.');
    }
  };

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Completed': return 'badge badge-completed';
      case 'In Progress': return 'badge badge-in_progress';
      case 'Action Required': return 'badge badge-action-required';
      default: return 'badge';
    }
  };

  const renderEvidenceStatusBadge = (status) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="badge badge-completed" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#E6F4EA', color: '#137333', border: '1px solid #A3E635' }}>
            <FileCheck size={12} /> Approved
          </span>
        );
      case 'Rejected':
        return (
          <span className="badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#FCE8E6', color: '#C5221F', border: '1px solid #FCA5A5' }}>
            <AlertTriangle size={12} /> Rejected
          </span>
        );
      case 'Pending Review':
      case 'Pending':
      default:
        return (
          <span className="badge badge-in_progress" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#FEF7E0', color: '#B06000', border: '1px solid #FDE68A' }}>
            <Clock size={12} /> Pending Review
          </span>
        );
    }
  };

  const isPreviewable = (mimeOrExt) => {
    if (!mimeOrExt) return false;
    const lower = mimeOrExt.toLowerCase();
    return ['pdf', 'png', 'jpg', 'jpeg', 'image/png', 'image/jpeg', 'application/pdf'].includes(lower);
  };

  return (
    <div className="page-container">
      {/* ─── Top Navigation Bar with Breadcrumb and Control Stepper ─── */}
      <div className="cd-nav-bar">
        <div className="cd-breadcrumb">
          <Link to="/my-audits" state={{ viewMode: 'controls' }} className="cd-breadcrumb-link">
            <ArrowLeft size={14} /> Back to Requirements List
          </Link>
          <span className="cd-breadcrumb-separator">/</span>
          <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>Controls</span>
          <span className="cd-breadcrumb-separator">/</span>
          <span className="cd-breadcrumb-current">{control.standard || control.id}</span>
        </div>

        {/* Stepper Navigation */}
        <div className="cd-stepper-nav">
          <button
            type="button"
            className="btn btn-secondary cd-stepper-btn"
            onClick={() => handleNavigateControl(prevControl)}
            disabled={!prevControl}
            title={prevControl ? `Previous: ${prevControl.standard || prevControl.id}` : 'First control'}
          >
            <ChevronLeft size={16} /> Prev Control
          </button>

          <div className="cd-stepper-info-pill">
            <strong>Control {currentIndex >= 0 ? currentIndex + 1 : 1} of {controls.length}</strong>
            <span className="cd-stepper-divider">•</span>
            <span style={{ color: '#137333', fontWeight: 600 }}>{completedControlsCount} Completed</span>
            <span className="cd-stepper-divider">•</span>
            <span style={{ color: '#B06000', fontWeight: 600 }}>{pendingControlsCount} In Progress</span>
          </div>

          <button
            type="button"
            className="btn btn-secondary cd-stepper-btn"
            onClick={() => handleNavigateControl(nextControl)}
            disabled={!nextControl}
            title={nextControl ? `Next: ${nextControl.standard || nextControl.id}` : 'Last control'}
          >
            Next Control <ChevronRight size={16} />
          </button>
        </div>
      </div>

      {/* ─── Control Header Card ───────────────────────────────────── */}
      <div className="cd-control-card">
        <div className="cd-control-header">
          <div>
            <h1 className="cd-control-title">{control.name}</h1>
            <div className="cd-control-meta">
              <span>Standard: <strong>{control.standard || control.id}</strong></span>
              <span>•</span>
              <span>Domain: <strong>{control.domain || '-'}</strong></span>
              {control.frameworkCategory && (
                <>
                  <span>•</span>
                  <span>Category: <strong>{control.frameworkCategory}</strong></span>
                </>
              )}
            </div>
          </div>
          <span className={getStatusBadgeClass(control.status)} style={{ fontSize: '13px', padding: '5px 14px' }}>
            {control.status}
          </span>
        </div>

        <p className="cd-desc-text">
          <strong style={{ color: 'var(--text-primary)' }}>Control Objective:</strong> {control.description}
        </p>
      </div>

      {/* ─── Deliverables Section: Clear Primary vs Secondary Distinction ─── */}
      <div className="cd-deliverables-card">
        <div className="cd-deliverables-header-row">
          <h2 className="cd-deliverables-title">
            <FileText size={18} color="var(--primary)" /> Evidence Deliverables & Requirement Specifications
          </h2>
          <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)' }}>
            {uploadedFiles.length} File(s) Uploaded
          </span>
        </div>

        {/* Compliance Readiness Banner */}
        {isAllPrimaryUploaded ? (
          <div className="cd-readiness-banner complete">
            <CheckCircle2 size={18} color="#16A34A" style={{ flexShrink: 0 }} />
            <div>
              <strong>All Mandatory Primary Deliverables Uploaded:</strong> Core regulatory documentation has been satisfied for this control. You may optionally submit secondary corroborating evidence below to strengthen your audit posture.
            </div>
          </div>
        ) : (
          <div className="cd-readiness-banner pending">
            <AlertCircle size={18} color="#DC2626" style={{ flexShrink: 0 }} />
            <div>
              <strong>Action Required ({missingPrimaryCount} Mandatory Deliverable{missingPrimaryCount > 1 ? 's' : ''} Pending):</strong> Regulatory frameworks require mandatory primary artifacts to be submitted for compliance evaluation. Please upload the required documents marked below.
            </div>
          </div>
        )}

        {/* 1. PRIMARY EVIDENCE (MANDATORY) */}
        <div className="cd-tier-block">
          <div className="cd-tier-header">
            <div className="cd-tier-badge-group">
              <span className="cd-badge-primary">PRIMARY DELIVERABLES</span>
              <span className="cd-badge-mandatory">MANDATORY FOR COMPLIANCE</span>
            </div>
            <span style={{ fontSize: '11.5px', fontWeight: 600, color: isAllPrimaryUploaded ? '#16A34A' : '#DC2626' }}>
              {primary.length - missingPrimaryCount} of {primary.length} Mandatory Uploaded
            </span>
          </div>
          <p className="cd-tier-desc">
            Mandatory regulatory artifacts required to substantiate compliance. Compliance evaluation requires these documents.
          </p>

          <div className="cd-deliverable-cards-list">
            {primary.map((doc, idx) => {
              const matchedFile = getMatchingFileForDeliverable(doc, idx, true);
              const isProvided = !!matchedFile;

              return (
                <div
                  key={`primary-${idx}`}
                  className={`cd-deliverable-card ${isProvided ? 'uploaded' : 'missing-mandatory'}`}
                >
                  <div className="cd-deliverable-info">
                    <div className={`cd-deliverable-icon-box ${isProvided ? 'green' : 'red'}`}>
                      {isProvided ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div className="cd-deliverable-name" title={doc}>{doc}</div>
                      <div className="cd-deliverable-status-tag">
                        {isProvided ? (
                          <span style={{ color: '#16A34A', fontWeight: 600 }}>
                            ✓ Uploaded: {matchedFile.name} ({matchedFile.size}) • {matchedFile.status}
                          </span>
                        ) : (
                          <span style={{ color: '#DC2626', fontWeight: 600 }}>
                            ⚠ Mandatory Deliverable Missing
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <button
                      type="button"
                      className={`btn ${isProvided ? 'btn-secondary' : 'btn-primary'}`}
                      style={{ fontSize: '12px', padding: '6px 12px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }}
                      onClick={() => handleUploadForDeliverable(doc)}
                    >
                      <Upload size={13} /> {isProvided ? 'Replace File' : 'Upload Document'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 2. SECONDARY EVIDENCE (SUPPORTING / OPTIONAL) */}
        {secondary.length > 0 && (
          <div className="cd-tier-block" style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid var(--border-color)' }}>
            <div className="cd-tier-header">
              <div className="cd-tier-badge-group">
                <span className="cd-badge-secondary">SECONDARY DELIVERABLES</span>
                <span className="cd-badge-optional">SUPPORTING / OPTIONAL</span>
              </div>
              <span style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-secondary)' }}>
                {secondary.filter((doc, idx) => !!getMatchingFileForDeliverable(doc, idx, false)).length} of {secondary.length} Provided
              </span>
            </div>
            <p className="cd-tier-desc">
              Supplementary documentation, registers, or periodic logs that corroborate primary enforcement. Optional if mandatory primary evidence is complete.
            </p>

            <div className="cd-deliverable-cards-list">
              {secondary.map((doc, idx) => {
                const matchedFile = getMatchingFileForDeliverable(doc, idx, false);
                const isProvided = !!matchedFile;

                return (
                  <div
                    key={`secondary-${idx}`}
                    className={`cd-deliverable-card ${isProvided ? 'uploaded' : 'missing-secondary'}`}
                  >
                    <div className="cd-deliverable-info">
                      <div className={`cd-deliverable-icon-box ${isProvided ? 'green' : 'slate'}`}>
                        {isProvided ? <CheckCircle2 size={16} /> : <Info size={16} />}
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div className="cd-deliverable-name" title={doc}>{doc}</div>
                        <div className="cd-deliverable-status-tag">
                          {isProvided ? (
                            <span style={{ color: '#16A34A', fontWeight: 600 }}>
                              ✓ Uploaded: {matchedFile.name} ({matchedFile.size}) • {matchedFile.status}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>
                              Optional Supporting Artifact (Not mandatory)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ fontSize: '12px', padding: '6px 12px', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: '6px' }}
                        onClick={() => handleUploadForDeliverable(doc)}
                      >
                        <Upload size={13} /> {isProvided ? 'Replace File' : 'Upload Supporting File'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ─── Evidence Upload & Vetting Section ────────────────────── */}
      <div className="dashboard-section-card" style={{ padding: '24px' }}>
        <h3 className="section-title" style={{ fontSize: '15px', marginBottom: '16px' }}>Evidence Upload & Vetting</h3>

        {errorMsg && (
          <div className="error-message" style={{ marginBottom: '16px' }}>
            <AlertTriangle size={16} style={{ display: 'inline', marginRight: '8px', verticalAlign: 'text-bottom' }} />
            {errorMsg}
          </div>
        )}

        {successNotification && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', backgroundColor: '#E6F4EA', border: '1px solid #A3E635', color: '#137333', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '13.5px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: '600' }}>
              <ShieldCheck size={16} />
              <span>Evidence uploaded successfully.</span>
            </div>
            <span style={{ fontSize: '12px', color: '#137333', marginLeft: '24px' }}>Your auditor will review the submitted document.</span>
          </div>
        )}

        {/* Uploaded Evidence Table */}
        <div style={{ marginBottom: '24px' }}>
          <h4 style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Uploaded Evidence ({uploadedFiles.length})
          </h4>

          {uploadedFiles.length > 0 ? (
            <div className="excel-table-container" style={{ margin: 0 }}>
              <div className="table-scrollable">
                <table className="excel-table">
                  <thead>
                    <tr>
                      <th>File Name</th>
                      <th>Requirement Mapping</th>
                      <th>File Type</th>
                      <th>File Size</th>
                      <th>Uploaded Date</th>
                      <th>Uploaded By</th>
                      <th>Status</th>
                      <th style={{ width: '160px' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uploadedFiles.map((file, idx) => {
                      const isPrimaryReq = primary.includes(file.requirement);
                      return (
                        <React.Fragment key={`${file.name}-${idx}`}>
                          <tr style={file.status === 'Rejected' ? { borderBottom: 'none' } : {}}>
                            <td style={{ fontWeight: '600', color: 'var(--text-primary)' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <FileText size={16} style={{ color: 'var(--primary)', flexShrink: 0 }} />
                                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }} title={file.name}>
                                  {file.name}
                                </span>
                              </div>
                            </td>
                            <td>
                              <span style={{
                                fontSize: '11px',
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: '4px',
                                backgroundColor: isPrimaryReq ? '#EFF6FF' : '#F8FAFC',
                                color: isPrimaryReq ? '#1D4ED8' : '#475569',
                                border: `1px solid ${isPrimaryReq ? '#BFDBFE' : '#E2E8F0'}`,
                                display: 'inline-block',
                                maxWidth: '240px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap'
                              }} title={file.requirement}>
                                {isPrimaryReq ? '★ Mandatory: ' : 'Supporting: '}{file.requirement}
                              </span>
                            </td>
                            <td>
                              <span style={{ fontSize: '11.5px', padding: '2px 6px', backgroundColor: 'var(--bg-main)', borderRadius: 'var(--radius-sm)', fontWeight: '600', color: 'var(--text-secondary)' }}>
                                {file.type}
                              </span>
                            </td>
                            <td>{file.size}</td>
                            <td>{file.date}</td>
                            <td>{file.uploadedBy}</td>
                            <td>
                              {renderEvidenceStatusBadge(file.status)}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '8px', whiteSpace: 'nowrap' }}>
                                <button 
                                  className="btn btn-secondary" 
                                  style={{ padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  onClick={() => handlePreviewFile(file)}
                                  title="Preview"
                                >
                                  <Eye size={16} />
                                </button>

                                <button
                                  className="btn btn-secondary"
                                  style={{ padding: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  onClick={() => handleDownloadFile(file)}
                                  title="Download"
                                >
                                  <Download size={16} />
                                </button>

                                <button
                                  className="btn btn-secondary"
                                  style={{ padding: '8px', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                                  onClick={() => {
                                    if (confirm(`Are you sure you want to delete "${file.name}"?`)) {
                                      handleDeleteFile(file);
                                    }
                                  }}
                                  title="Delete"
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Rejected Alert Box below evidence item with Auditor Feedback and Reupload option */}
                          {file.status === 'Rejected' && (
                            <tr key={`rejected-alert-${idx}`}>
                              <td colSpan={8} style={{ padding: '8px 16px 16px 16px', backgroundColor: 'var(--bg-card, #FFF)' }}>
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  backgroundColor: '#FEF2F2',
                                  border: '1px solid #FCA5A5',
                                  borderRadius: '8px',
                                  padding: '12px 16px',
                                  gap: '16px'
                                }}>
                                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px', flex: 1 }}>
                                    <AlertTriangle size={20} style={{ color: '#C5221F', marginTop: '2px', flexShrink: 0 }} />
                                    <div>
                                      <div style={{ fontWeight: '700', fontSize: '13.5px', color: '#991B1B', marginBottom: '2px' }}>
                                        Evidence Rejected by Auditor
                                      </div>
                                      <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.4' }}>
                                        <strong style={{ color: '#991B1B' }}>Auditor Feedback:</strong> <span style={{ color: '#1F2937', fontWeight: '500' }}>{file.clientFeedback || file.client_feedback || (file.status === 'Rejected' && (file.auditorNotes || file.auditor_notes)) || 'Auditor rejected this evidence. Please re-upload corrected documentation.'}</span>
                                      </div>
                                    </div>
                                  </div>
                                  <button
                                    className="btn btn-primary"
                                    style={{
                                      backgroundColor: '#C5221F',
                                      borderColor: '#C5221F',
                                      whiteSpace: 'nowrap',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      padding: '8px 14px',
                                      fontSize: '12.5px',
                                      flexShrink: 0
                                    }}
                                    onClick={() => handleReuploadClick(file)}
                                  >
                                    <Upload size={14} /> Reupload Evidence
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div style={{ padding: '20px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', textAlign: 'center', backgroundColor: 'var(--bg-hover)', color: 'var(--text-secondary)', fontSize: '13px' }}>
              No evidence files submitted yet.
            </div>
          )}
        </div>

        {/* Evidence Upload Area Section */}
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '20px' }}>
          <h4 style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Evidence Upload Area
          </h4>

          {/* Active target banner if user clicked upload for a specific deliverable */}
          {activeReqForUpload && (
            <div className="cd-active-upload-target">
              <div>
                <strong>Targeting Requirement:</strong> {activeReqForUpload}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setActiveReqForUpload(null)}
                style={{ padding: '3px 8px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <X size={12} /> Clear (General Upload)
              </button>
            </div>
          )}

          {uploading ? (
            /* Upload Progress Indicator */
            <div className="upload-progress-container">
              <div className="dropzone-icon" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                <Upload size={24} />
              </div>
              <div className="upload-progress-info">
                <span className="upload-progress-name">Uploading: {uploadFileName} {activeReqForUpload && `(For: ${activeReqForUpload})`}</span>
                <div className="progress-bar-track">
                  <div className="progress-bar-fill" style={{ width: `${uploadProgress}%` }}></div>
                </div>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{uploadProgress}% completed</span>
              </div>
            </div>
          ) : (
            /* Drag and Drop Box */
            <div
              className={`dropzone ${dragActive ? 'dragover' : ''}`}
              onDragEnter={handleDrag}
              onDragOver={handleDrag}
              onDragLeave={handleDrag}
              onDrop={handleDrop}
              onClick={triggerFileSelect}
            >
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleFileChange}
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.zip"
              />
              <div className="dropzone-icon">
                <Upload size={24} />
              </div>
              <span className="dropzone-text">Drag & Drop files here or click to upload</span>
              <span className="dropzone-hint">Allowed formats: PDF, DOC, DOCX, PNG, JPG, JPEG, ZIP (Maximum file size: 2 MB)</span>
            </div>
          )}
        </div>
      </div>

      {/* ─── Bottom Navigation Stepper ─── */}
      <div className="cd-bottom-nav-bar">
        <button
          type="button"
          className="btn btn-secondary cd-stepper-btn"
          onClick={() => handleNavigateControl(prevControl)}
          disabled={!prevControl}
        >
          <ChevronLeft size={16} /> Prev Control ({prevControl ? (prevControl.standard || prevControl.id) : 'Start'})
        </button>

        <div className="cd-stepper-info-pill">
          <span>Control {currentIndex >= 0 ? currentIndex + 1 : 1} of {controls.length}</span>
        </div>

        <button
          type="button"
          className="btn btn-primary cd-stepper-btn"
          onClick={() => handleNavigateControl(nextControl)}
          disabled={!nextControl}
        >
          Next Control ({nextControl ? (nextControl.standard || nextControl.id) : 'End'}) <ChevronRight size={16} />
        </button>
      </div>

      {/* Real Document Preview Modal */}
      <Modal
        isOpen={previewOpen}
        title={`File Preview: ${previewFile?.name}`}
        onClose={() => { setPreviewOpen(false); setPreviewUrl(null); }}
      >
        <div style={{ backgroundColor: '#F8F9FA', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', padding: '16px', minHeight: '400px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          {previewLoading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <Loader size={32} style={{ color: 'var(--primary)', animation: 'spin 1s linear infinite' }} />
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Loading preview...</span>
            </div>
          ) : previewUrl && isPreviewable(previewFile?.type) ? (
            previewFile?.type === 'PDF' ? (
              <iframe
                src={previewUrl}
                title={previewFile?.name}
                style={{ width: '100%', height: '500px', border: 'none', borderRadius: 'var(--radius-sm)' }}
              />
            ) : (
              <img
                src={previewUrl}
                alt={previewFile?.name}
                style={{ maxWidth: '100%', maxHeight: '500px', borderRadius: 'var(--radius-sm)', objectFit: 'contain' }}
              />
            )
          ) : previewUrl ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <FileText size={48} style={{ color: 'var(--primary)' }} />
              <h4 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>{previewFile?.name}</h4>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '360px', lineHeight: '1.5' }}>
                This file type ({previewFile?.type}) cannot be previewed inline. Use the button below to open it in a new tab.
              </p>
              <button
                className="btn btn-primary"
                style={{ padding: '8px 16px', fontSize: '13px' }}
                onClick={() => window.open(previewUrl, '_blank')}
              >
                <Download size={14} /> Open in New Tab
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
              <FileText size={48} style={{ color: 'var(--primary)' }} />
              <h4 style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-primary)' }}>{previewFile?.name}</h4>
              <p style={{ fontSize: '12px', color: 'var(--text-secondary)', maxWidth: '360px', lineHeight: '1.5' }}>
                <strong>Requirement Mapping:</strong> {previewFile?.requirement}<br />
                <strong>Size:</strong> {previewFile?.size} | <strong>Uploaded On:</strong> {previewFile?.date}<br /><br />
                Preview is not available for this file at the moment.
              </p>
            </div>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '16px' }}>
          {previewUrl && (
            <button
              className="btn btn-primary"
              onClick={() => window.open(previewUrl, '_blank')}
            >
              <Download size={14} /> Download
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => { setPreviewOpen(false); setPreviewUrl(null); }}>Close Preview</button>
        </div>
      </Modal>
    </div>
  );
}
