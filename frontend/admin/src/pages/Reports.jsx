import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import { Download, FileText, AlertCircle } from 'lucide-react';

export default function Reports() {
  const { companies, audits, rulebook } = useApp();
  const [reportsByAudit, setReportsByAudit] = useState({});
  const [loadingReports, setLoadingReports] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    const loadReports = async () => {
      if (!audits || audits.length === 0) {
        setReportsByAudit({});
        return;
      }
      setLoadingReports(true);
      try {
        const entries = await Promise.all(
          audits.map(async (audit) => {
            try {
              const list = await api.getAuditReports(audit.id);
              return [audit.id, Array.isArray(list) ? list : []];
            } catch {
              return [audit.id, []];
            }
          })
        );
        if (active) {
          setReportsByAudit(Object.fromEntries(entries));
        }
      } finally {
        if (active) setLoadingReports(false);
      }
    };
    loadReports();
    return () => {
      active = false;
    };
  }, [audits]);

  const handleDownloadDocx = async (frameworkId) => {
    setErrorMsg('');
    setDownloadingId(frameworkId);
    try {
      await api.downloadAuditReport(frameworkId);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to download DOCX report.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleExportSummaryCSV = () => {
    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Audit ID', 'Audit Name', 'Company', 'Framework', 'Target FY', 'Status', 'Approved Reports'];
    const rows = audits.map((a) =>
      [
        a.id,
        a.auditName,
        a.company,
        a.framework,
        a.targetFY,
        a.status,
        (reportsByAudit[a.id] || []).length,
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Audit_Reports_Summary_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const totalControlsInRulebook = rulebook.length;
  const completedAudits = audits.filter((a) => a.status === 'Completed').length;
  const totalGeneratedReports = Object.values(reportsByAudit).reduce((sum, list) => sum + list.length, 0);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Reports & Audit Registry</h1>
          <p className="page-subtitle">Live audit coverage, master rulebook control count, and generated DOCX reports.</p>
        </div>
        <div style={{ display: 'flex', gap: '12px' }}>
          <button className="btn btn-secondary" onClick={() => window.print()}>
            <FileText size={16} /> Print Summary
          </button>
          <button className="btn btn-primary" onClick={handleExportSummaryCSV}>
            <Download size={16} /> Export Summary CSV
          </button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px', fontSize: '13.5px' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Metrics */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Registered Companies</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: 'var(--primary)' }}>{companies.length}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Organizations onboarded in PostgreSQL.</p>
        </div>

        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Master Rulebook Controls</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: '#1E293B' }}>{totalControlsInRulebook}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Active controls across loaded frameworks.</p>
        </div>

        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Approved DOCX Reports</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: '#10B981' }}>{totalGeneratedReports}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {completedAudits} of {audits.length} audits marked Completed.
          </p>
        </div>
      </div>

      {/* Live Audits & Downloadable DOCX Reports */}
      <div className="dashboard-section-card">
        <div className="section-header">
          <span className="section-title">Audit Frameworks & Generated DOCX Reports</span>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {loadingReports ? 'Loading reports...' : `${audits.length} audits`}
          </span>
        </div>
        <table className="excel-table">
          <thead>
            <tr>
              <th>Audit ID</th>
              <th>Company</th>
              <th>Audit Name</th>
              <th>Framework</th>
              <th>Target FY</th>
              <th>Status</th>
              <th>Reports</th>
              <th style={{ textAlign: 'right' }}>DOCX</th>
            </tr>
          </thead>
          <tbody>
            {audits.length === 0 ? (
              <tr>
                <td colSpan="8" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                  No audits scheduled yet.
                </td>
              </tr>
            ) : (
              audits.map((a) => {
                const fwReports = reportsByAudit[a.id] || [];
                const latest = fwReports[0];
                return (
                  <tr key={a.id}>
                    <td style={{ fontWeight: '600' }}>{a.id}</td>
                    <td style={{ fontWeight: '500' }}>{a.company}</td>
                    <td>{a.auditName}</td>
                    <td>{a.framework}{a.category ? ` — ${a.category}` : ''}</td>
                    <td>{a.targetFY}</td>
                    <td>
                      <span className={`badge ${a.status === 'Completed' ? 'badge-completed' : a.status === 'Pending' ? 'badge-pending' : 'badge-in_progress'}`}>
                        {a.status}
                      </span>
                    </td>
                    <td>
                      {latest ? (
                        <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                          {fwReports.length} approved version(s) • Latest: <strong>{latest.status}</strong> ({latest.date})
                        </span>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Awaiting auditor approval</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {latest ? (
                        <button
                          className="btn btn-secondary"
                          style={{ padding: '4px 10px', fontSize: '12px' }}
                          disabled={downloadingId === a.id}
                          onClick={() => handleDownloadDocx(a.id)}
                        >
                          <Download size={13} /> {downloadingId === a.id ? 'Downloading...' : 'Download DOCX'}
                        </button>
                      ) : (
                        <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
