import React, { useState, useMemo } from 'react';
import { Bell, User, LogOut, Menu, Upload, Cpu, FileText, Settings } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

const TopNavbar = ({ onToggleSidebar }) => {
  const { 
    user, 
    logout, 
    assignedClients, 
    clientAuditsMapping, 
    selectedClient, 
    selectedAudit,
    activeAuditData,
    switchClient, 
    switchAudit 
  } = useAuth();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const nameInitial = user?.name ? user.name.charAt(0).toUpperCase() : 'A';

  const recentNotifications = useMemo(() => {
    const list = [];
    (activeAuditData?.evidence || []).slice(0, 3).forEach((ev, idx) => {
      list.push({
        id: `ev-${ev.id || idx}`,
        title: `Evidence ${ev.status || 'Uploaded'}`,
        desc: `${ev.fileName} (${ev.controlId})`,
        time: ev.date || '',
        icon: <Upload size={14} />,
        color: 'var(--primary)'
      });
    });
    (activeAuditData?.controls || [])
      .filter(c => c.ai_notes)
      .slice(0, 2)
      .forEach((c, idx) => {
        list.push({
          id: `ai-${c.id || idx}`,
          title: 'AI evaluation note ready',
          desc: `${(c.control?.framework_rules || []).join(', ') || c.control?.control_id || c.control_id}`,
          time: c.evaluated_at ? new Date(c.evaluated_at).toLocaleDateString() : '',
          icon: <Cpu size={14} />,
          color: 'var(--status-green-text)'
        });
      });
    (activeAuditData?.reports || []).slice(0, 2).forEach((r, idx) => {
      list.push({
        id: `rep-${r.id || idx}`,
        title: 'Audit report entry',
        desc: r.file_name || r.name || 'Generated DOCX Report',
        time: r.created_at ? new Date(r.created_at).toLocaleDateString() : '',
        icon: <FileText size={14} />,
        color: 'var(--text-primary)'
      });
    });
    return list.slice(0, 5);
  }, [activeAuditData]);

  return (
    <header className="top-navigation">
      {/* Left Section: Mobile Drawer Toggle */}
      <div className="top-nav-left" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <button 
          className="hamburger-menu-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle Navigation Sidebar"
        >
          <Menu size={22} />
        </button>
      </div>

      {/* Center Section: Active Workspace Summary */}
      <div className="top-nav-center" />

      {/* Right Section: Notifications & User Profile */}
      <div className="top-nav-right" style={{ display: 'flex', alignItems: 'center' }}>
        {/* Workspace Switchers */}
        <div className="workspace-switchers-container" style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: '16px' }}>
          {/* Client Selector */}
          <select
            className="table-filter-select"
            style={{ 
              padding: '6px 24px 6px 12px', 
              fontSize: '12.5px', 
              fontWeight: '600', 
              minWidth: '150px', 
              cursor: 'pointer', 
              borderRadius: 'var(--radius-md)', 
              border: '1px solid var(--border-color)',
              backgroundColor: '#FFFFFF',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-sm)'
            }}
            value={selectedClient}
            onChange={(e) => switchClient(e.target.value)}
          >
            {assignedClients.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Audit Selector */}
          <select
            className="table-filter-select"
            style={{ 
              padding: '6px 24px 6px 12px', 
              fontSize: '12.5px', 
              fontWeight: '600', 
              minWidth: '140px', 
              cursor: 'pointer', 
              borderRadius: 'var(--radius-md)', 
              border: '1px solid var(--border-color)',
              backgroundColor: '#FFFFFF',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-sm)'
            }}
            value={selectedAudit}
            onChange={(e) => switchAudit(e.target.value)}
          >
            {(clientAuditsMapping[selectedClient] || []).map(a => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>
        {/* Notifications Icon with Dropdown */}
        <div style={{ position: 'relative' }}>
          <button 
            className="nav-icon-button"
            onClick={() => {
              setShowNotifications(!showNotifications);
              setShowProfileMenu(false);
            }}
          >
            <Bell size={20} />
            {recentNotifications.length > 0 && <span className="notification-badge"></span>}
          </button>

          {showNotifications && (
            <div 
              style={{
                position: 'absolute',
                right: 0,
                top: '100%',
                marginTop: '8px',
                width: '320px',
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 200,
                padding: '16px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                <span style={{ fontWeight: 600, fontSize: '14px' }}>Notifications</span>
                <span style={{ fontSize: '11px', color: 'var(--primary)', cursor: 'pointer' }} onClick={() => navigate('/notifications')}>View all</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {recentNotifications.length === 0 ? (
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', padding: '8px 0' }}>
                    No recent activity for this workspace.
                  </div>
                ) : (
                  recentNotifications.map(notif => (
                    <div key={notif.id} style={{ display: 'flex', gap: '8px', fontSize: '12px', paddingBottom: '8px', borderBottom: '1px solid #F1F5F9' }}>
                      <div style={{ color: notif.color, marginTop: '2px' }}>
                        {notif.icon}
                      </div>
                      <div>
                        <div style={{ color: 'var(--text-primary)', fontWeight: '500' }}>{notif.title}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{notif.desc}</div>
                        {notif.time && <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{notif.time}</div>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Profile Dropdown */}
        <div style={{ position: 'relative' }}>
          <button 
            className="profile-trigger"
            onClick={() => {
              setShowProfileMenu(!showProfileMenu);
              setShowNotifications(false);
            }}
          >
            <div className="profile-avatar">
              {nameInitial}
            </div>
            <div className="profile-info">
              <span className="profile-name">{user?.name || 'Auditor'}</span>
              <span className="profile-role">{(user?.role || 'auditor').toUpperCase()}</span>
            </div>
          </button>

          {showProfileMenu && (
            <div 
              style={{
                position: 'absolute',
                right: 0,
                top: '100%',
                marginTop: '8px',
                width: '200px',
                backgroundColor: '#FFFFFF',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                zIndex: 200,
                overflow: 'hidden'
              }}
            >
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border-color)', fontSize: '13px' }}>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{user?.email || user?.username || ''}</div>
                <div style={{ color: 'var(--text-secondary)', fontSize: '11px' }}>Compliance Auditor</div>
              </div>
              <button 
                onClick={() => {
                  setShowProfileMenu(false);
                  navigate('/profile');
                }}
                className="actions-dropdown-item"
                style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}
              >
                <User size={14} /> View Profile
              </button>
              <button 
                onClick={() => {
                  setShowProfileMenu(false);
                  navigate('/settings');
                }}
                className="actions-dropdown-item"
                style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}
              >
                <Settings size={14} /> Profile Settings
              </button>
              <button 
                onClick={handleLogout}
                className="actions-dropdown-item"
                style={{ padding: '10px 16px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', borderTop: '1px solid var(--border-color)', width: '100%' }}
              >
                <LogOut size={14} /> Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default TopNavbar;
