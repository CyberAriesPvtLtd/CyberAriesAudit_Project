import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Cpu, AlertTriangle, CheckCircle, Info } from 'lucide-react';
import ExcelTable from '../components/ExcelTable';
import { useAuth } from '../context/AuthContext';

const AIFindings = () => {
  const { selectedClient, selectedAudit, activeAuditData } = useAuth();

  const findingsList = useMemo(() => {
    const controls = activeAuditData.controls || [];
    return controls
      .filter(c => c.ai_notes || c.auditor_notes || c.compliance_status === 'Non-Compliant' || c.compliance_status === 'Partially Compliant')
      .map(c => {
        const ruleCode = (c.framework_rules && c.framework_rules.length > 0)
          ? c.framework_rules.join(', ')
          : ((c.control?.framework_rules && c.control.framework_rules.length > 0)
            ? c.control.framework_rules.join(', ')
            : (c.control?.control_id || c.control_id || c.id));
        const risk = c.risk_rating || 'Unrated';
        const isClosed =
          c.compliance_status === 'Compliant' ||
          c.compliance_status === 'Not Applicable';
        return {
          auditControlId: c.id,
          controlId: ruleCode,
          controlName: c.control?.report_desc || c.control?.audit_category || c.control?.control_desc || 'Control Requirement',
          risk,
          message: c.auditor_notes || c.ai_notes || c.root_cause_analysis || 'Control requires remediation attention.',
          status: isClosed ? 'Resolved' : 'Open'
        };
      });
  }, [activeAuditData.controls]);

  const totalFindings = findingsList.length;
  const highRiskCount = findingsList.filter(f => f.risk === 'High' || f.risk === 'Critical').length;
  const medRiskCount = findingsList.filter(f => f.risk === 'Medium').length;
  const openCount = findingsList.filter(f => f.status === 'Open').length;

  const columns = [
    {
      header: 'Control ID',
      accessor: 'controlId',
      cell: (row) => (
        <Link
          to={`/control-details/${encodeURIComponent(row.auditControlId)}`}
          title="Click to view control details & evaluation"
          style={{ textDecoration: 'none' }}
        >
          <code style={{ fontSize: '12px', background: 'var(--bg-main)', padding: '2px 6px', borderRadius: '4px', fontFamily: 'monospace', fontWeight: 700, cursor: 'pointer', color: 'var(--primary)' }}>
            {row.controlId}
          </code>
        </Link>
      )
    },
    { header: 'Control Name', accessor: 'controlName' },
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
            ...(row.risk === 'Unrated' ? { backgroundColor: '#F1F5F9', color: '#475569' } : {}),
          }}
        >
          {row.risk === 'Unrated' ? 'Unrated' : `${row.risk} Risk`}
        </span>
      )
    },
    {
      header: 'AI / Auditor Finding Note',
      accessor: 'message',
      cell: (row) => (
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', padding: '4px 0' }}>
          <Cpu size={14} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
          <span style={{ fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: '1.4' }}>{row.message}</span>
        </div>
      )
    },
    {
      header: 'Status',
      accessor: 'status',
      cell: (row) => (
        <span className={`badge ${row.status === 'Open' ? 'badge-pending' : 'badge-completed'}`}>
          {row.status}
        </span>
      )
    }
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">AI Copilot Findings{selectedClient ? ` : ${selectedClient}` : ''}</h1>
          <p className="page-subtitle">
            Inspect AI-synthesized notes and compliance observations for {selectedAudit || 'your assigned audit'}.
          </p>
        </div>
      </div>

      {/* AI Metric Cards */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div className="metric-content">
            <span className="metric-label">AI / Auditor Observations</span>
            <span className="metric-value">{totalFindings}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
            <Cpu size={24} />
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

        <div className="metric-card" style={{ borderLeft: '4px solid #B06000' }}>
          <div className="metric-content">
            <span className="metric-label">Medium Risk Alerts</span>
            <span className="metric-value">{medRiskCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#FEF7E0', color: '#B06000' }}>
            <Info size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid #137333' }}>
          <div className="metric-content">
            <span className="metric-label">Open Findings</span>
            <span className="metric-value">{openCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#E6F4EA', color: '#137333' }}>
            <CheckCircle size={24} />
          </div>
        </div>
      </div>

      {/* ExcelTable */}
      <ExcelTable
        columns={columns}
        data={findingsList}
        searchPlaceholder="Search findings by control, risk, or note..."
        searchKeys={['controlId', 'controlName', 'risk', 'message', 'status']}
        tableName="AI_Findings"
      />
    </div>
  );
};

export default AIFindings;
