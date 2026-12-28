import React from 'react';
import { useNavigate } from 'react-router-dom';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';
import { ClipboardList, Clock, CheckCircle, Activity, Calendar, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
  const navigate = useNavigate();
  const {
    assignedClients,
    clientAuditsMapping,
    selectedClient,
    selectedAudit,
    activeAuditData,
    auditsData,
    user
  } = useAuth();

  const totalClients = assignedClients.length;
  const totalAudits = Object.values(clientAuditsMapping).reduce((acc, curr) => acc + curr.length, 0);
  const pendingReviews = activeAuditData.stats.pending;
  const completedReviews = activeAuditData.stats.completed;

  const statCards = [
    { title: 'Assigned Clients', value: String(totalClients), icon: <Users size={24} />, color: 'var(--primary)', bg: 'var(--primary-light)' },
    { title: 'Assigned Audits', value: String(totalAudits), icon: <ClipboardList size={24} />, color: '#1A73E8', bg: '#E8F0FE' },
    { title: 'Pending Reviews', value: String(pendingReviews), icon: <Clock size={24} />, color: '#B06000', bg: '#FEF7E0' },
    { title: 'Completed Reviews', value: String(completedReviews), icon: <CheckCircle size={24} />, color: '#137333', bg: '#E6F4EA' },
  ];

  // Build real activity feed from live workspace evidence, evaluations, and reports
  const recentActivity = [
    ...(activeAuditData.evidence || []).slice(0, 3).map((ev, idx) => ({
      id: `ev-${ev.id || idx}`,
      action: `${ev.client || selectedClient || 'Client'} evidence "${ev.fileName}" (${ev.controlId}) — ${ev.status}`,
      time: ev.date || 'Submitted'
    })),
    ...(activeAuditData.controls || [])
      .filter(c => c.evaluated_at || c.compliance_status)
      .slice(0, 3)
      .map((c, idx) => ({
        id: `ctrl-${c.id || idx}`,
        action: `Evaluated ${(c.control?.framework_rules || []).join(', ') || c.control?.control_id || c.control_id} as ${c.compliance_status || c.status}`,
        time: c.evaluated_at ? new Date(c.evaluated_at).toLocaleDateString() : 'Updated'
      })),
    ...(activeAuditData.reports || []).slice(0, 2).map((r, idx) => ({
      id: `rep-${r.id || idx}`,
      action: `Report ${r.file_name || r.name || 'DOCX'} (${r.status || 'Generated'})`,
      time: r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Generated'
    }))
  ].slice(0, 5);

  // Build assigned engagements summary from real assigned clients/frameworks
  const engagementRows = [];
  assignedClients.forEach(client => {
    (clientAuditsMapping[client] || []).forEach(auditName => {
      const details = auditsData[client]?.[auditName];
      const total = details?.stats?.assigned || 0;
      const done = details?.stats?.completed || 0;
      const pending = Math.max(0, total - done);
      engagementRows.push({
        id: `${client}-${auditName}`,
        audit: `${client} — ${auditName}`,
        due: `${done}/${total} controls completed (${pending} remaining)`,
        urgent: pending > 0
      });
    });
  });

  const pieData = [
    { name: 'Compliant / Completed', value: activeAuditData.stats.completed, color: '#137333' },
    { name: 'Pending Review', value: activeAuditData.stats.pending, color: '#B06000' },
    { name: 'Under AI Review', value: activeAuditData.stats.aiReview, color: '#C5221F' },
    {
      name: 'In Progress / Open',
      value: Math.max(0, activeAuditData.stats.assigned - activeAuditData.stats.completed - activeAuditData.stats.pending - activeAuditData.stats.aiReview),
      color: 'var(--text-muted)'
    },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Welcome, {user?.name || 'Auditor'}</h1>
          <p className="page-subtitle">
            {selectedClient
              ? `Active workspace: ${selectedClient} — ${selectedAudit}`
              : 'Here is a live summary of your assigned compliance engagements.'}
          </p>
        </div>
      </div>

      {/* Metrics Cards Grid */}
      <div className="metrics-grid">
        {statCards.map((stat, index) => (
          <div className="metric-card" key={index} style={{ borderLeft: `4px solid ${stat.color}` }}>
            <div className="metric-content">
              <span className="metric-label">{stat.title}</span>
              <span className="metric-value">{stat.value}</span>
            </div>
            <div className="metric-icon-wrapper" style={{ backgroundColor: stat.bg, color: stat.color }}>
              {stat.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Dashboard Section Grid */}
      <div className="dashboard-grid">
        <div className="dashboard-section-card">
          <div className="section-header">
            <span className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Activity size={18} className="text-secondary" /> Recent Activity
            </span>
            <button
              className="btn btn-secondary"
              style={{ padding: '4px 8px', fontSize: '12px' }}
              onClick={() => navigate('/evidence-review')}
            >
              View All
            </button>
          </div>
          <div style={{ padding: '24px' }}>
            {recentActivity.length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                No evidence uploads or evaluations recorded yet for the selected audit.
              </p>
            ) : (
              <div className="timeline-list">
                {recentActivity.map(activity => (
                  <div className="timeline-item system" key={activity.id}>
                    <span className="timeline-marker" style={{ backgroundColor: 'var(--primary)' }}></span>
                    <div className="timeline-content">
                      <span className="timeline-message">{activity.action}</span>
                      <div className="timeline-meta">
                        <span className="timeline-time">{activity.time}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-section-card">
          <div className="section-header">
            <span className="section-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Calendar size={18} className="text-secondary" /> Assigned Audits Summary
            </span>
            <button
              className="btn btn-secondary"
              style={{ padding: '4px 8px', fontSize: '12px' }}
              onClick={() => navigate('/assigned-audits')}
            >
              View All
            </button>
          </div>
          <div style={{ padding: '20px 24px' }}>
            {engagementRows.length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)', margin: 0 }}>
                No audit frameworks are currently assigned to your account.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {engagementRows.slice(0, 5).map((item, idx) => (
                  <div key={item.id} style={{ display: 'flex', alignItems: 'center', gap: '12px', borderBottom: idx < Math.min(engagementRows.length, 5) - 1 ? '1px solid #F1F5F9' : 'none', paddingBottom: '10px' }}>
                    <div style={{ flexGrow: 1 }}>
                      <div style={{ fontSize: '13.5px', fontWeight: '600', color: 'var(--text-primary)' }}>
                        {item.audit}
                      </div>
                      <div style={{ fontSize: '11.5px', color: item.urgent ? 'var(--primary)' : 'var(--text-secondary)', fontWeight: item.urgent ? '600' : '400' }}>
                        {item.due}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="dashboard-section-card">
          <div className="section-header">
            <span className="section-title">Audit Status Overview</span>
          </div>
          <div style={{ padding: '24px' }}>
            <div className="chart-container" style={{ display: 'flex', alignItems: 'center' }}>
              <div className="chart-wrapper" style={{ position: 'relative', width: '160px', height: '160px' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      innerRadius={50}
                      outerRadius={70}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
                <div className="chart-center-text">
                  <span className="chart-total">{activeAuditData.stats.assigned}</span>
                  <span className="chart-label">Total Controls</span>
                </div>
              </div>
              <div className="chart-legend" style={{ flex: 1, paddingLeft: '24px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {pieData.map((entry, index) => (
                  <div className="legend-item" key={index} style={{ display: 'flex', alignItems: 'center', fontSize: '13px' }}>
                    <span className="legend-color" style={{ backgroundColor: entry.color, width: '10px', height: '10px', borderRadius: '50%', marginRight: '8px', display: 'inline-block' }}></span>
                    <span className="legend-name" style={{ flex: 1, color: 'var(--text-secondary)' }}>{entry.name}</span>
                    <span className="legend-value" style={{ fontWeight: 600 }}>{entry.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="dashboard-section-card">
          <div className="section-header">
            <span className="section-title">Workspace Metrics</span>
          </div>
          <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>Controls Completed</span>
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>{completedReviews}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>Evidence Items Uploaded</span>
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>{(activeAuditData.evidence || []).length}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 16px', backgroundColor: 'var(--bg-hover)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <span style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>Overall Completion Rate</span>
              <span style={{ fontSize: '15px', fontWeight: 600, color: 'var(--text-primary)' }}>{activeAuditData.progress.score}%</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
