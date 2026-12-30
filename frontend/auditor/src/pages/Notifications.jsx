import React, { useMemo, useState } from 'react';
import { Upload, Cpu, FileText, AlertTriangle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Notifications = () => {
  const { selectedClient, selectedAudit, activeAuditData } = useAuth();
  const [activeTab, setActiveTab] = useState('all');

  const notifications = useMemo(() => {
    const items = [];

    (activeAuditData?.evidence || []).forEach((ev, idx) => {
      items.push({
        id: `ev-${ev.id || idx}`,
        category: 'evidence',
        title: `Evidence ${ev.status || 'Uploaded'}`,
        desc: `${ev.client || selectedClient || 'Client'} uploaded ${ev.fileName} for ${ev.controlId}`,
        time: ev.date || 'Recent',
        icon: <Upload size={18} />,
        color: 'var(--primary)'
      });
    });

    (activeAuditData?.controls || [])
      .filter(c => c.ai_notes || c.compliance_status === 'Non-Compliant')
      .forEach((c, idx) => {
        const code = (c.control?.framework_rules || []).join(', ') || c.control?.control_id || c.control_id;
        items.push({
          id: `ctrl-${c.id || idx}`,
          category: c.compliance_status === 'Non-Compliant' ? 'important' : 'ai',
          title: c.compliance_status === 'Non-Compliant' ? 'Non-Compliant control flagged' : 'AI note synthesized',
          desc: `${selectedClient || 'Client'} (${selectedAudit || 'Audit'}) — ${code}`,
          time: c.evaluated_at ? new Date(c.evaluated_at).toLocaleDateString() : 'Active',
          icon: c.compliance_status === 'Non-Compliant' ? <AlertTriangle size={18} /> : <Cpu size={18} />,
          color: c.compliance_status === 'Non-Compliant' ? '#C5221F' : '#137333'
        });
      });

    (activeAuditData?.reports || []).forEach((r, idx) => {
      items.push({
        id: `rep-${r.id || idx}`,
        category: 'reports',
        title: 'Audit report record',
        desc: `${r.file_name || r.name || 'DOCX Report'} (${r.status || 'Generated'})`,
        time: r.created_at ? new Date(r.created_at).toLocaleDateString() : 'Generated',
        icon: <FileText size={18} />,
        color: 'var(--text-primary)'
      });
    });

    return items;
  }, [activeAuditData, selectedClient, selectedAudit]);

  const filtered = activeTab === 'all'
    ? notifications
    : notifications.filter(n => n.category === activeTab);

  return (
    <div className="page-container" style={{ maxWidth: '800px', margin: '0 auto' }}>
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <h1 className="page-title">Notifications</h1>
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div style={{ display: 'flex', borderBottom: '1px solid var(--border-color)', padding: '16px 24px', gap: '12px', flexWrap: 'wrap' }}>
          {[
            { key: 'all', label: 'All' },
            { key: 'evidence', label: 'Evidence Uploads' },
            { key: 'important', label: 'Non-Compliant' },
            { key: 'reports', label: 'Reports' }
          ].map(tab => (
            <button
              key={tab.key}
              className={`btn ${activeTab === tab.key ? 'btn-primary' : 'btn-outline'}`}
              style={{ padding: '6px 14px', borderRadius: '6px', border: activeTab === tab.key ? undefined : '1px solid var(--border-color)' }}
              onClick={() => setActiveTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {filtered.length === 0 ? (
            <div style={{ padding: '32px 24px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '13.5px' }}>
              No activity notifications found for the current filter.
            </div>
          ) : (
            filtered.map(notif => (
              <div
                key={notif.id}
                style={{ display: 'flex', padding: '20px 24px', borderBottom: '1px solid var(--border-color)', alignItems: 'flex-start', gap: '16px' }}
              >
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'var(--bg-main)', color: notif.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  {notif.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <h4 style={{ fontSize: '14px', fontWeight: 600, color: 'var(--text-main)' }}>{notif.title}</h4>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{notif.time}</span>
                  </div>
                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{notif.desc}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

export default Notifications;
