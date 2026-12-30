import React, { useState, useEffect } from 'react';
import { useClient } from '../context/ClientContext';
import { Download, Lock, Unlock, FileText } from 'lucide-react';
import { downloadAuditReport, getAuditReports } from '../services/api';

export default function FinalReport() {
  const { controls, currentAudit, switchAudit, assignedAudits, clientAudits, currentUser } = useClient();
  const [unlocked, setUnlocked] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [reports, setReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const resolveFrameworkId = () => {
    let frameworkId = controls?.[0]?.framework_id || controls?.[0]?.frameworkId;
    if (!frameworkId && clientAudits) {
      const matched = clientAudits.find(f => (f.audit_name || `${f.audit_type} Assessment`) === currentAudit);
      frameworkId = matched?.id;
    }
    return frameworkId;
  };

  useEffect(() => {
    const hasApproved = reports.some(r => String(r.status || '').trim().toLowerCase() === 'approved');
    setUnlocked(hasApproved);
  }, [reports]);

  useEffect(() => {
    const fwId = resolveFrameworkId();
    if (!fwId) {
      setReports([]);
      return;
    }
    let mounted = true;
    const loadReports = async () => {
      setLoadingReports(true);
      try {
        const list = await getAuditReports(fwId);
        if (mounted) {
          setReports(Array.isArray(list) ? list : []);
        }
      } catch {
        if (mounted) setReports([]);
      } finally {
        if (mounted) setLoadingReports(false);
      }
    };
    loadReports();
    return () => { mounted = false; };
  }, [currentAudit, clientAudits, controls]);

  const handleDownloadFinalReport = async (explicitFwId = null) => {
    setErrorMsg('');
    const frameworkId = explicitFwId || resolveFrameworkId();
    if (!frameworkId) {
      setErrorMsg('No audit framework found for the selected audit.');
      return;
    }
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadAuditReport(frameworkId);
    } catch (err) {
      setErrorMsg(err.message || 'Failed to download final report.');
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">{currentAudit || 'Compliance'} Reports</h1>
          <p className="page-subtitle">Access and download your company's finalized DOCX compliance audit reports.</p>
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

      {errorMsg && (
        <div style={{ padding: '12px 16px', marginBottom: '20px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px', fontSize: '13.5px' }}>
          {errorMsg}
        </div>
      )}

      {/* Active Report Status Banner */}
      <div
        className="dashboard-section-card"
        style={{
          padding: '24px',
          borderLeft: `4px solid ${unlocked ? '#10B981' : 'var(--primary)'}`,
          backgroundColor: unlocked ? '#E6F4EA' : 'var(--primary-light)',
          marginBottom: '32px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '20px'
        }}
      >
        <div style={{ flex: 1, minWidth: '250px' }}>
          <h4
            style={{
              color: unlocked ? '#137333' : 'var(--primary)',
              fontSize: '16px',
              fontWeight: '700',
              marginBottom: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}
          >
            {unlocked ? <Unlock size={18} style={{ color: '#137333' }} /> : <Lock size={18} />}
            <span>{currentAudit || 'Audit'} Report</span>
          </h4>
          <p style={{ fontSize: '13px', color: 'var(--text-primary)', lineHeight: '1.5' }}>
            {unlocked ? (
              <span>This audit report has received <strong>final approval from CyberAries</strong> and is ready to download (.docx).</span>
            ) : (
              <span>This audit report is currently <strong>locked</strong>. It unlocks only after CyberAries Admin approves and releases the final report.</span>
            )}
          </p>
        </div>

        <div>
          {unlocked ? (
            <button
              className="btn btn-primary"
              onClick={() => handleDownloadFinalReport()}
              disabled={isDownloading}
              style={{ opacity: isDownloading ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <Download size={14} /> {isDownloading ? 'Downloading...' : 'Download Final Report (.docx)'}
            </button>
          ) : (
            <button
              disabled
              className="btn btn-secondary"
              style={{ opacity: 0.6, cursor: 'not-allowed' }}
            >
              <Download size={14} /> Download Report (Locked)
            </button>
          )}
        </div>
      </div>

      {/* Live Reports List from Backend */}
      <h3 className="section-title" style={{ marginBottom: '16px', fontSize: '18px' }}>Generated Audit Reports</h3>

      <div className="excel-table-container">
        <div className="table-scrollable" style={{ overflowX: 'auto', width: '100%' }}>
          <table className="excel-table historical-reports-table" style={{ minWidth: '800px', width: '100%' }}>
            <thead>
              <tr>
                <th>Report Name</th>
                <th>Framework</th>
                <th>Organization</th>
                <th>Generated Date</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {loadingReports ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '24px', color: 'var(--text-secondary)' }}>
                    Loading reports...
                  </td>
                </tr>
              ) : reports.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '28px', color: 'var(--text-secondary)' }}>
                    No generated reports available yet for {currentAudit || 'this framework'}.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{r.name || r.filename || r.file_name || 'Audit_Report.docx'}</td>
                    <td>{currentAudit}</td>
                    <td>{currentUser?.companyName || '—'}</td>
                    <td>{r.date || (r.created_at ? new Date(r.created_at).toLocaleDateString() : '—')}</td>
                    <td>
                      <span className={`badge ${r.status === 'Approved' ? 'badge-completed' : 'badge-pending'}`}>
                        {r.status || 'Generated'}
                      </span>
                    </td>
                    <td>
                      <button
                        onClick={() => handleDownloadFinalReport(r.framework_id)}
                        className="btn btn-secondary"
                        style={{ padding: '6px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                        disabled={isDownloading}
                      >
                        <FileText size={12} /> Download .docx
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
