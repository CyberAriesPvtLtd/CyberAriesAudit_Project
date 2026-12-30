import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import ReportPreviewModal from '../components/ReportPreviewModal';
import { Download, FileText, AlertCircle, CheckCircle2, ShieldCheck, RotateCcw, ArrowRight, Eye } from 'lucide-react';

export default function Reports() {
  const { audits, rulebook, syncAuditStatusLocal } = useApp();
  const navigate = useNavigate();
  const [reportsByAudit, setReportsByAudit] = useState({});
  const [summaryByAudit, setSummaryByAudit] = useState({});
  const [loadingReports, setLoadingReports] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [busyAuditId, setBusyAuditId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [previewTarget, setPreviewTarget] = useState(null);

  const loadAllReportData = useCallback(async () => {
    if (!audits || audits.length === 0) {
      setReportsByAudit({});
      setSummaryByAudit({});
      return;
    }
    setLoadingReports(true);
    try {
      const results = await Promise.all(
        audits.map(async (audit) => {
          try {
            const [list, summary] = await Promise.all([
              api.getAuditReports(audit.id),
              api.getReportSummary(audit.id),
            ]);
            return [audit.id, Array.isArray(list) ? list : [], summary || null];
          } catch {
            return [audit.id, [], null];
          }
        })
      );
      const nextReports = {};
      const nextSummaries = {};
      results.forEach(([id, list, summary]) => {
        nextReports[id] = list;
        if (summary) {
          nextSummaries[id] = summary;
          const matchingAudit = audits.find((item) => item.id === id);
          if (summary.framework_status && matchingAudit && matchingAudit.status !== summary.framework_status) {
            syncAuditStatusLocal(id, summary.framework_status);
          }
        }
      });
      setReportsByAudit(nextReports);
      setSummaryByAudit(nextSummaries);
    } finally {
      setLoadingReports(false);
    }
  }, [audits]);

  useEffect(() => {
    loadAllReportData();
  }, [loadAllReportData]);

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

  const handleStatusChange = async (frameworkId, reportId, targetStatus) => {
    if (
      targetStatus === 'Draft' &&
      !window.confirm('Revoke this approved report back to Draft? Client download access will be locked immediately.')
    ) {
      return;
    }
    setErrorMsg('');
    setSuccessMsg('');
    setBusyAuditId(frameworkId);
    try {
      const res = await api.updateAuditReportStatus(frameworkId, reportId, targetStatus);
      if (res?.framework_status) {
        syncAuditStatusLocal(frameworkId, res.framework_status);
      }
      setSuccessMsg(
        targetStatus === 'Approved'
          ? 'Report approved and released to the client portal.'
          : 'Report reverted to Draft.'
      );
      setPreviewTarget((prev) =>
        prev && prev.report?.id === reportId
          ? { ...prev, report: { ...prev.report, ...(res?.report || {}), status: targetStatus } }
          : prev
      );
      await loadAllReportData();
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to update report status.');
    } finally {
      setBusyAuditId(null);
    }
  };

  const handleExportSummaryCSV = () => {
    const escapeCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Audit ID', 'Audit Name', 'Company', 'Framework', 'Target FY', 'Evaluated', 'Total Controls', 'Audit Status', 'Drafts', 'Approved Reports'];
    const rows = audits.map((a) => {
      const sum = summaryByAudit[a.id];
      return [
        a.displayId || a.id,
        a.auditName,
        a.company,
        a.framework,
        a.targetFY,
        sum?.evaluated_controls ?? 0,
        sum?.total_controls ?? 0,
        a.status,
        sum?.draft_count ?? 0,
        sum?.approved_count ?? 0,
      ]
        .map(escapeCsv)
        .join(',');
    });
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
  const completedAudits = audits.filter((a) => (summaryByAudit[a.id]?.framework_status || a.status) === 'Completed').length;
  const readyForApprovalCount = audits.filter((a) => Boolean(summaryByAudit[a.id]?.ready_for_approval)).length;
  const pendingDraftsCount = Object.values(summaryByAudit).reduce((sum, s) => sum + (s?.draft_count || 0), 0);
  const totalApprovedReports = Object.values(summaryByAudit).reduce((sum, s) => sum + (s?.approved_count || 0), 0);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Report Approval Queue &amp; Registry</h1>
          <p className="page-subtitle">Review compiled audit drafts, verify full evaluation completion, and approve final releases to clients.</p>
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

      {successMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', marginBottom: '16px', backgroundColor: '#ECFDF5', border: '1px solid #6EE7B7', color: '#065F46', borderRadius: '8px', fontSize: '13.5px' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Live Metrics */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Ready for Approval</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: readyForApprovalCount > 0 ? '#2563EB' : '#64748B' }}>{readyForApprovalCount}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>100% evaluated audits with a draft awaiting release.</p>
        </div>

        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Draft Versions Pending</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: '#D97706' }}>{pendingDraftsCount}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>Rulebook controls loaded: {totalControlsInRulebook}.</p>
        </div>

        <div className="metric-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px' }}>
          <span className="metric-label" style={{ fontSize: '12px' }}>Approved DOCX Reports</span>
          <span style={{ fontSize: '42px', fontWeight: '800', color: '#10B981' }}>{totalApprovedReports}</span>
          <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
            {completedAudits} of {audits.length} audits marked Completed.
          </p>
        </div>
      </div>

      {/* Live Audits & Admin Approval Queue */}
      <div className="dashboard-section-card">
        <div className="section-header">
          <span className="section-title">Audit Frameworks &amp; Report Sign-Off Queue</span>
          <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {loadingReports ? 'Refreshing queue...' : `${audits.length} ${audits.length === 1 ? 'audit' : 'audits'}`}
          </span>
        </div>
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table className="excel-table auto-layout-table" style={{ minWidth: '880px' }}>
            <thead>
              <tr>
                <th style={{ width: '12%' }}>Company</th>
                <th style={{ width: '18%' }}>Audit Name</th>
                <th style={{ width: '9%' }}>Evaluated</th>
                <th style={{ width: '11%' }}>Audit Status</th>
                <th style={{ width: '20%' }}>Latest Report</th>
                <th style={{ width: '30%', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {audits.length === 0 ? (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    No audits scheduled yet.
                  </td>
                </tr>
              ) : (
                audits.map((a) => {
                  const fwReports = reportsByAudit[a.id] || [];
                  const sum = summaryByAudit[a.id];
                  const latestDraft = fwReports.find((r) => String(r.status || '').toLowerCase() !== 'approved');
                  const latestApproved = fwReports.find((r) => String(r.status || '').toLowerCase() === 'approved');
                  const latest = latestDraft || latestApproved || null;
                  const evalDone = sum?.evaluated_controls ?? 0;
                  const evalTotal = sum?.total_controls ?? 0;
                  const allEvaluated = Boolean(sum?.all_controls_evaluated);
                  const displayStatus = sum?.framework_status || a.status;
                  const isBusy = busyAuditId === a.id;

                  return (
                    <tr key={a.id}>
                      <td style={{ fontWeight: '600' }}>{a.company}</td>
                      <td>
                        <div style={{ fontWeight: '500' }}>{a.auditName}</div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {a.framework}{a.category ? ` — ${a.category}` : ''} • {a.targetFY}
                        </div>
                      </td>
                      <td>
                        <span style={{ fontWeight: '700', color: allEvaluated ? '#15803D' : '#C2410C', fontSize: '13px' }}>
                          {evalDone} / {evalTotal}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${displayStatus === 'Completed' ? 'badge-completed' : displayStatus === 'Pending' ? 'badge-pending' : 'badge-in_progress'}`}>
                          {displayStatus}
                        </span>
                      </td>
                      <td>
                        {latest ? (
                          <div style={{ fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              <span className={`badge ${String(latest.status).toLowerCase() === 'approved' ? 'badge-completed' : 'badge-pending'}`}>
                                {latest.status}
                              </span>
                              <span>{latest.date}</span>
                            </div>
                            {latestDraft && latestApproved ? (
                              <div style={{ color: '#0F766E', fontSize: '11px' }}>
                                Previous report approved{latestApproved.approved_by_name ? ` by ${latestApproved.approved_by_name}` : ' (legacy — no admin signer recorded)'}
                              </div>
                            ) : !latestDraft && latestApproved ? (
                              <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
                                {latestApproved.approved_by_name
                                  ? `Approved by ${latestApproved.approved_by_name}`
                                  : 'Legacy approval (pre-admin sign-off)'}
                              </div>
                            ) : (
                              <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>
                                Awaiting Admin Approval
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No draft compiled yet</span>
                        )}
                      </td>
                      <td className="actions-td" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div className="table-actions-row" style={{ justifyContent: 'center' }}>
                          {(latest || evalDone > 0) && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              title="Preview full 15-column report matrix"
                              onClick={() =>
                                setPreviewTarget({
                                  frameworkId: a.id,
                                  companyName: a.company,
                                  auditName: a.auditName,
                                  report: latest || null,
                                  canApprove: allEvaluated,
                                  approveDisabledReason: `Requires all ${evalTotal} controls evaluated (${evalDone}/${evalTotal})`,
                                })
                              }
                            >
                              <Eye size={13} /> Preview
                            </button>
                          )}
                          {latestDraft && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={!allEvaluated || isBusy}
                              title={allEvaluated ? 'Approve and release latest draft' : `Requires all ${evalTotal} controls evaluated (${evalDone}/${evalTotal})`}
                              onClick={() => handleStatusChange(a.id, latestDraft.id, 'Approved')}
                            >
                              <ShieldCheck size={13} /> {isBusy ? 'Saving...' : 'Approve'}
                            </button>
                          )}
                          {!latestDraft && latestApproved && (
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={isBusy}
                              onClick={() => handleStatusChange(a.id, latestApproved.id, 'Draft')}
                            >
                              <RotateCcw size={13} /> Revoke
                            </button>
                          )}
                          {(latest || evalDone > 0) && (
                            <button
                              type="button"
                              className="btn btn-outline btn-sm"
                              disabled={downloadingId === a.id}
                              onClick={() => handleDownloadDocx(a.id)}
                            >
                              <Download size={13} /> {downloadingId === a.id ? '...' : 'DOCX'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            onClick={() => navigate(`/audits/${a.id}`)}
                          >
                            Manage <ArrowRight size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ReportPreviewModal
        isOpen={Boolean(previewTarget)}
        onClose={() => setPreviewTarget(null)}
        frameworkId={previewTarget?.frameworkId}
        companyName={previewTarget?.companyName}
        auditName={previewTarget?.auditName}
        report={previewTarget?.report}
        canApprove={Boolean(previewTarget?.canApprove)}
        approveDisabledReason={previewTarget?.approveDisabledReason || ''}
        approving={Boolean(previewTarget && busyAuditId === previewTarget.frameworkId)}
        onApprove={(fwId, repId) => handleStatusChange(fwId, repId, 'Approved')}
        onDownload={(fwId) => handleDownloadDocx(fwId)}
      />
    </div>
  );
}
