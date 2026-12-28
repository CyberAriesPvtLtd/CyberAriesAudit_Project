import React, { useState } from 'react';
import { useClient } from '../context/ClientContext';
import { Settings as SettingsIcon, ShieldCheck, Save } from 'lucide-react';

export default function Settings() {
  const { settings, updatePreferences, currentUser, currentAudit, assignedAudits } = useClient();
  const [activeTab, setActiveTab] = useState('preferences');

  // Preference Form states
  const [timezone, setTimezone] = useState(settings.timezone || 'UTC/GMT +5:30');
  const [dateFormat, setDateFormat] = useState(settings.dateFormat || 'YYYY-MM-DD');
  const [sessionTimeout, setSessionTimeout] = useState(settings.sessionTimeout || '60 minutes');
  const [alertsEnabled, setAlertsEnabled] = useState(settings.alertsEnabled !== false);
  const [weeklyDigest, setWeeklyDigest] = useState(settings.weeklyDigest === true);

  // Alert Success
  const [successMsg, setSuccessMsg] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setSuccessMsg('');

    updatePreferences({
      timezone,
      dateFormat,
      sessionTimeout,
      alertsEnabled,
      weeklyDigest
    });

    setSuccessMsg('Portal preferences saved successfully.');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  return (
    <div className="page-container">
      {/* Page Header */}
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Portal Preferences & Policies</h1>
          <p className="page-subtitle">Configure timezone details, alerts settings, and review assigned auditors info.</p>
        </div>
      </div>

      {/* Success alert Banner */}
      {successMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#ECFDF5', border: '1px solid #10B981', color: '#047857', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '14.5px', marginBottom: '24px', fontWeight: '500' }}>
          <ShieldCheck size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Layout Split Grid */}
      <div className="settings-layout">
        
        {/* Left Side: Tabs Nav */}
        <div className="settings-nav">
          <button 
            className={`settings-nav-item ${activeTab === 'preferences' ? 'active' : ''}`}
            onClick={() => setActiveTab('preferences')}
          >
            <SettingsIcon size={16} style={{ marginRight: '8px' }} /> Preferences
          </button>
          
          <button 
            className={`settings-nav-item ${activeTab === 'auditor' ? 'active' : ''}`}
            onClick={() => setActiveTab('auditor')}
          >
            <ShieldCheck size={16} style={{ marginRight: '8px' }} /> Engagement Details
          </button>
        </div>

        {/* Right Side: Tab Panes */}
        <div className="settings-pane">
          
          {activeTab === 'preferences' ? (
            /* Tab 1: Preferences Form */
            <div id="pane-preferences">
              <h3 className="settings-pane-title">Client Portal Preferences</h3>
              
              <form onSubmit={handleSubmit}>
                <div className="form-group">
                  <label className="form-label">Default Timezone</label>
                  <select 
                    id="settings-timezone" 
                    className="form-input"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  >
                    <option value="UTC/GMT +5:30">UTC/GMT +5:30 (India Standard Time)</option>
                    <option value="UTC/GMT Z">UTC/GMT Z (Greenwich Mean Time)</option>
                    <option value="EST (New York)">EST (New York Time)</option>
                    <option value="PST (Los Angeles)">PST (Los Angeles Time)</option>
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">System Date Format</label>
                    <select 
                      id="settings-dateformat" 
                      className="form-input"
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value)}
                    >
                      <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                      <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Session Timeout</label>
                    <select 
                      id="settings-timeout" 
                      className="form-input"
                      value={sessionTimeout}
                      onChange={(e) => setSessionTimeout(e.target.value)}
                    >
                      <option value="15 minutes">15 minutes</option>
                      <option value="30 minutes">30 minutes</option>
                      <option value="60 minutes">60 minutes</option>
                      <option value="240 minutes">240 minutes</option>
                    </select>
                  </div>
                </div>

                <h4 style={{ fontSize: '13px', fontWeight: '700', textTransform: 'uppercase', color: 'var(--text-secondary)', marginTop: '20px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px', letterSpacing: '0.5px' }}>
                  Alert Toggles
                </h4>
                
                <div className="form-group">
                  <label className="checkbox-container" style={{ marginBottom: '12px' }}>
                    <input 
                      type="checkbox" 
                      checked={alertsEnabled}
                      onChange={(e) => setAlertsEnabled(e.target.checked)}
                    />
                    <span>Enable instant email reminders on auditor comments/replies</span>
                  </label>
                </div>

                <div className="form-group">
                  <label className="checkbox-container">
                    <input 
                      type="checkbox" 
                      checked={weeklyDigest}
                      onChange={(e) => setWeeklyDigest(e.target.checked)}
                    />
                    <span>Enable weekly digest summaries of audit milestones progress</span>
                  </label>
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: '12px' }}>
                  <Save size={16} /> Save Preferences
                </button>
              </form>
            </div>
          ) : (
            /* Tab 2: Engagement Details */
            <div id="pane-auditor">
              <h3 className="settings-pane-title">Active Engagement Overview</h3>

              <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginBottom: '24px', lineHeight: 1.5 }}>
                Your organization's compliance workspace is managed through CyberAries GRC. Contact your CyberAries administrator if you require scope or user changes.
              </p>

              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', fontSize: '13.5px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Client Organization</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{currentUser?.companyName || '—'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', fontSize: '13.5px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Active Audit Framework</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{currentAudit || '—'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color)', paddingBottom: '10px', fontSize: '13.5px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Assigned Frameworks Count</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{assignedAudits?.length || 0}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '4px', fontSize: '13.5px' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Assurance Platform</span>
                  <strong style={{ color: 'var(--text-primary)' }}>CyberAries Audit &amp; Assurance</strong>
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
