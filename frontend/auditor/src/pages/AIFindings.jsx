import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, AlertTriangle, CheckCircle, Clock, ArrowRight, Sparkles } from 'lucide-react';
import ExcelTable from '../components/ExcelTable';
import { useAuth } from '../context/AuthContext';

const FILTER_OPTIONS = [
  { key: 'ALL', label: 'All Observations' },
  { key: 'OPEN', label: 'Open' },
  { key: 'NON_COMPLIANT', label: 'Non-Compliant' },
  { key: 'PARTIAL', label: 'Partially Compliant' },
  { key: 'RESOLVED', label: 'Resolved' },
];

const AIFindings = () => {
  const { selectedClient, selectedAudit, activeAuditData } = useAuth();
  const [activeFilter, setActiveFilter] = useState('ALL');

  const findingsList = useMemo(() => {
    const controls = activeAuditData.controls || [];
    return controls
      .filter(c => c.ai_notes || c.auditor_notes || c.compliance_status === 'Non-Compliant' || c.compliance_status === 'Partially Compliant')
      .map(c => {
        const ruleCodes = (c.framework_rules && c.framework_rules.length > 0)
          ? c.framework_rules
          : ((c.control?.framework_rules && c.control.framework_rules.length > 0)
            ? c.control.framework_rules
            : [c.control?.control_id || c.control_id || c.id]);
        const ruleCode = ruleCodes.join(', ');
        const risk = c.risk_rating || 'Unrated';
        const complianceStatus = c.compliance_status || 'Pending Review';
        const isClosed =
          complianceStatus === 'Compliant' ||
          complianceStatus === 'Not Applicable';
        const noteSource = c.auditor_notes ? 'auditor' : (c.ai_notes ? 'ai' : 'system');
        return {
          auditControlId: c.id,
          controlId: ruleCode,
          controlIds: ruleCodes.map(r => String(r).trim()).filter(Boolean),
          controlName: c.control?.report_desc || c.control?.audit_category || c.control?.control_desc || 'Control Requirement',
          complianceStatus,
          risk,
          noteSource,
          message: c.auditor_notes || c.ai_notes || c.root_cause_analysis || 'Control requires remediation attention.',
          status: isClosed ? 'Resolved' : 'Open'
        };
      });
  }, [activeAuditData.controls]);

  const filteredFindings = useMemo(() => {
    if (activeFilter === 'OPEN') return findingsList.filter(f => f.status === 'Open');
    if (activeFilter === 'NON_COMPLIANT') return findingsList.filter(f => f.complianceStatus === 'Non-Compliant');
    if (activeFilter === 'PARTIAL') return findingsList.filter(f => f.complianceStatus === 'Partially Compliant');
    if (activeFilter === 'RESOLVED') return findingsList.filter(f => f.status === 'Resolved');
    return findingsList;
  }, [findingsList, activeFilter]);

  const totalFindings = findingsList.length;
  const openCount = findingsList.filter(f => f.status === 'Open').length;
  const highRiskCount = findingsList.filter(f => f.risk === 'High' || f.risk === 'Critical').length;
  const resolvedCount = findingsList.filter(f => f.status === 'Resolved').length;

  const getComplianceBadge = (val) => {
    if (val === 'Compliant') return { bg: '#E6F4EA', color: '#137333' };
    if (val === 'Non-Compliant') return { bg: '#FCE8E6', color: '#C5221F' };
    if (val === 'Partially Compliant') return { bg: '#FEF7E0', color: '#B06000' };
    return { bg: '#F1F5F9', color: '#475569' };
  };

  const columns = [
    {
      header: 'Control ID',
      accessor: 'controlId',
      cell: (row) => (
        <Link
          to={`/control-details/${encodeURIComponent(row.auditControlId)}`}
          title="View control details & evaluation"
          style={{ textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}
        >
          {(row.controlIds?.length ? row.controlIds : [row.controlId]).map((code, idx) => (
            <code
              key={`${row.auditControlId}-${idx}`}
              style={{
                fontSize: '12px',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                padding: '2px 7px',
                borderRadius: '4px',
                fontFamily: 'monospace',
                fontWeight: 700,
                cursor: 'pointer',
                color: 'var(--primary)',
                whiteSpace: 'nowrap',
              }}
            >
              {code}
            </code>
          ))}
        </Link>
      )
    },
    {
      header: 'Control',
      accessor: 'controlName',
      cell: (row) => (
        <div
          title={row.controlName}
          style={{
            fontSize: '12.5px',
            color: 'var(--text-primary)',
            lineHeight: '1.4',
            whiteSpace: 'normal',
            minWidth: '170px',
            maxWidth: '250px',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {row.controlName}
        </div>
      )
    },
    {
      header: 'Compliance',
      accessor: 'complianceStatus',
      cell: (row) => {
        const tone = getComplianceBadge(row.complianceStatus);
        return (
          <span
            className="badge"
            style={{
              backgroundColor: tone.bg,
              color: tone.color,
              fontSize: '11px',
              fontWeight: '700',
              whiteSpace: 'nowrap',
            }}
          >
            {row.complianceStatus}
          </span>
        );
      }
    },
    {
      header: 'Risk Rating',
      accessor: 'risk',
      cell: (row) => (
        <span
          className={`badge ${
            (row.risk === 'High' || row.risk === 'Critical') ? 'badge-action-required' :
              row.risk === 'Medium' ? 'badge-pending' :
                row.risk === 'Low' ? 'badge-completed' :
                  ''
          }`}
          style={{
            fontSize: '11px',
            fontWeight: '700',
            whiteSpace: 'nowrap',
            ...(row.risk === 'Unrated' ? { backgroundColor: '#F1F5F9', color: '#475569' } : {}),
          }}
        >
          {row.risk === 'Unrated' ? 'Unrated' : `${row.risk} Risk`}
        </span>
      )
    },
    {
      header: 'Observation / Note',
      accessor: 'message',
      cell: (row) => (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', minWidth: '220px', maxWidth: '340px', whiteSpace: 'normal' }}>
          {row.noteSource === 'ai' ? (
            <Sparkles size={14} style={{ color: '#2563EB', flexShrink: 0, marginTop: '3px' }} title="AI-synthesized note" />
          ) : (
            <FileText size={14} style={{ color: 'var(--text-secondary)', flexShrink: 0, marginTop: '3px' }} title="Auditor observation" />
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <span
              title={row.message}
              style={{
                fontSize: '12.5px',
                color: 'var(--text-primary)',
                lineHeight: '1.45',
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {row.message}
            </span>
            {row.noteSource === 'ai' && (
              <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#2563EB', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                AI-Drafted Note
              </span>
            )}
          </div>
        </div>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      cell: (row) => (
        <span className={`badge ${row.status === 'Open' ? 'badge-pending' : 'badge-completed'}`} style={{ whiteSpace: 'nowrap' }}>
          {row.status}
        </span>
      )
    },
    {
      header: 'Action',
      accessor: 'auditControlId',
      sortable: false,
      cell: (row) => (
        <Link
          to={`/control-details/${encodeURIComponent(row.auditControlId)}`}
          className="btn btn-secondary"
          style={{ padding: '5px 10px', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none', whiteSpace: 'nowrap' }}
        >
          View <ArrowRight size={12} />
        </Link>
      )
    }
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Audit Findings{selectedClient ? ` : ${selectedClient}` : ''}</h1>
          <p className="page-subtitle">
            Review compliance observations, non-compliant controls, and recorded notes for {selectedAudit || 'your assigned audit'}.
          </p>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ borderLeft: '4px solid #1E293B' }}>
          <div className="metric-content">
            <span className="metric-label">Total Observations</span>
            <span className="metric-value">{totalFindings}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#F1F5F9', color: '#1E293B' }}>
            <FileText size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: `4px solid ${openCount > 0 ? '#D97706' : '#10B981'}` }}>
          <div className="metric-content">
            <span className="metric-label">Open Findings</span>
            <span className="metric-value">{openCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: openCount > 0 ? '#FEF3C7' : '#ECFDF5', color: openCount > 0 ? '#B45309' : '#059669' }}>
            <Clock size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid #C5221F' }}>
          <div className="metric-content">
            <span className="metric-label">Critical / High Risk</span>
            <span className="metric-value">{highRiskCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#FCE8E6', color: '#C5221F' }}>
            <AlertTriangle size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid #137333' }}>
          <div className="metric-content">
            <span className="metric-label">Resolved Controls</span>
            <span className="metric-value">{resolvedCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#E6F4EA', color: '#137333' }}>
            <CheckCircle size={24} />
          </div>
        </div>
      </div>

      {/* Quick Filter Pills */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
        {FILTER_OPTIONS.map((opt) => {
          const isActive = activeFilter === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => setActiveFilter(opt.key)}
              style={{
                padding: '6px 14px',
                fontSize: '12.5px',
                fontWeight: '600',
                borderRadius: '999px',
                cursor: 'pointer',
                border: isActive ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                backgroundColor: isActive ? 'var(--primary)' : '#FFFFFF',
                color: isActive ? '#FFFFFF' : 'var(--text-secondary)',
                transition: 'all 0.15s ease',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* ExcelTable */}
      <ExcelTable
        columns={columns}
        data={filteredFindings}
        searchPlaceholder="Search findings by control, compliance status, risk, or note..."
        searchKeys={['controlId', 'controlName', 'complianceStatus', 'risk', 'message', 'status']}
        tableName="Audit_Findings"
      />
    </div>
  );
};

export default AIFindings;
