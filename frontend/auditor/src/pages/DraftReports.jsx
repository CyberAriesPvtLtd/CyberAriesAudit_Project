import React, { useState } from 'react';
import { FileText, Download, RefreshCw, Trash2, Eye, CheckCircle2, Clock, ShieldCheck } from 'lucide-react';
import ReportPreviewModal from '../components/ReportPreviewModal';
import ExcelTable from '../components/ExcelTable';
import { useAuth } from '../context/AuthContext';
import { generateAuditReport, downloadAuditReport, getAuditReports, getReportSummary } from '../services/api';

const DraftReports = () => {
  const { 
    selectedClient, 
    selectedAudit, 
    activeAuditData, 
    setFrameworkReports,
    saveAuditReport, 
    deleteAuditReport 
  } = useAuth();
  
  const [reports, setReports] = useState(() => activeAuditData?.reports || []);
  const [reportSummary, setReportSummary] = useState(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewReport, setPreviewReport] = useState(null);

  const frameworkId = activeAuditData?.framework_id || activeAuditData?.frameworkId;

  // 1. Synchronize report state whenever activeAuditData.reports or frameworkId changes
  React.useEffect(() => {
    setReports(Array.isArray(activeAuditData?.reports) ? activeAuditData.reports : []);
  }, [activeAuditData?.reports, frameworkId]);

  // 2. Always treat PostgreSQL backend response as single source of truth (even empty [])
  const refreshRemoteData = React.useCallback(async (fwId) => {
    if (!fwId) return;
    try {
      const [remote, summary] = await Promise.all([
        getAuditReports(fwId),
        getReportSummary(fwId),
      ]);
      if (Array.isArray(remote)) {
        setFrameworkReports(fwId, remote);
        setReports(remote);
      }
      if (summary) {
        setReportSummary(summary);
      }
    } catch (err) {
      console.warn('[DraftReports] Could not fetch remote reports:', err);
    }
  }, [setFrameworkReports]);

  React.useEffect(() => {
    if (!frameworkId) {
      setReportSummary(null);
      return;
    }
    let isMounted = true;
    const fetchRemote = async () => {
      const [remote, summary] = await Promise.all([
        getAuditReports(frameworkId),
        getReportSummary(frameworkId),
      ]);
      if (!isMounted) return;
      if (Array.isArray(remote)) {
        setFrameworkReports(frameworkId, remote);
        setReports(remote);
      }
      if (summary) {
        setReportSummary(summary);
      }
    };
    fetchRemote();
    return () => { isMounted = false; };
  }, [frameworkId]);

  const handleGenerateDraft = async () => {
    if (!frameworkId) {
      alert('No active audit framework selected. Please select a valid audit.');
      return;
    }
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await generateAuditReport(frameworkId);
      const repData = res?.report || {};
      const newDraft = {
        id: repData.id || `REP-${Date.now()}`,
        name: repData.name || res.filename || `${selectedAudit} CSCRF Audit Report (Draft v${(reports?.length || 0) + 1}).docx`,
        period: repData.period || activeAuditData?.target_fy || 'FY 2025-26',
        status: repData.status || 'Draft',
        date: repData.date || new Date().toISOString().split('T')[0],
        framework_id: frameworkId,
        frameworkId: frameworkId,
        download_url: repData.download_url || `/api/reports/download/${frameworkId}`,
        generated_by_name: repData.generated_by_name || null,
        approved_by_name: repData.approved_by_name || null,
        approved_at: repData.approved_at || null,
      };
      saveAuditReport(frameworkId, newDraft);
      setReports(prev => [newDraft, ...(prev.filter(r => r.id !== newDraft.id))]);
      await refreshRemoteData(frameworkId);
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Failed to compile new draft report.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadReport = async (row) => {
    const targetFwId = row.framework_id || row.frameworkId || frameworkId;
    if (!targetFwId) {
      alert('No audit framework ID associated with this report.');
      return;
    }
    if (downloadingId === row.id) return;
    setDownloadingId(row.id);
    try {
      await downloadAuditReport(targetFwId);
    } catch (err) {
      alert(err.message || 'Failed to download report.');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDeleteReport = async (id, status) => {
    if (String(status || '').toLowerCase() === 'approved') {
      alert('Only a CyberAries Administrator can delete an approved report.');
      return;
    }
    if (!window.confirm('Are you sure you want to delete this draft report?')) return;
    try {
      await deleteAuditReport(frameworkId, id);
      setReports(prev => prev.filter(rep => rep.id !== id));
      setPreviewReport(prev => (prev && prev.id === id ? null : prev));
      await refreshRemoteData(frameworkId);
    } catch (err) {
      alert(err.response?.data?.detail || err.message || 'Failed to delete report.');
    }
  };

  const columns = [
    {
      header: 'Report Name',
      accessor: 'name',
      cell: (row) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 550 }}>
          <FileText size={16} style={{ color: 'var(--primary)' }} />
          <span>{row.name}</span>
        </div>
      )
    },
    { header: 'Audited Period', accessor: 'period' },
    {
      header: 'Generated Date',
      accessor: 'date',
      cell: (row) => (
        <span style={{ fontSize: '12.5px', color: 'var(--text-secondary)' }}>
          {row.date}{row.generated_by_name ? ` • by ${row.generated_by_name}` : ''}
        </span>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      cell: (row) => {
        const isApproved = String(row.status || '').toLowerCase() === 'approved';
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span className={`badge ${isApproved ? 'badge-completed' : 'badge-pending'}`}>
              {isApproved ? 'Approved' : 'Awaiting Admin Approval'}
            </span>
            {isApproved && row.approved_by_name && (
              <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                by {row.approved_by_name}
              </span>
            )}
          </div>
        );
      }
    },
    {
      header: 'Actions',
      accessor: 'actions',
      sortable: false,
      cell: (row) => {
        const isApproved = String(row.status || '').toLowerCase() === 'approved';
        return (
          <div style={{ display: 'flex', gap: '8px' }} onClick={(e) => e.stopPropagation()}>
            <button 
              className="btn btn-secondary" 
              style={{ padding: '6px 8px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px' }}
              onClick={() => setPreviewReport(row)}
            >
              <Eye size={12} /> Preview
            </button>

            <button 
              className="btn btn-secondary" 
              style={{ padding: '6px 8px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px', opacity: downloadingId === row.id ? 0.7 : 1 }}
              onClick={() => handleDownloadReport(row)}
              disabled={downloadingId === row.id}
            >
              <Download size={12} /> {downloadingId === row.id ? 'Downloading...' : 'Download'}
            </button>

            {!isApproved && (
              <button 
                className="btn btn-secondary" 
                style={{ padding: '6px 8px', fontSize: '11.5px', color: 'var(--primary)' }}
                onClick={() => handleDeleteReport(row.id, row.status)}
              >
                <Trash2 size={12} /> Delete
              </button>
            )}
          </div>
        );
      }
    }
  ];

  const evalDone = reportSummary?.evaluated_controls ?? 0;
  const evalTotal = reportSummary?.total_controls ?? 0;
  const allEvaluated = Boolean(reportSummary?.all_controls_evaluated);
  const hasApproved = Boolean(reportSummary?.has_approved_report);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Executive Draft Reports : {selectedClient}</h1>
          <p className="page-subtitle">Compile full-framework draft reports for {selectedAudit}. Final approval and release are performed by CyberAries Admin.</p>
        </div>
        <div className="page-header-actions">
          <button
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', opacity: isGenerating ? 0.7 : 1 }}
            onClick={handleGenerateDraft}
            disabled={isGenerating || !frameworkId}
          >
            <RefreshCw size={16} /> {isGenerating ? 'Compiling...' : 'Compile New Draft'}
          </button>
        </div>
      </div>

      {/* Overall Framework Readiness Banner (accurate across all auditors in multi-auditor audits) */}
      {reportSummary && (
        <div
          className="card"
          style={{
            marginBottom: '18px',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            borderLeft: `4px solid ${hasApproved ? '#10B981' : allEvaluated ? '#2563EB' : '#F59E0B'}`,
            backgroundColor: hasApproved ? '#ECFDF5' : allEvaluated ? '#EFF6FF' : '#FFFBEB',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {hasApproved ? (
              <ShieldCheck size={18} style={{ color: '#059669' }} />
            ) : allEvaluated ? (
              <CheckCircle2 size={18} style={{ color: '#2563EB' }} />
            ) : (
              <Clock size={18} style={{ color: '#D97706' }} />
            )}
            <div style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
              <strong>Overall Framework Evaluation: {evalDone} / {evalTotal} controls</strong>
              <span style={{ marginLeft: '8px', color: 'var(--text-secondary)' }}>
                {hasApproved
                  ? 'Final report has been approved and released by CyberAries Admin.'
                  : allEvaluated
                    ? 'All controls across all assigned auditors are evaluated. Ready for Admin review and approval.'
                    : 'Drafts always compile the full framework. Admin approval unlocks once every assigned auditor finishes evaluating all controls.'}
              </span>
            </div>
          </div>
          <span className={`badge ${hasApproved ? 'badge-completed' : allEvaluated ? 'badge-in_progress' : 'badge-pending'}`}>
            {reportSummary.framework_status || activeAuditData?.status || 'Pending'}
          </span>
        </div>
      )}

      <div className="excel-table-container">
        <ExcelTable 
          columns={columns}
          data={reports}
          searchPlaceholder="Search draft reports..."
          searchKeys={['name', 'period', 'status']}
          tableName="Draft_Reports"
        />
      </div>

      {previewReport && (
        <ReportPreviewModal
          isOpen={!!previewReport}
          onClose={() => setPreviewReport(null)}
          report={previewReport}
          activeAuditData={activeAuditData}
          selectedClient={selectedClient}
          selectedAudit={selectedAudit}
          onDownload={(rep) => handleDownloadReport(rep)}
        />
      )}
    </div>
  );
};

export default DraftReports;
