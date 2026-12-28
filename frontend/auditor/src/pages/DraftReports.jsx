import React, { useState } from 'react';
import { FileText, Download, CheckCircle, RefreshCw, Send, Trash2, Eye } from 'lucide-react';
import ReportPreviewModal from '../components/ReportPreviewModal';
import ExcelTable from '../components/ExcelTable';
import { useAuth } from '../context/AuthContext';
import { generateAuditReport, downloadAuditReport, getAuditReports } from '../services/api';

const DraftReports = () => {
  const { 
    selectedClient, 
    selectedAudit, 
    activeAuditData, 
    saveAuditReport, 
    updateAuditReportStatus, 
    deleteAuditReport 
  } = useAuth();
  
  const [reports, setReports] = useState(() => activeAuditData?.reports || []);
  const [isGenerating, setIsGenerating] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [previewReport, setPreviewReport] = useState(null);

  const frameworkId = activeAuditData?.framework_id || activeAuditData?.frameworkId;

  // 1. Synchronize report state whenever activeAuditData.reports or frameworkId changes
  React.useEffect(() => {
    if (activeAuditData?.reports) {
      setReports(activeAuditData.reports);
    }
  }, [activeAuditData?.reports, frameworkId]);

  // 2. Fetch remote reports from backend if available and merge into state & persistence
  React.useEffect(() => {
    if (!frameworkId) return;
    let isMounted = true;
    const fetchRemote = async () => {
      try {
        const remote = await getAuditReports(frameworkId);
        if (isMounted && Array.isArray(remote) && remote.length > 0) {
          remote.forEach(rep => {
            saveAuditReport(frameworkId, rep);
          });
          setReports(prev => {
            const merged = [...prev];
            remote.forEach(r => {
              if (!merged.some(m => m.id === r.id)) {
                merged.push(r);
              }
            });
            return merged;
          });
        }
      } catch (err) {
        console.warn('[DraftReports] Could not fetch remote reports:', err);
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
      };
      saveAuditReport(frameworkId, newDraft);
      setReports(prev => [newDraft, ...(prev.filter(r => r.id !== newDraft.id))]);
    } catch (err) {
      alert(err.message || 'Failed to compile new draft report.');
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

  const handlePublishReport = (id) => {
    updateAuditReportStatus(frameworkId, id, 'Approved');
    setReports(prev => prev.map(rep => {
      if (rep.id === id) {
        return { ...rep, status: 'Approved' };
      }
      return rep;
    }));
  };

  const handleDeleteReport = (id) => {
    if (window.confirm('Are you sure you want to delete this draft report?')) {
      deleteAuditReport(frameworkId, id);
      setReports(prev => prev.filter(rep => rep.id !== id));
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
    { header: 'Generated Date', accessor: 'date' },
    {
      header: 'Status',
      accessor: 'status',
      cell: (row) => (
        <span className={`badge ${row.status === 'Approved' ? 'badge-completed' : 'badge-pending'}`}>
          {row.status}
        </span>
      )
    },
    {
      header: 'Actions',
      accessor: 'actions',
      sortable: false,
      cell: (row) => (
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
          
          {row.status !== 'Approved' && (
            <button 
              className="btn btn-primary" 
              style={{ padding: '6px 8px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '4px' }}
              onClick={() => handlePublishReport(row.id)}
            >
              <Send size={12} /> Approve Report
            </button>
          )}

          <button 
            className="btn btn-secondary" 
            style={{ padding: '6px 8px', fontSize: '11.5px', color: 'var(--primary)' }}
            onClick={() => handleDeleteReport(row.id)}
          >
            <Trash2 size={12} /> Delete
          </button>
        </div>
      )
    }
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Executive Draft Reports : {selectedClient}</h1>
          <p className="page-subtitle">Compile, generate, and sign off executive summaries for {selectedAudit}.</p>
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
          onApprove={(id) => {
            handlePublishReport(id);
            setPreviewReport(prev => prev ? { ...prev, status: 'Approved' } : null);
          }}
          onDownload={(rep) => handleDownloadReport(rep)}
        />
      )}
    </div>
  );
};

export default DraftReports;
