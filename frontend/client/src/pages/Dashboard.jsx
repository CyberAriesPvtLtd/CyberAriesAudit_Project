import React, { useEffect, useState } from 'react';
import { useClient } from '../context/ClientContext';
import { Link } from 'react-router-dom';
import { ClipboardList, CheckCircle, RefreshCw, AlertTriangle, ShieldAlert, ArrowRight, ShieldCheck, Clock } from 'lucide-react';
import RiskHeatmap from '../components/RiskHeatmap';
import { getAuditReports } from '../services/api';

export default function Dashboard() {
  const { controls, allControls, activities, currentAudit, clientAudits, switchAudit, assignedAudits, currentUser } = useClient();
  const [score, setScore] = useState(0);
  const [stats, setStats] = useState({
    total: 0,
    completed: 0,
    inprogress: 0,
    action: 0,
    compliant: 0,
    partial: 0,
    nonCompliant: 0,
    na: 0,
    applicable: 0,
  });
  const [domainProgress, setDomainProgress] = useState([]);
  const [hasApprovedReport, setHasApprovedReport] = useState(false);

  useEffect(() => {
    // 1. Separate evaluation progress from real compliance score (matches backend report_service.py)
    const total = controls.length;
    const completed = controls.filter(c => c.status === 'Completed').length;
    const inprogress = controls.filter(c => c.status === 'In Progress').length;
    const action = controls.filter(c => c.status === 'Action Required').length;

    const compliant = controls.filter(c => c.complianceStatus === 'Compliant').length;
    const partial = controls.filter(c => c.complianceStatus === 'Partially Compliant').length;
    const nonCompliant = controls.filter(c => c.complianceStatus === 'Non-Compliant').length;
    const na = controls.filter(c => c.complianceStatus === 'Not Applicable').length;
    const applicable = total - na;
    const scoreVal = applicable > 0
      ? Math.round((compliant / applicable) * 100)
      : (compliant === total && total > 0 ? 100 : 0);

    setScore(scoreVal);
    setStats({ total, completed, inprogress, action, compliant, partial, nonCompliant, na, applicable });

    // 2. Calculate real compliance & evaluation progress by domain
    const domains = [...new Set(controls.map(c => c.domain))];
    const progressData = domains.map(dom => {
      const domControls = controls.filter(c => c.domain === dom);
      const domTotal = domControls.length;
      const domEvaluated = domControls.filter(c => c.status === 'Completed').length;
      const domCompliant = domControls.filter(c => c.complianceStatus === 'Compliant').length;
      const domNa = domControls.filter(c => c.complianceStatus === 'Not Applicable').length;
      const domApplicable = domTotal - domNa;
      const pct = domApplicable > 0
        ? Math.round((domCompliant / domApplicable) * 100)
        : (domCompliant === domTotal && domTotal > 0 ? 100 : 0);
      return {
        name: dom,
        total: domTotal,
        evaluated: domEvaluated,
        compliant: domCompliant,
        applicable: domApplicable,
        percentage: pct,
      };
    });
    setDomainProgress(progressData);
  }, [controls]);

  // Prioritized Action Required items:
  // 1) Rejected evidence needing re-upload, 2) Open Non-Compliant / Partially Compliant findings, 3) Missing evidence
  const actionRequiredItems = [];
  controls.forEach((c) => {
    const hasRejected = (c.evidenceFiles || []).some((f) => f.status === 'Rejected');
    const compStatus = String(c.complianceStatus || '').trim();
    const isNonCompliant = compStatus === 'Non-Compliant';
    const isPartial = compStatus === 'Partially Compliant';

    if (hasRejected) {
      actionRequiredItems.push({
        control: c,
        priority: 1,
        reason: 'Revision Needed',
        pillBg: '#FEF2F2',
        pillColor: '#B91C1C',
        pillBorder: '#FECACA',
        targetUrl: `/control-details?id=${encodeURIComponent(c.id)}`,
      });
    } else if (isNonCompliant) {
      actionRequiredItems.push({
        control: c,
        priority: 2,
        reason: 'Non-Compliant',
        pillBg: '#FEF2F2',
        pillColor: '#B91C1C',
        pillBorder: '#FECACA',
        targetUrl: `/control-details?id=${encodeURIComponent(c.id)}`,
      });
    } else if (isPartial) {
      actionRequiredItems.push({
        control: c,
        priority: 3,
        reason: 'Partially Compliant',
        pillBg: '#FFFBEB',
        pillColor: '#B45309',
        pillBorder: '#FDE68A',
        targetUrl: `/control-details?id=${encodeURIComponent(c.id)}`,
      });
    } else if (c.status === 'Action Required') {
      actionRequiredItems.push({
        control: c,
        priority: 4,
        reason: 'Evidence Missing',
        pillBg: '#F1F5F9',
        pillColor: '#475569',
        pillBorder: '#CBD5E1',
        targetUrl: `/control-details?id=${encodeURIComponent(c.id)}`,
      });
    }
  });
  actionRequiredItems.sort((a, b) => a.priority - b.priority);
  const visibleActionItems = actionRequiredItems.slice(0, 4);
  const hasOnlyOpenFindings =
    actionRequiredItems.length > 0 && actionRequiredItems.every((i) => i.priority <= 3);
  const actionCount = actionRequiredItems.length;

  // SVG Gauge Offset
  const circumference = 2 * Math.PI * 70; // r=70
  const strokeDashoffset = circumference - (score / 100) * circumference;

  const activeAuditObj = (clientAudits || []).find(
    a => (a.audit_name || `${a.audit_type} Assessment`) === currentAudit
  );
  const dueDate = activeAuditObj?.target_fy || '';
  const activeFrameworkId = controls?.[0]?.framework_id || controls?.[0]?.frameworkId || activeAuditObj?.id;

  useEffect(() => {
    if (!activeFrameworkId) {
      setHasApprovedReport(false);
      return;
    }
    let mounted = true;
    getAuditReports(activeFrameworkId)
      .then((list) => {
        if (!mounted) return;
        const approved = Array.isArray(list) && list.some(
          (r) => String(r.status || '').trim().toLowerCase() === 'approved'
        );
        setHasApprovedReport(approved);
      })
      .catch(() => {
        if (mounted) setHasApprovedReport(false);
      });
    return () => { mounted = false; };
  }, [activeFrameworkId]);

  return (
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">{currentAudit} Dashboard</h1>
          <p className="page-subtitle">Welcome back, client portal overview, audit telemetry, and tasks details.</p>
        </div>
        <div className="page-header-actions">
          <Link to="/audit-status" className="btn btn-secondary">
            <RefreshCw size={16} /> Track Audit Phase
          </Link>
          <Link to="/my-audits" className="btn btn-primary">
            View Requirements
          </Link>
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

      {/* Welcome Banner */}
      <div className="welcome-banner" style={{ background: 'linear-gradient(135deg, #1E293B 0%, #0F172A 100%)', padding: '28px 32px', borderRadius: 'var(--radius-lg)', color: '#FFFFFF', marginBottom: '28px' }}>
        <h2 className="welcome-title" style={{ fontSize: '20px', fontWeight: '700', marginBottom: '8px' }}>{currentUser?.companyName || 'Client'} Compliance Portal</h2>
        <p className="welcome-subtitle" style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: '1.5' }}>
          Your company is currently <span id="welcome-score-text" style={{ fontWeight: '700', color: '#FFFFFF', backgroundColor: 'var(--primary)', padding: '2px 8px', borderRadius: '4px' }}>{score}% compliant</span> with {currentAudit} ({stats.completed} of {stats.total} controls evaluated{stats.nonCompliant > 0 ? `, ${stats.nonCompliant} non-compliant` : ''}{stats.partial > 0 ? `, ${stats.partial} partially compliant` : ''}). There are {actionCount} pending action{actionCount === 1 ? '' : 's'} needing attention.
        </p>
      </div>

      {/* Grid: Compliance circular chart & metric cards */}
      <div className="client-dashboard-top-grid">
        
        {/* Circle Gauge Card */}
        <div className="dashboard-section-card" style={{ marginBottom: 0 }}>
          <div className="section-header">
            <span className="section-title">Compliance Score</span>
          </div>
          <div className="compliance-gauge-card">
            <div className="compliance-gauge-container">
              <svg className="compliance-gauge-svg" viewBox="0 0 160 160">
                <circle className="compliance-gauge-bg" cx="80" cy="80" r="70" />
                <circle 
                  className="compliance-gauge-value" 
                  cx="80" 
                  cy="80" 
                  r="70" 
                  style={{
                    strokeDasharray: circumference,
                    strokeDashoffset: strokeDashoffset
                  }}
                />
              </svg>
              <div className="compliance-gauge-text">
                <span className="compliance-gauge-percentage">{score}%</span>
                <span className="compliance-gauge-label">Compliant</span>
              </div>
            </div>
            <div style={{ textAlign: 'center', fontSize: '12px', color: 'var(--text-secondary)', marginTop: '10px' }}>
              {stats.compliant} of {stats.applicable} applicable compliant • {stats.completed}/{stats.total} evaluated
            </div>
          </div>
        </div>

        {/* Metrics Grid & Domain Progress */}
        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          
          {/* Card Widgets */}
          <div className="metrics-grid" style={{ marginBottom: 0, width: '100%' }}>
            <div className="metric-card" style={{ borderLeft: '4px solid #1E293B' }}>
              <div className="metric-content">
                <span className="metric-label">Total Controls</span>
                <span className="metric-value">{stats.total}</span>
              </div>
              <div className="metric-icon-wrapper">
                <ClipboardList size={24} />
              </div>
            </div>

            <div className="metric-card" style={{ borderLeft: '4px solid #10B981' }}>
              <div className="metric-content">
                <span className="metric-label">Evaluated</span>
                <span className="metric-value">{stats.completed}</span>
                {stats.completed > 0 && (
                  <span style={{ fontSize: '11px', color: 'var(--text-secondary)', marginTop: '2px', display: 'block' }}>
                    {stats.compliant} compliant{stats.nonCompliant + stats.partial > 0 ? ` · ${stats.nonCompliant + stats.partial} issues` : ''}
                  </span>
                )}
              </div>
              <div className="metric-icon-wrapper" style={{ backgroundColor: '#E6F4EA', color: '#137333' }}>
                <CheckCircle size={24} />
              </div>
            </div>

            <div className="metric-card" style={{ borderLeft: '4px solid #1A73E8' }}>
              <div className="metric-content">
                <span className="metric-label">In Progress</span>
                <span className="metric-value">{stats.inprogress}</span>
              </div>
              <div className="metric-icon-wrapper" style={{ backgroundColor: '#E8F0FE', color: '#1A73E8' }}>
                <RefreshCw size={24} />
              </div>
            </div>

            <div className="metric-card" style={{ borderLeft: '4px solid var(--primary)' }}>
              <div className="metric-content">
                <span className="metric-label">Action Required</span>
                <span className="metric-value">{actionCount}</span>
              </div>
              <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
                <AlertTriangle size={24} />
              </div>
            </div>
          </div>

          {/* Domain Progress bars */}
          <div className="dashboard-section-card" style={{ marginBottom: 0, marginTop: '20px', padding: '20px' }}>
            <h3 className="section-title" style={{ marginBottom: '16px' }}>Compliance by Security Domain</h3>
            <div className="progress-cards-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
              {domainProgress.map(dom => (
                <div key={dom.name} style={{ border: '1px solid var(--border-color)', padding: '12px 16px', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', fontWeight: '600', color: 'var(--text-secondary)', marginBottom: '8px' }}>
                    <span>{dom.name}</span>
                    <span>{dom.percentage}%</span>
                  </div>
                  <div className="progress-bar-track" style={{ height: '6px' }}>
                    <div className="progress-bar-fill" style={{ width: `${dom.percentage}%`, height: '100%' }}></div>
                  </div>
                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '6px' }}>
                    {dom.compliant} of {dom.applicable} compliant • {dom.evaluated}/{dom.total} evaluated
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

      {/* Risk Rating Heatmap (header only until all controls for a framework are evaluated) */}
      <RiskHeatmap
        allControls={allControls}
        assignedAudits={assignedAudits}
        currentAudit={currentAudit}
        onSelectAudit={switchAudit}
      />

      {/* Grid: Timeline activities feed & Action Required checklists */}
      <div className="dashboard-grid">
        
        {/* Left Column: Recent Activity feed */}
        <div>
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Recent Activity</span>
              <Link to="/findings" style={{ fontSize: '13px', color: 'var(--primary)', textDecoration: 'none', fontWeight: '600' }}>
                Auditor Findings &rarr;
              </Link>
            </div>
            <div style={{ padding: '20px 24px' }}>
              {activities.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '20px 8px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                  No recent activity recorded yet in this session.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', position: 'relative', paddingLeft: '22px' }}>
                  <div style={{ position: 'absolute', left: '6px', top: '6px', bottom: '6px', width: '2px', backgroundColor: '#E2E8F0' }} />
                  {activities.slice(0, 10).map((act) => {
                    const kind = String(act.type || 'System').toLowerCase();
                    const dotColor = kind === 'document' ? '#2563EB' : kind === 'system' ? '#10B981' : 'var(--primary)';
                    const pillBg = kind === 'document' ? '#EFF6FF' : kind === 'system' ? '#ECFDF5' : '#FEF2F2';
                    const pillColor = kind === 'document' ? '#1D4ED8' : kind === 'system' ? '#047857' : '#B91C1C';
                    const dateStr = new Date(act.timestamp).toLocaleDateString();
                    const timeStr = new Date(act.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                    return (
                      <div key={act.id} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span
                          style={{
                            position: 'absolute',
                            left: '-21px',
                            top: '5px',
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            backgroundColor: dotColor,
                            border: '2px solid #FFFFFF',
                            boxShadow: '0 0 0 1px #CBD5E1',
                          }}
                        />
                        <span style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)', lineHeight: '1.45' }}>
                          {act.message}
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          <span
                            style={{
                              backgroundColor: pillBg,
                              color: pillColor,
                              padding: '1px 7px',
                              borderRadius: '4px',
                              fontSize: '10.5px',
                              fontWeight: '700',
                              textTransform: 'uppercase',
                              letterSpacing: '0.3px',
                            }}
                          >
                            {act.type || 'System'}
                          </span>
                          <span>{dateStr} • {timeStr}</span>
                          <span>•</span>
                          <span style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{act.user}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Action items list & warnings */}
        <div>
          {/* Action Required list */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Action Required Checklist</span>
              <span style={{ fontSize: '12px', color: actionCount > 0 ? 'var(--primary)' : '#137333', fontWeight: '600' }}>
                {actionCount > 0 ? `${actionCount} Item${actionCount === 1 ? '' : 's'}` : 'All Clear'}
              </span>
            </div>
            <div style={{ padding: '18px 20px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {visibleActionItems.map(({ control: item, reason, pillBg, pillColor, pillBorder, targetUrl }) => {
                  const shortTitle = item.reportDesc || item.name || 'Control Requirement';
                  const ruleLabel = item.standard || item.controlCode || 'Control';
                  return (
                    <Link
                      key={item.id}
                      to={targetUrl}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '14px',
                        border: '1px solid var(--border-color)',
                        backgroundColor: '#FFFFFF',
                        padding: '12px 14px',
                        borderRadius: 'var(--radius-md)',
                        textDecoration: 'none',
                        transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                          <code
                            style={{
                              fontSize: '11.5px',
                              fontWeight: '700',
                              color: 'var(--primary)',
                              backgroundColor: 'var(--primary-light)',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              fontFamily: 'monospace',
                            }}
                          >
                            {ruleLabel}
                          </code>
                          <span
                            style={{
                              fontSize: '10.5px',
                              fontWeight: '700',
                              color: pillColor,
                              backgroundColor: pillBg,
                              border: `1px solid ${pillBorder}`,
                              padding: '2px 7px',
                              borderRadius: '999px',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {reason}
                          </span>
                          {item.domain && (
                            <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: '500' }}>
                              {item.domain}
                            </span>
                          )}
                        </div>
                        <div
                          title={item.name}
                          style={{
                            fontSize: '13px',
                            fontWeight: '600',
                            color: 'var(--text-primary)',
                            lineHeight: '1.4',
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {shortTitle}
                        </div>
                      </div>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          flexShrink: 0,
                          fontSize: '12px',
                          fontWeight: '600',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <span>Open</span>
                        <ArrowRight size={15} />
                      </div>
                    </Link>
                  );
                })}
                {actionCount > visibleActionItems.length && (
                  <Link
                    to={hasOnlyOpenFindings ? '/findings' : '/my-audits'}
                    state={hasOnlyOpenFindings ? undefined : { viewMode: 'controls' }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      marginTop: '4px',
                      padding: '8px 12px',
                      borderRadius: 'var(--radius-md)',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid var(--border-color)',
                      color: 'var(--primary)',
                      fontSize: '12.5px',
                      fontWeight: '600',
                      textDecoration: 'none',
                    }}
                  >
                    <span>View all {actionCount} action items</span>
                    <ArrowRight size={14} />
                  </Link>
                )}
                {actionCount === 0 && (
                  <div style={{ textAlign: 'center', padding: '18px 12px', color: 'var(--text-secondary)', fontSize: '13px' }}>
                    <CheckCircle size={22} style={{ color: '#10B981', marginBottom: '6px' }} />
                    <div>No missing evidence or open findings right now.</div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Stage-Aware Audit Readiness / Report Release Notice */}
          {(() => {
            const allEvaluated = stats.total > 0 && stats.completed === stats.total;
            const openIssues = stats.nonCompliant + stats.partial;

            if (hasApprovedReport) {
              return (
                <div className="dashboard-section-card" style={{ borderLeft: '4px solid #10B981', backgroundColor: '#ECFDF5', marginBottom: 0 }}>
                  <div style={{ padding: '16px 20px' }}>
                    <h4 style={{ color: '#065F46', fontSize: '14px', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShieldCheck size={16} /> Final Report Released
                    </h4>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: '1.45', margin: 0 }}>
                      Your <strong>{currentAudit}</strong>{dueDate ? ` (${dueDate})` : ''} report has received final approval from CyberAries.{' '}
                      <Link to="/final-report" style={{ color: '#065F46', fontWeight: '700', textDecoration: 'underline' }}>Download it here</Link>.
                      {openIssues > 0 && (
                        <> {openIssues} observation{openIssues === 1 ? '' : 's'} remain open for remediation in <Link to="/findings" style={{ color: '#065F46', fontWeight: '700' }}>Findings</Link>.</>
                      )}
                    </p>
                  </div>
                </div>
              );
            }

            if (allEvaluated) {
              return (
                <div className="dashboard-section-card" style={{ borderLeft: '4px solid #2563EB', backgroundColor: '#EFF6FF', marginBottom: 0 }}>
                  <div style={{ padding: '16px 20px' }}>
                    <h4 style={{ color: '#1D4ED8', fontSize: '14px', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Clock size={16} /> Awaiting Final Report Approval
                    </h4>
                    <p style={{ fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: '1.45', margin: 0 }}>
                      All <strong>{stats.total}</strong> controls for {currentAudit}{dueDate ? ` (${dueDate})` : ''} have been evaluated. CyberAries Admin is reviewing the final report for release.
                      {openIssues > 0 && (
                        <> {openIssues} observation{openIssues === 1 ? '' : 's'} are flagged in <Link to="/findings" style={{ color: '#1D4ED8', fontWeight: '700' }}>Findings</Link>.</>
                      )}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <div className="dashboard-section-card" style={{ borderLeft: '4px solid var(--primary)', backgroundColor: 'var(--primary-light)', marginBottom: 0 }}>
                <div style={{ padding: '16px 20px' }}>
                  <h4 style={{ color: 'var(--primary)', fontSize: '14px', fontWeight: '700', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <ShieldAlert size={16} /> Audit Readiness Notice
                  </h4>
                  <p style={{ fontSize: '12.5px', color: 'var(--text-primary)', lineHeight: '1.4', margin: 0 }}>
                    {dueDate
                      ? <>Your {currentAudit} audit target window is <span style={{ fontWeight: '700' }}>{dueDate}</span>. Evidence submission is required for all controls before the final report can be released.</>
                      : <>Complete evidence submission for all controls under {currentAudit} so CyberAries can finalize and release the compliance report.</>}
                  </p>
                </div>
              </div>
            );
          })()}
        </div>

      </div>
    </div>
  );
}
