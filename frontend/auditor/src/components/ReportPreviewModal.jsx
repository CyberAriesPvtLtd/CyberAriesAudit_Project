import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Download, 
  Send, 
  CheckCircle, 
  FileText, 
  ShieldCheck, 
  Search, 
  Filter,
  AlertCircle,
  Loader2
} from 'lucide-react';
import { getReportPreview } from '../services/api';
import './ReportPreviewModal.css';

export default function ReportPreviewModal({ 
  isOpen, 
  onClose, 
  report, 
  activeAuditData, 
  selectedClient, 
  selectedAudit, 
  onApprove, 
  onDownload 
}) {
  const [loading, setLoading] = useState(true);
  const [previewData, setPreviewData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const frameworkId = report?.framework_id || report?.frameworkId || activeAuditData?.framework_id;

  useEffect(() => {
    if (!isOpen || !frameworkId) return;

    let isMounted = true;
    setLoading(true);

    const loadData = async () => {
      try {
        const data = await getReportPreview(frameworkId);
        if (isMounted && data?.rows) {
          setPreviewData(data);
          setLoading(false);
          return;
        }
      } catch (err) {
        console.warn('[ReportPreviewModal] Falling back to client-side data:', err.message);
      }

      // Fallback builder from activeAuditData
      if (isMounted) {
        const controls = activeAuditData?.controls || [];
        let comp = 0, part = 0, non = 0, na = 0;

        const rows = controls.map((c, idx) => {
          const status = c.compliance_status || 'Pending Review';
          if (status === 'Compliant') comp++;
          else if (status === 'Partially Compliant') part++;
          else if (status === 'Non-Compliant') non++;
          else if (status === 'Not Applicable') na++;

          const rules = c.control?.framework_rules || c.framework_rules;
          const desc = c.control?.report_desc || c.control?.control_desc || 'Cybersecurity Control Requirement';
          const isCompliant = status === 'Compliant';
          const rawCia = c.control?.cia_classification || c.cia_classification || '';
          const ciaLower = String(rawCia).toLowerCase();
          const ciaLetters = [];
          if (ciaLower.includes('confidential') || /(?:^|[^a-z])c(?:[^a-z]|$)/.test(ciaLower)) ciaLetters.push('C');
          if (ciaLower.includes('integrity') || /(?:^|[^a-z])i(?:[^a-z]|$)/.test(ciaLower)) ciaLetters.push('I');
          if (ciaLower.includes('availability') || /(?:^|[^a-z])a(?:[^a-z]|$)/.test(ciaLower)) ciaLetters.push('A');
          const ciaShort = ciaLetters.length > 0 ? ciaLetters.join(', ') : (rawCia || '-');
          const isIssueStatus = status === 'Non-Compliant' || status === 'Partially Compliant';
          const fallbackRootCause = isCompliant
            ? (c.control?.default_root_cause || 'Control implemented and formally documented and approved.')
            : status === 'Not Applicable'
              ? 'Requirement currently not applicable under current operational scope.'
              : status === 'Partially Compliant'
                ? 'Partial documentation or implementation gaps identified during testing.'
                : status === 'Non-Compliant'
                  ? 'Control requirements and mandatory primary evidence not implemented.'
                  : '-';
          const fallbackImpact = isCompliant
            ? (c.control?.default_impact || 'No material impact observed.')
            : status === 'Not Applicable'
              ? 'No material impact identified under current operational scope.'
              : status === 'Partially Compliant'
                ? 'Elevated operational risk pending complete control enforcement.'
                : status === 'Non-Compliant'
                  ? 'Direct non-compliance deficiency under SEBI CSCRF guidelines.'
                  : '-';
          const fallbackRecommendation = isCompliant
            ? (c.control?.default_recommendation || 'Review policy annually.')
            : status === 'Not Applicable'
              ? 'Reassess applicability periodically.'
              : status === 'Partially Compliant'
                ? 'Complete pending implementation and submit updated documentation.'
                : status === 'Non-Compliant'
                  ? 'Deploy required controls and submit verified compliance artifacts.'
                  : '-';
          const fallbackDays = isCompliant
            ? (c.control?.default_remediation_days != null ? `${c.control.default_remediation_days} Days` : '10 Days')
            : status === 'Not Applicable'
              ? 'N/A'
              : status === 'Partially Compliant'
                ? '30 Days'
                : status === 'Non-Compliant'
                  ? '45 Days'
                  : '-';
          const fallbackMgmt = isCompliant
            ? (c.control?.default_management_response || "Management concurs with the auditor's assessment and confirms annual governance review process.")
            : status === 'Not Applicable'
              ? 'Management confirms non-applicability under current operational scope.'
              : status === 'Partially Compliant'
                ? 'Management acknowledges the observation and commits to remediation within 30 days.'
                : status === 'Non-Compliant'
                  ? 'Management agrees to implement required controls within defined remediation timeline.'
                  : '-';
          const resolvedRecommendation = isIssueStatus
            ? (c.recommendation || c.auditor_notes || c.ai_notes || fallbackRecommendation)
            : (c.auditor_notes || c.recommendation || c.ai_notes || fallbackRecommendation);
          return {
            s_no: String(idx + 1),
            clause: (rules && rules.length > 0) ? rules.join(', ') : (c.control?.control_id || c.control_id || '-'),
            description: desc,
            system: c.control?.system_entity || c.system_entity || '-',
            status: status,
            status_bg: status === 'Compliant' ? 'E6F4EA' : status === 'Non-Compliant' ? 'FCE8E6' : status === 'Partially Compliant' ? 'FEF7E0' : 'F1F3F4',
            risk: c.risk_rating ? (c.risk_rating[0] || '-') : '-',
            risk_bg: 'FFFFFF',
            cia: ciaShort,
            test_cases: c.control?.test_procedure || c.test_procedure || '-',
            root_cause: c.root_cause_analysis || fallbackRootCause,
            impact: c.impact_analysis || fallbackImpact,
            recommendation: resolvedRecommendation,
            days: c.remediation_days ? `${c.remediation_days} Days` : fallbackDays,
            management_response: c.management_response || fallbackMgmt,
            similar_issue: c.similar_issue === true ? 'Yes' : (c.similar_issue === false ? 'No' : '-'),
            evidence: c.control?.report_evidence_required || (((c.control?.primary_evidence || c.primary_evidence || []).length > 0) ? (c.control?.primary_evidence || c.primary_evidence).join(', ') : '-')
          };
        });

        const total = rows.length;
        const applicable = total - na;
        const score = applicable > 0 ? Math.round((comp / applicable) * 100) : 0;

        setPreviewData({
          summary: {
            framework_id: frameworkId,
            company_name: selectedClient || '',
            audit_name: selectedAudit || '',
            target_fy: activeAuditData?.target_fy || '',
            generated_date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
            total_controls: total,
            compliant_count: comp,
            partially_compliant_count: part,
            non_compliant_count: non,
            not_applicable_count: na,
            compliance_score: score
          },
          rows: rows
        });
        setLoading(false);
      }
    };

    loadData();

    return () => {
      isMounted = false;
    };
  }, [isOpen, frameworkId, activeAuditData, selectedClient, selectedAudit]);

  const summary = previewData?.summary || {};
  const allRows = previewData?.rows || [];

  // Filtered rows
  const filteredRows = useMemo(() => {
    return allRows.filter(row => {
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

  const isApproved = report?.status === 'Approved';

  return (
    <div className="rpm-overlay" onClick={onClose}>
      <div className="rpm-container" onClick={(e) => e.stopPropagation()}>
        
        {/* ─── Header Toolbar ────────────────────────────────────────── */}
        <div className="rpm-header">
          <div className="rpm-header-left">
            <div className="rpm-doc-icon-badge">
              <FileText size={22} />
            </div>
            <div>
              <h2 className="rpm-title">
                {summary.company_name || selectedClient} — {summary.audit_name || selectedAudit}
              </h2>
              <div className="rpm-subtitle">
                <span>Executive CSCRF Compliance Matrix Report</span>
                <span>•</span>
                <span>Audited Period: <strong>{summary.target_fy || 'FY 2025-26'}</strong></span>
                <span>•</span>
                <span>Status: <span className={`rpm-status-badge ${isApproved ? 'Compliant' : 'Partially-Compliant'}`}>{isApproved ? 'Approved' : 'Draft — Awaiting Admin Approval'}</span></span>
              </div>
            </div>
          </div>

          <div className="rpm-header-actions">
            <button 
              className="rpm-btn rpm-btn-secondary" 
              onClick={() => onDownload && onDownload(report)}
              title="Download Microsoft Word .docx document"
            >
              <Download size={14} /> Download DOCX
            </button>

            {!isApproved && onApprove && (
              <button 
                className="rpm-btn rpm-btn-success" 
                onClick={() => {
                  onApprove(report?.id);
                }}
              >
                <CheckCircle size={14} /> Approve & Sign Off
              </button>
            )}

            <button className="rpm-btn-close" onClick={onClose} title="Close Preview">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* ─── Executive Summary KPI Ribbon ─────────────────────────── */}
        <div className="rpm-kpi-ribbon">
          <div className="rpm-kpi-group">
            <div className="rpm-kpi-pill score">
              <ShieldCheck size={14} />
              <span>Score: {summary.compliance_score ?? 100}%</span>
            </div>
            <div className="rpm-kpi-pill compliant">
              <span>{summary.compliant_count ?? 0} Compliant</span>
            </div>
            {summary.partially_compliant_count > 0 && (
              <div className="rpm-kpi-pill partial">
                <span>{summary.partially_compliant_count} Partially Compliant</span>
              </div>
            )}
            {summary.non_compliant_count > 0 && (
              <div className="rpm-kpi-pill non-compliant">
                <span>{summary.non_compliant_count} Non-Compliant</span>
              </div>
            )}
            {summary.not_applicable_count > 0 && (
              <div className="rpm-kpi-pill na">
                <span>{summary.not_applicable_count} N/A</span>
              </div>
            )}
            <span style={{ fontSize: '12px', color: '#64748B' }}>
              Total: <strong>{summary.total_controls ?? 0}</strong> Controls
            </span>
          </div>

          {/* Search & Filter Controls */}
          <div className="rpm-filter-box">
            <div style={{ position: 'relative' }}>
              <input 
                type="text"
                className="rpm-search-input"
                placeholder="Search findings, clauses..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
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

        {/* ─── 15-Column Compliance Matrix Table ─────────────────────── */}
        <div className="rpm-body">
          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '12px', color: '#64748B' }}>
              <Loader2 size={32} className="spin" style={{ color: '#1F3864' }} />
              <span style={{ fontSize: '13px', fontWeight: '500' }}>Loading report preview matrix...</span>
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
                  const systems = (r.system && r.system !== '-') ? r.system.split(';').map(s => s.trim()).filter(Boolean) : [];
                  const testCaseLines = (r.test_cases && r.test_cases !== '-') ? r.test_cases.split(/[\n;]+/).map(l => l.trim()).filter(Boolean) : [];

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

        {/* ─── Footer Sign-Off Bar ──────────────────────────────────── */}
        <div className="rpm-footer">
          <div className="rpm-footer-info">
            Showing <strong>{filteredRows.length}</strong> of <strong>{allRows.length}</strong> controls • Standard CSCRF 15-Column Compliance Table
          </div>
          <div className="rpm-footer-actions">
            <button className="rpm-btn rpm-btn-secondary" onClick={onClose}>
              Close
            </button>
            <button 
              className="rpm-btn rpm-btn-primary" 
              onClick={() => onDownload && onDownload(report)}
            >
              <Download size={14} /> Download DOCX
            </button>
            {!isApproved && onApprove && (
              <button 
                className="rpm-btn rpm-btn-success" 
                onClick={() => {
                  onApprove(report?.id);
                }}
              >
                <CheckCircle size={14} /> Approve & Sign Off
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
