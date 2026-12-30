import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Download,
  CheckCircle,
  FileText,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import api from '../services/api';
import './ReportPreviewModal.css';

export default function ReportPreviewModal({
  isOpen,
  onClose,
  frameworkId,
  companyName,
  auditName,
  report,
  canApprove = false,
  approveDisabledReason = '',
  approving = false,
  onApprove,
  onDownload,
}) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewData, setPreviewData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  useEffect(() => {
    if (!isOpen || !frameworkId) return;
    let isMounted = true;
    setLoading(true);
    setErrorMsg('');
    setSearchTerm('');
    setStatusFilter('ALL');

    api.getReportPreview(frameworkId)
      .then((data) => {
        if (!isMounted) return;
        setPreviewData(data || { summary: {}, rows: [] });
      })
      .catch((err) => {
        if (!isMounted) return;
        setPreviewData(null);
        setErrorMsg(err.response?.data?.detail || err.message || 'Failed to load report preview.');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, frameworkId]);

  const summary = previewData?.summary || {};
  const allRows = previewData?.rows || [];

  const filteredRows = useMemo(() => {
    return allRows.filter((row) => {
      const matchesStatus = statusFilter === 'ALL' || row.status === statusFilter;
      const term = searchTerm.toLowerCase().trim();
      if (!term) return matchesStatus;
      const matchesSearch =
        (row.clause || '').toLowerCase().includes(term) ||
        (row.description || '').toLowerCase().includes(term) ||
        (row.system || '').toLowerCase().includes(term) ||
        (row.root_cause || '').toLowerCase().includes(term) ||
        (row.recommendation || '').toLowerCase().includes(term) ||
        (row.evidence || '').toLowerCase().includes(term);
      return matchesStatus && matchesSearch;
    });
  }, [allRows, searchTerm, statusFilter]);

  if (!isOpen) return null;

  const isApproved = String(report?.status || '').toLowerCase() === 'approved';
  const showApproveBtn = Boolean(report && !isApproved && onApprove);

  return (
    <div className="rpm-overlay" onClick={onClose}>
      <div className="rpm-container" onClick={(e) => e.stopPropagation()}>
        {/* Header Toolbar */}
        <div className="rpm-header">
          <div className="rpm-header-left">
            <div className="rpm-doc-icon-badge">
              <FileText size={22} />
            </div>
            <div>
              <h2 className="rpm-title">
                {summary.company_name || companyName} — {summary.audit_name || auditName}
              </h2>
              <div className="rpm-subtitle">
                <span>Executive CSCRF Compliance Matrix Preview</span>
                <span>•</span>
                <span>Audited Period: <strong>{summary.target_fy || report?.period || '—'}</strong></span>
                {report && (
                  <>
                    <span>•</span>
                    <span>
                      Status:{' '}
                      <span className={`rpm-status-badge ${isApproved ? 'Compliant' : 'Partially-Compliant'}`}>
                        {isApproved ? 'Approved' : 'Draft — Awaiting Admin Approval'}
                      </span>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="rpm-header-actions">
            <button
              type="button"
              className="rpm-btn rpm-btn-secondary"
              onClick={() => onDownload && onDownload(frameworkId)}
            >
              <Download size={14} /> Download DOCX
            </button>

            {showApproveBtn && (
              <button
                type="button"
                className="rpm-btn rpm-btn-success"
                disabled={!canApprove || approving}
                title={canApprove ? 'Approve and release this report to the client' : approveDisabledReason}
                onClick={() => onApprove(frameworkId, report.id)}
              >
                <CheckCircle size={14} /> {approving ? 'Approving...' : 'Approve & Release'}
              </button>
            )}

            <button type="button" className="rpm-btn-close" onClick={onClose} title="Close Preview">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* KPI Ribbon */}
        <div className="rpm-kpi-ribbon">
          <div className="rpm-kpi-group">
            <div className="rpm-kpi-pill score">
              <ShieldCheck size={14} />
              <span>Score: {summary.compliance_score ?? 0}%</span>
            </div>
            <div className="rpm-kpi-pill compliant">
              <span>{summary.compliant_count ?? 0} Compliant</span>
            </div>
            {(summary.partially_compliant_count ?? 0) > 0 && (
              <div className="rpm-kpi-pill partial">
                <span>{summary.partially_compliant_count} Partially Compliant</span>
              </div>
            )}
            {(summary.non_compliant_count ?? 0) > 0 && (
              <div className="rpm-kpi-pill non-compliant">
                <span>{summary.non_compliant_count} Non-Compliant</span>
              </div>
            )}
            {(summary.not_applicable_count ?? 0) > 0 && (
              <div className="rpm-kpi-pill na">
                <span>{summary.not_applicable_count} N/A</span>
              </div>
            )}
            <span style={{ fontSize: '12px', color: '#64748B' }}>
              Total: <strong>{summary.total_controls ?? 0}</strong> Controls
            </span>
          </div>

          <div className="rpm-filter-box">
            <input
              type="text"
              className="rpm-search-input"
              placeholder="Search findings, clauses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select
              className="rpm-search-input"
              style={{ width: '150px' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Statuses</option>
              <option value="Compliant">Compliant</option>
              <option value="Partially Compliant">Partially Compliant</option>
              <option value="Non-Compliant">Non-Compliant</option>
              <option value="Not Applicable">Not Applicable</option>
            </select>
          </div>
        </div>

        {/* 15-Column Table */}
        <div className="rpm-body">
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px', color: '#64748B' }}>
              <Loader2 size={32} className="rpm-spin" style={{ color: '#1F3864' }} />
              <span style={{ fontSize: '13px', fontWeight: '500' }}>Loading report preview matrix...</span>
            </div>
          ) : errorMsg ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '10px', color: '#DC2626', padding: '24px' }}>
              <AlertCircle size={28} />
              <span>{errorMsg}</span>
            </div>
          ) : filteredRows.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '10px', color: '#64748B' }}>
              <AlertCircle size={28} />
              <span>No controls matching the selected search or filter criteria.</span>
            </div>
          ) : (
            <table className="rpm-table">
              <thead>
                <tr>
                  <th style={{ width: '45px' }} className="center">S.No</th>
                  <th style={{ width: '100px' }}>Clause</th>
                  <th style={{ width: '170px' }}>Description of Finding(s)</th>
                  <th style={{ width: '135px' }}>System (RE / Vendor)</th>
                  <th style={{ width: '115px' }} className="center">Status</th>
                  <th style={{ width: '60px' }} className="center">Risk</th>
                  <th style={{ width: '75px' }} className="center">C/I/A</th>
                  <th style={{ width: '170px' }}>Test Cases Used</th>
                  <th style={{ width: '190px' }}>Root Cause Analysis</th>
                  <th style={{ width: '170px' }}>Impact Analysis</th>
                  <th style={{ width: '190px' }}>Recommendations / Corrective Actions</th>
                  <th style={{ width: '65px' }} className="center">Days</th>
                  <th style={{ width: '160px' }}>Management Response</th>
                  <th style={{ width: '75px' }} className="center">Similar Issue</th>
                  <th style={{ width: '140px' }}>Evidence Required</th>
                </tr>
              </thead>
              <tbody>
                {filteredRows.map((r, i) => {
                  const statusClass = (r.status || 'Compliant').replace(/\s+/g, '-');
                  const systems = (r.system && r.system !== '-') ? r.system.split(';').map((s) => s.trim()).filter(Boolean) : [];
                  const testCaseLines = (r.test_cases && r.test_cases !== '-') ? r.test_cases.split(/[\n;]+/).map((l) => l.trim()).filter(Boolean) : [];

                  return (
                    <tr key={r.s_no || i}>
                      <td className="center" style={{ fontWeight: '600', color: '#64748B' }}>{r.s_no}</td>
                      <td style={{ fontWeight: '600', color: '#1F3864' }}>{r.clause}</td>
                      <td style={{ fontWeight: '600', color: '#0F172A' }}>{r.description}</td>
                      <td>
                        {systems.length > 0 ? (
                          <ul className="rpm-system-list">
                            {systems.map((sys, idx) => (
                              <li key={idx} className="rpm-system-item">
                                <span className="rpm-system-bullet">•</span>
                                <span>{sys}</span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td className="center">
                        <span className={`rpm-status-badge ${statusClass}`}>{r.status}</span>
                      </td>
                      <td className="center">
                        {r.risk && r.risk !== '-' ? (
                          <span className={`rpm-risk-badge ${r.risk}`}>{r.risk}</span>
                        ) : (
                          <span>-</span>
                        )}
                      </td>
                      <td className="center" style={{ fontSize: '11px', color: '#475569' }}>{r.cia}</td>
                      <td>
                        {testCaseLines.length > 1 ? (
                          testCaseLines.map((line, idx) => (
                            <p key={idx} className="rpm-testcase-line">{line}</p>
                          ))
                        ) : (
                          <p className="rpm-testcase-line">{r.test_cases}</p>
                        )}
                      </td>
                      <td style={{ color: '#334155' }}>{r.root_cause}</td>
                      <td style={{ color: '#334155' }}>{r.impact}</td>
                      <td style={{ color: '#334155' }}>{r.recommendation}</td>
                      <td className="center" style={{ fontWeight: '600', color: '#475569' }}>{r.days}</td>
                      <td style={{ color: '#334155' }}>{r.management_response}</td>
                      <td className="center" style={{ fontWeight: '600' }}>{r.similar_issue}</td>
                      <td style={{ color: '#475569', fontSize: '11px' }}>{r.evidence}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="rpm-footer">
          <div className="rpm-footer-info">
            Showing <strong>{filteredRows.length}</strong> of <strong>{allRows.length}</strong> controls • Standard CSCRF 15-Column Compliance Table
          </div>
          <div className="rpm-footer-actions">
            <button type="button" className="rpm-btn rpm-btn-secondary" onClick={onClose}>
              Close
            </button>
            <button
              type="button"
              className="rpm-btn rpm-btn-primary"
              onClick={() => onDownload && onDownload(frameworkId)}
            >
              <Download size={14} /> Download DOCX
            </button>
            {showApproveBtn && (
              <button
                type="button"
                className="rpm-btn rpm-btn-success"
                disabled={!canApprove || approving}
                title={canApprove ? 'Approve and release this report to the client' : approveDisabledReason}
                onClick={() => onApprove(frameworkId, report.id)}
              >
                <CheckCircle size={14} /> {approving ? 'Approving...' : 'Approve & Release'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
