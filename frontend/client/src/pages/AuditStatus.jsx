import React, { useState, useEffect } from 'react';
import { useClient } from '../context/ClientContext';
import { Check, Download, FileLock, ShieldCheck, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { downloadAuditReport, getAuditReports } from '../services/api';

export default function AuditStatus() {
  const { controls, currentAudit, clientAudits, switchAudit, assignedAudits, currentUser } = useClient();
  const [activeStep, setActiveStep] = useState(2);
  const [score, setScore] = useState(0);
  const [evaluatedCount, setEvaluatedCount] = useState(0);
  const [downloadError, setDownloadError] = useState('');
  const [hasApprovedReport, setHasApprovedReport] = useState(false);

  const activeAuditObj = (clientAudits || []).find(
    a => (a.audit_name || `${a.audit_type} Assessment`) === currentAudit
  );

  useEffect(() => {
    const fwId = controls?.[0]?.framework_id || controls?.[0]?.frameworkId || activeAuditObj?.id;
    if (!fwId) {
      setHasApprovedReport(false);
      return;
    }
    let mounted = true;
    getAuditReports(fwId)
      .then((list) => {
        if (!mounted) return;
        const approved = Array.isArray(list) && list.some(r => String(r.status || '').trim().toLowerCase() === 'approved');
        setHasApprovedReport(approved);
      })
      .catch(() => {
        if (mounted) setHasApprovedReport(false);
      });
    return () => { mounted = false; };
  }, [controls, activeAuditObj?.id]);

  useEffect(() => {
    const total = controls.length;
    const completed = controls.filter(c => c.status === 'Completed').length;
    const compliant = controls.filter(c => c.complianceStatus === 'Compliant').length;
    const na = controls.filter(c => c.complianceStatus === 'Not Applicable').length;
    const applicable = total - na;
    const inProgress = controls.filter(c => c.status === 'In Progress').length;
    const action = controls.filter(c => c.status === 'Action Required').length;

    const scoreVal = applicable > 0
      ? Math.round((compliant / applicable) * 100)
      : (compliant === total && total > 0 ? 100 : 0);
    setScore(scoreVal);
    setEvaluatedCount(completed);

    if (completed === total && total > 0 && hasApprovedReport) {
      setActiveStep(5);
    } else if (completed === total && total > 0) {
      setActiveStep(4);
    } else if (action === 0 && inProgress > 0) {
      setActiveStep(3);
    } else {
      setActiveStep(2);
    }
  }, [controls, hasApprovedReport]);

  const getStepperLineWidth = () => {
    switch (activeStep) {
      case 1: return '0%';
      case 2: return '20%';
      case 3: return '40%';
      case 4: return '60%';
      case 5: return '80%';
      default: return '20%';
    }
  };

  const handleDownloadReport = async () => {
    setDownloadError('');
    const frameworkId = controls?.[0]?.framework_id || controls?.[0]?.frameworkId || activeAuditObj?.id;
    if (!frameworkId) {
      setDownloadError('No active audit framework found for download.');
      return;
    }
    try {
      await downloadAuditReport(frameworkId);
    } catch (err) {
      setDownloadError(err.message || 'Failed to download compliance report.');
    }
  };

  return (
    <div className="page-container" style={{ maxWidth: '1200px' }}>
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">{currentAudit || 'Audit'} Status Tracking</h1>
          <p className="page-subtitle">Track compliance phases, milestone progress, and final report readiness.</p>
        </div>
      </div>

      {/* Audit Switcher Row */}
      <div className="dashboard-section-card" style={{ padding: '16px 20px', marginBottom: '28px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <span style={{ fontSize: '11px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-secondary)' }}>
          Current Audit
        </span>
        <div style={{ position: 'relative', width: '320px' }}>
          <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', fontSize: '14px' }}>
            {currentAudit.includes('SOC 2') ? '🔑' : currentAudit.includes('SEBI') ? '🛡️' : currentAudit.includes('ISO 27001') ? '📁' : '⚡'}
          </span>
          <select
            className="table-filter-select"
            style={{
              padding: '10px 24px 10px 34px',
              fontSize: '13px',
              fontWeight: '600',
              width: '100%',
              cursor: 'pointer',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-color)',
              backgroundColor: '#FFFFFF',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-sm)'
            }}
            value={currentAudit}
            onChange={(e) => switchAudit(e.target.value)}
          >
            {assignedAudits.map(audit => (
              <option key={audit} value={audit}>{audit}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Stepper Timeline RoadMap Card */}
      <div className="dashboard-section-card" style={{ padding: '40px 32px 32px 32px', marginBottom: '32px' }}>
        <h3 className="section-title" style={{ marginBottom: '24px', textAlign: 'center' }}>Active Audit Phase Roadmap</h3>

        <div className="stepper-container">
          <div className="stepper-line-bg"></div>
          <div className="stepper-line-fill" style={{ width: getStepperLineWidth() }}></div>

          <div className="stepper-step completed">
            <div className="step-node"><Check size={16} /></div>
            <span className="step-label">Scope & Setup</span>
          </div>

          <div className={`stepper-step ${activeStep >= 2 ? (activeStep > 2 ? 'completed' : 'active') : ''}`}>
            <div className="step-node">{activeStep > 2 ? <Check size={16} /> : '2'}</div>
            <span className="step-label">Evidence Gathering</span>
          </div>

          <div className={`stepper-step ${activeStep >= 3 ? (activeStep > 3 ? 'completed' : 'active') : ''}`}>
            <div className="step-node">{activeStep > 3 ? <Check size={16} /> : '3'}</div>
            <span className="step-label">Auditor Review</span>
          </div>

          <div className={`stepper-step ${activeStep >= 4 ? (activeStep > 4 ? 'completed' : 'active') : ''}`}>
            <div className="step-node">{activeStep > 4 ? <Check size={16} /> : '4'}</div>
            <span className="step-label">Admin Approval</span>
          </div>

          <div className={`stepper-step ${activeStep === 5 ? 'completed active' : ''}`}>
            <div className="step-node">{activeStep === 5 ? <Check size={16} /> : '5'}</div>
            <span className="step-label">Final Release</span>
          </div>
        </div>
      </div>

      {/* Balanced 2-Column Phase + Statistics Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '24px',
          alignItems: 'stretch',
          marginBottom: '24px',
        }}
      >
        {/* Left: Current Phase + Structured Timeline */}
        <div
          className="dashboard-section-card"
          style={{ padding: '24px 28px', marginBottom: 0, display: 'flex', flexDirection: 'column' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <h3 className="section-title" style={{ margin: 0, fontSize: '16px' }}>
              {activeStep === 2 && 'Current Phase: Evidence Gathering'}
              {activeStep === 3 && 'Current Phase: Auditor Review'}
              {activeStep === 4 && 'Current Phase: Awaiting Final Approval'}
              {activeStep === 5 && 'Current Phase: Finalized'}
            </h3>
            <span
              className={`badge ${activeStep === 5 ? 'badge-completed' : activeStep === 4 ? 'badge-in_progress' : 'badge-pending'}`}
              style={{ fontSize: '11.5px' }}
            >
              {activeStep === 5 ? 'Completed' : activeStep === 4 ? 'Pending Admin Sign-Off' : 'In Progress'}
            </span>
          </div>

          {activeStep === 2 && (
            <>
              <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', marginBottom: '16px' }}>
                You are currently in the <strong>Evidence Gathering</strong> phase. Upload deliverable files for your {currentAudit} controls so your assigned auditor can begin verification.
              </p>
              <ul style={{ paddingLeft: '18px', fontSize: '12.5px', color: 'var(--text-secondary)', lineHeight: '1.65', marginBottom: '20px' }}>
                <li>Ensure screenshots display parameters clearly with readable dates.</li>
                <li>Monitor observations in the <Link to="/findings" style={{ color: 'var(--primary)', fontWeight: '600' }}>Findings</Link> tab.</li>
                <li>Submit policies in PDF format and supporting logs cleanly.</li>
              </ul>
            </>
          )}

          {activeStep === 3 && (
            <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', marginBottom: '20px' }}>
              Your evidence submissions are undergoing <strong>Auditor Review</strong>. Your assigned CyberAries auditor is evaluating each control and will post feedback if additional documentation is needed.
            </p>
          )}

          {activeStep === 4 && (
            <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', marginBottom: '20px' }}>
              All controls for {currentAudit} have been evaluated. The final audit report is pending review and release by CyberAries Admin.
            </p>
          )}

          {activeStep === 5 && (
            <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', marginBottom: '20px' }}>
              All controls for {currentAudit} have been evaluated and the final audit report has been approved and released by CyberAries. Download it below or from the <Link to="/final-report" style={{ color: 'var(--primary)', fontWeight: '600' }}>Final Report</Link> tab.
            </p>
          )}

          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '16px', marginTop: 'auto' }}>
            <h4 style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '14px' }}>
              Audit Phase History
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', position: 'relative', paddingLeft: '20px' }}>
              <div style={{ position: 'absolute', left: '6px', top: '6px', bottom: '6px', width: '2px', backgroundColor: '#E2E8F0' }} />
              {[
                {
                  show: activeStep >= 5,
                  done: true,
                  title: 'Phase 5: Final report approved & released by CyberAries',
                  meta: 'Completed • CyberAries Admin',
                },
                {
                  show: activeStep >= 4,
                  done: activeStep > 4,
                  title: 'Phase 4: All controls evaluated — report sign-off queue',
                  meta: activeStep > 4 ? 'Completed • System' : 'Active • Awaiting Admin Approval',
                },
                {
                  show: activeStep >= 3,
                  done: activeStep > 3,
                  title: 'Phase 3: Evidence submissions under auditor review',
                  meta: activeStep > 3 ? 'Completed • Auditor' : 'Active • System',
                },
                {
                  show: true,
                  done: activeStep > 2,
                  title: 'Phase 1 & 2: Framework scoped and evidence gathering opened',
                  meta: `${activeAuditObj?.created_at ? new Date(activeAuditObj.created_at).toLocaleDateString() : 'Active Cycle'} • System`,
                },
              ]
                .filter((item) => item.show)
                .map((item, idx) => (
                  <div key={idx} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span
                      style={{
                        position: 'absolute',
                        left: '-19px',
                        top: '5px',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        backgroundColor: item.done ? '#10B981' : '#2563EB',
                        border: '2px solid #FFFFFF',
                        boxShadow: '0 0 0 1px #CBD5E1',
                      }}
                    />
                    <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)', lineHeight: '1.4' }}>
                      {item.title}
                    </span>
                    <span style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                      {item.meta}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>

        {/* Right: Audit Statistics */}
        <div
          className="dashboard-section-card"
          style={{ padding: '24px 28px', marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
        >
          <div>
            <h3 className="section-title" style={{ marginBottom: '16px', fontSize: '16px' }}>Audit Statistics</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Framework</span>
                <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-primary)' }}>{currentAudit || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Controls Evaluated</span>
                <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-primary)' }}>{evaluatedCount} / {controls.length}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Compliance Score</span>
                <span style={{ fontSize: '14px', fontWeight: '700', color: score >= 80 ? '#15803D' : score >= 50 ? '#B45309' : '#DC2626' }}>{score}%</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Client Account</span>
                <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-primary)' }}>{currentUser?.fullName || currentUser?.username || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Target FY</span>
                <span style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-primary)' }}>{activeAuditObj?.target_fy || '—'}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Report Status</span>
                <span className={`badge ${hasApprovedReport ? 'badge-completed' : 'badge-pending'}`} style={{ fontSize: '11.5px' }}>
                  {hasApprovedReport ? 'Released' : 'Locked'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Width Compact Final Compliance Report Action Bar */}
      <div
        className="dashboard-section-card"
        style={{
          padding: '16px 24px',
          marginBottom: 0,
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '16px',
          textAlign: 'left',
          border: hasApprovedReport ? '1px solid #A7F3D0' : '1px dashed var(--border-color)',
          borderLeft: `4px solid ${hasApprovedReport ? '#10B981' : '#94A3B8'}`,
          backgroundColor: hasApprovedReport ? '#ECFDF5' : '#FFFFFF',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: '1 1 auto', minWidth: '240px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: hasApprovedReport ? '#D1FAE5' : '#F1F5F9',
              color: hasApprovedReport ? '#059669' : '#64748B',
              flexShrink: 0,
            }}
          >
            {hasApprovedReport ? <ShieldCheck size={24} /> : activeStep === 4 ? <Clock size={22} /> : <FileLock size={22} />}
          </div>
          <div>
            <h4 style={{ fontSize: '15px', fontWeight: '700', color: hasApprovedReport ? '#065F46' : 'var(--text-primary)', margin: '0 0 4px 0' }}>
              Final Compliance Report (.docx)
            </h4>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.45', margin: 0 }}>
              {hasApprovedReport
                ? 'CyberAries has approved and released the final report. You can download it now.'
                : 'The final DOCX report unlocks only after CyberAries Admin approves and releases it.'}
            </p>
            {downloadError && (
              <div style={{ fontSize: '12px', color: '#DC2626', marginTop: '6px' }}>{downloadError}</div>
            )}
          </div>
        </div>

        <div style={{ flexShrink: 0 }}>
          {hasApprovedReport ? (
            <button className="btn btn-primary" onClick={handleDownloadReport} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Download size={15} /> Download Final Report (.docx)
            </button>
          ) : (
            <button disabled className="btn btn-secondary" style={{ opacity: 0.65, cursor: 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
              <Download size={15} /> Download Report (Locked)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
