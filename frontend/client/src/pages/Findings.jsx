import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useClient } from '../context/ClientContext';
import { AlertCircle, CheckCircle, Clock, ArrowRight, FileWarning, ShieldAlert } from 'lucide-react';

export default function Findings() {
  const { findings, currentAudit, switchAudit, assignedAudits } = useClient();
  const [selectedFindingId, setSelectedFindingId] = useState('');

  useEffect(() => {
    if (findings.length > 0) {
      if (!findings.some(f => f.id === selectedFindingId)) {
        setSelectedFindingId(findings[0].id);
      }
    } else {
      setSelectedFindingId('');
    }
  }, [findings, selectedFindingId]);

  const activeFinding = findings.find(f => f.id === selectedFindingId);

  return (
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Auditor Observations & Feedback</h1>
          <p className="page-subtitle">Review auditor observations, rejected evidence feedback, and corrective action recommendations.</p>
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

      {/* Two-Column Findings View */}
      <div className="findings-main-grid">
        {/* Left Side: Live Findings List */}
        <div className="dashboard-section-card" style={{ padding: '16px', marginBottom: 0 }}>
          <h3 className="section-title" style={{ fontSize: '14px', marginBottom: '12px', paddingLeft: '4px' }}>
            Reported Controls ({findings.length})
          </h3>

          {findings.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13px' }}>
              <CheckCircle size={28} style={{ color: '#10B981', marginBottom: '8px' }} />
              <div>No open auditor findings or rejected evidence items for {currentAudit || 'this audit'}.</div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {findings.map(finding => {
                const isActive = finding.id === selectedFindingId;
                return (
                  <button
                    key={finding.id}
                    onClick={() => setSelectedFindingId(finding.id)}
                    style={{
                      display: 'block',
                      textAlign: 'left',
                      padding: '12px 14px',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid',
                      borderColor: isActive ? 'rgba(229,57,53,0.3)' : 'var(--border-color)',
                      backgroundColor: isActive ? 'var(--primary-light)' : '#FFFFFF',
                      color: isActive ? 'var(--primary)' : 'var(--text-primary)',
                      cursor: 'pointer'
                    }}
                  >
                    <span style={{ fontSize: '12px', fontWeight: '700', display: 'block' }}>{finding.controlName}</span>
                    <span style={{ fontSize: '12px', fontWeight: '500', display: 'block', marginTop: '3px', color: 'var(--text-secondary)' }}>
                      {finding.type}
                    </span>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginTop: '6px', fontSize: '11px', color: isActive ? 'var(--primary)' : 'var(--text-secondary)' }}>
                      {finding.status === 'Resolved' ? (
                        <>
                          <CheckCircle size={11} style={{ color: '#10B981' }} />
                          <span style={{ color: '#137333' }}>Resolved</span>
                        </>
                      ) : (
                        <>
                          <Clock size={11} />
                          <span>{finding.status}</span>
                        </>
                      )}
                      {finding.rejectedFiles?.length > 0 && (
                        <span style={{ color: '#B91C1C', fontWeight: '600' }}>
                          • {finding.rejectedFiles.length} rejected file{finding.rejectedFiles.length === 1 ? '' : 's'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side: Selected Finding Details */}
        {activeFinding ? (
          <div className="finding-card" style={{ display: 'flex', flexDirection: 'column', padding: '24px', gap: '20px' }}>
            <div className="finding-card-header" style={{ padding: 0, borderBottom: '1px solid var(--border-color)', paddingBottom: '16px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--primary)', marginBottom: '4px' }}>
                  {activeFinding.type}
                </div>
                <h2 style={{ fontSize: '17px', fontWeight: '700', color: 'var(--text-primary)', margin: 0 }}>
                  {activeFinding.controlName}
                </h2>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="badge badge-pending">Severity: {activeFinding.severity}</span>
                <span className={`badge ${activeFinding.status === 'Resolved' ? 'badge-completed' : 'badge-action-required'}`}>
                  {activeFinding.status}
                </span>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {activeFinding.rejectedFiles?.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {activeFinding.rejectedFiles.map((rf) => (
                    <div
                      key={rf.id}
                      style={{
                        padding: '12px 14px',
                        backgroundColor: '#FEF2F2',
                        border: '1px solid #FECACA',
                        borderRadius: '8px',
                        fontSize: '13px',
                        color: '#991B1B',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                        <FileWarning size={16} />
                        <span>Rejected Deliverable: <strong>{rf.name}</strong></span>
                      </div>
                      <div style={{ paddingLeft: '24px', color: '#7F1D1D', fontSize: '12.5px', lineHeight: '1.5' }}>
                        {rf.feedback}
                        {rf.date ? <span style={{ color: '#B91C1C', marginLeft: '8px' }}>({rf.date})</span> : null}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {activeFinding.description && (
                <div style={{ backgroundColor: 'var(--bg-main)', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Auditor Feedback / Observation
                  </div>
                  <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', margin: 0 }}>
                    {activeFinding.description}
                  </p>
                </div>
              )}

              {activeFinding.recommendation && (
                <div style={{ backgroundColor: '#F8FAFC', padding: '16px', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-secondary)', textTransform: 'uppercase', marginBottom: '6px' }}>
                    Recommended Corrective Action {activeFinding.remediationDays ? `(SLA: ${activeFinding.remediationDays} Days)` : ''}
                  </div>
                  <p style={{ fontSize: '13.5px', color: 'var(--text-primary)', lineHeight: '1.6', margin: 0 }}>
                    {activeFinding.recommendation}
                  </p>
                </div>
              )}

              {activeFinding.date && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Recorded on: {activeFinding.date}
                </div>
              )}
            </div>

            <div style={{ marginTop: 'auto', paddingTop: '12px', borderTop: '1px solid var(--border-color)', display: 'flex', justifyContent: 'flex-end' }}>
              <Link
                to={`/control-details?id=${encodeURIComponent(activeFinding.controlId)}`}
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', textDecoration: 'none' }}
              >
                <ShieldAlert size={15} /> Open Control & Upload Evidence <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        ) : (
          <div className="finding-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '380px', color: 'var(--text-secondary)', fontSize: '14px' }}>
            <AlertCircle size={32} style={{ marginBottom: '12px', color: 'var(--text-muted)' }} />
            <span>{findings.length === 0 ? 'All controls are clear of rejected evidence or open observations.' : 'Select a finding item to view details.'}</span>
          </div>
        )}
      </div>
    </div>
  );
}
