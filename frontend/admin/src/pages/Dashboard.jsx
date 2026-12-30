import React from 'react';
import { useApp } from '../context/AppContext';
import { Building2, Users, ShieldAlert, ClipboardList, Activity, ArrowRight, BookOpen } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';

export default function Dashboard() {
  const { companies, clients, auditors, audits, rulebook, activities } = useApp();
  const navigate = useNavigate();

  const totalClients = clients.length;
  const uniqueFrameworks = new Set(rulebook.map((r) => r.frameworkType).filter(Boolean)).size;
  const totalAssignedAudits = audits.length;
  const activeAuditorsCount = auditors.length;

  const recentAudits = audits.slice(0, 5);
  const pendingAudits = audits.filter((a) => a.status === 'Pending' || a.status === 'In Progress').slice(0, 5);
  const recentClients = clients.slice(0, 5);
  const recentLogs = activities.slice(0, 5);

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Executive Dashboard</h1>
          <p className="page-subtitle">Platform overview, active compliance audits, and auditor assignments.</p>
        </div>
        <div className="page-header-actions">
          <button className="btn btn-secondary" onClick={() => navigate('/system-activity')}>
            <Activity size={16} /> View Activity Logs
          </button>
          <button className="btn btn-primary" onClick={() => navigate('/audit-management')}>
            + Create New Audit
          </button>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ borderLeft: '4px solid #1E293B' }}>
          <div className="metric-content">
            <span className="metric-label">Total Client Users</span>
            <span className="metric-value">{totalClients}</span>
          </div>
          <div className="metric-icon-wrapper">
            <Users size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid var(--primary)' }}>
          <div className="metric-content">
            <span className="metric-label">Available Frameworks</span>
            <span className="metric-value">{uniqueFrameworks}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
            <BookOpen size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid #1A73E8' }}>
          <div className="metric-content">
            <span className="metric-label">Total Assigned Audits</span>
            <span className="metric-value">{totalAssignedAudits}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#E8F0FE', color: '#1A73E8' }}>
            <ClipboardList size={24} />
          </div>
        </div>

        <div className="metric-card" style={{ borderLeft: '4px solid #10B981' }}>
          <div className="metric-content">
            <span className="metric-label">Registered Auditors</span>
            <span className="metric-value">{activeAuditorsCount}</span>
          </div>
          <div className="metric-icon-wrapper" style={{ backgroundColor: '#E6F4EA', color: '#137333' }}>
            <ShieldAlert size={24} />
          </div>
        </div>
      </div>

      {/* Main Dashboard Layout Grid */}
      <div className="dashboard-grid">
        {/* Left Column */}
        <div>
          {/* Recent Audits */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Recent Audits</span>
              <Link to="/audit-management" style={{ fontSize: '13px', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                Manage Audits <ArrowRight size={14} />
              </Link>
            </div>
            <div style={{ padding: '0px' }}>
              <table className="excel-table" style={{ border: 'none', borderRadius: '0' }}>
                <thead>
                  <tr style={{ background: 'transparent' }}>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Audit Name</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Company</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Auditor(s)</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Framework</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Target FY</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentAudits.length === 0 ? (
                    <tr>
                      <td colSpan="6" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                        No audits created yet.
                      </td>
                    </tr>
                  ) : (
                    recentAudits.map((a) => (
                      <tr key={a.id} style={{ cursor: 'pointer' }} onClick={() => navigate(`/audits/${a.id}`)}>
                        <td style={{ fontWeight: '600' }}>{a.auditName || a.id}</td>
                        <td>{a.company}</td>
                        <td>{a.auditors?.length > 0 ? a.auditors.join(', ') : 'Unassigned'}</td>
                        <td>{a.framework}</td>
                        <td>{a.targetFY}</td>
                        <td>
                          <span className={`badge ${a.status === 'Completed' ? 'badge-completed' : a.status === 'Pending' ? 'badge-pending' : 'badge-in_progress'}`}>
                            {a.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending / In Progress Audits */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Active & Pending Audits</span>
              <span style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Control Assignment & Tracking</span>
            </div>
            <div>
              <table className="excel-table">
                <thead>
                  <tr style={{ background: 'transparent' }}>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>ID</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Company</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Auditor(s)</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Category</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingAudits.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                        No active or pending audits currently.
                      </td>
                    </tr>
                  ) : (
                    pendingAudits.map((a) => (
                      <tr key={a.id}>
                        <td style={{ fontWeight: '600' }}>{a.displayId || a.id}</td>
                        <td>{a.company}</td>
                        <td>{a.auditors?.length > 0 ? a.auditors.join(', ') : 'Unassigned'}</td>
                        <td>{a.category || a.framework}</td>
                        <td>
                          <button
                            className="btn btn-secondary"
                            style={{ padding: '4px 8px', fontSize: '12px' }}
                            onClick={() => navigate(`/audits/${a.id}`)}
                          >
                            Manage Controls
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Registered Client Contacts */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Registered Client Contacts</span>
              <Link to="/clients" style={{ fontSize: '13px', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                All Clients <ArrowRight size={14} />
              </Link>
            </div>
            <div>
              <table className="excel-table">
                <thead>
                  <tr style={{ background: 'transparent' }}>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Name</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Company</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Username</th>
                    <th style={{ borderBottom: '1px solid var(--border-color)' }}>Email</th>
                  </tr>
                </thead>
                <tbody>
                  {recentClients.length === 0 ? (
                    <tr>
                      <td colSpan="4" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px' }}>
                        No client users registered yet.
                      </td>
                    </tr>
                  ) : (
                    recentClients.map((c) => (
                      <tr key={c.id}>
                        <td style={{ fontWeight: '500' }}>{c.name}</td>
                        <td>{c.company}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{c.username}</td>
                        <td style={{ color: 'var(--text-secondary)' }}>{c.email}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div>
          {/* Registered Companies Summary */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Registered Companies</span>
              <Link to="/companies" style={{ fontSize: '12px', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
                Manage
              </Link>
            </div>
            <div style={{ padding: '16px 20px' }}>
              {companies.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '20px 0' }}>
                  No companies registered yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {companies.slice(0, 5).map((comp) => {
                    const compAudits = audits.filter((a) => a.companyId === comp.id || a.company === comp.name).length;
                    return (
                      <div key={comp.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', borderBottom: '1px solid #F1F5F9' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ backgroundColor: '#F1F5F9', color: 'var(--text-primary)', padding: '7px', borderRadius: '6px' }}>
                            <Building2 size={16} />
                          </div>
                          <div>
                            <div style={{ fontSize: '13px', fontWeight: '600', color: 'var(--text-primary)' }}>{comp.name}</div>
                            <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{comp.registrationNumber}</div>
                          </div>
                        </div>
                        <span className="badge badge-active" style={{ fontSize: '11px' }}>
                          {compAudits} {compAudits === 1 ? 'Audit' : 'Audits'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* System Activity Feed */}
          <div className="dashboard-section-card">
            <div className="section-header">
              <span className="section-title">Session Activity Timeline</span>
              <Link to="/system-activity" style={{ fontSize: '12px', color: 'var(--primary)', textDecoration: 'none', fontWeight: 600 }}>
                View Logs
              </Link>
            </div>
            <div style={{ padding: '20px 24px' }}>
              {recentLogs.length === 0 ? (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '16px 0' }}>
                  No session activity recorded yet.
                </div>
              ) : (
                <div className="timeline-list">
                  {recentLogs.map((log) => (
                    <div key={log.id} className={`timeline-item ${log.type.toLowerCase()}`}>
                      <span className="timeline-marker"></span>
                      <div className="timeline-content">
                        <span className="timeline-message">{log.message}</span>
                        <div className="timeline-meta">
                          <span className="timeline-time">
                            {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <span>•</span>
                          <span className="timeline-user">{log.user}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
