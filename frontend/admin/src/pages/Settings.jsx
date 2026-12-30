import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import api from '../services/api';
import { Settings as SettingsIcon, User, ShieldCheck, Save, Lock, AlertCircle } from 'lucide-react';

export default function Settings() {
  const { currentUser, settings, updateSettings, updateCurrentUserProfile } = useApp();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(
    location.state?.forcePasswordChange ? 'profile' : 'general'
  );
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [generalForm, setGeneralForm] = useState(settings.general);
  const [profileForm, setProfileForm] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    username: currentUser?.username || '',
    role: currentUser?.role || 'admin',
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setGeneralForm(settings.general);
  }, [settings.general]);

  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        name: currentUser.name || '',
        email: currentUser.email || '',
        username: currentUser.username || '',
        role: currentUser.role || 'admin',
      });
    }
  }, [currentUser]);

  const showNotification = (message) => {
    setErrorMsg('');
    setSuccessMsg(message);
    setTimeout(() => setSuccessMsg(''), 3500);
  };

  const handleGeneralSubmit = (e) => {
    e.preventDefault();
    updateSettings('general', generalForm);
    showNotification('Display preferences updated.');
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.id) return;
    setErrorMsg('');
    setSavingProfile(true);
    try {
      const updated = await api.updateUser(currentUser.id, {
        name: profileForm.name,
        email: profileForm.email,
      });
      updateCurrentUserProfile(updated);
      showNotification('Administrator profile updated in database.');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.id) return;
    setErrorMsg('');
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    if (passwordForm.newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await api.changePassword(
        currentUser.id,
        passwordForm.currentPassword,
        passwordForm.newPassword
      );
      updateCurrentUserProfile({ mustChangePassword: res.must_change_password ?? false });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      showNotification('Password updated successfully.');
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const rolePermissionsList = [
    { role: 'Administrator', access: 'Full platform access: companies, users, rulebook Excel upload, audit creation & control assignment', key: 'admin' },
    { role: 'Auditor', access: 'Assigned audits & controls, evidence approval/rejection, AI synthesis, evaluations & DOCX report generation', key: 'auditor' },
    { role: 'Client', access: 'Company-scoped audits, MinIO evidence upload/management & approved DOCX report download', key: 'client' },
  ];

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">System Settings</h1>
          <p className="page-subtitle">Manage administrator account, password security, preferences, and RBAC overview.</p>
        </div>
      </div>

      {location.state?.forcePasswordChange && (
        <div style={{ backgroundColor: '#FEF3C7', border: '1px solid #FDE68A', color: '#92400E', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '14px', marginBottom: '20px', fontWeight: '500' }}>
          Please update your temporary password before continuing.
        </div>
      )}

      {successMsg && (
        <div style={{ backgroundColor: '#ECFDF5', border: '1px solid #10B981', color: '#047857', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '14.5px', marginBottom: '24px', fontWeight: '500' }}>
          {successMsg}
        </div>
      )}

      {errorMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', padding: '12px 16px', borderRadius: 'var(--radius-md)', fontSize: '14px', marginBottom: '24px' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="settings-layout">
        <div className="settings-nav">
          <button
            className={`settings-nav-item ${activeTab === 'general' ? 'active' : ''}`}
            onClick={() => setActiveTab('general')}
          >
            <SettingsIcon size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            General
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'profile' ? 'active' : ''}`}
            onClick={() => setActiveTab('profile')}
          >
            <User size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            Profile & Security
          </button>

          <button
            className={`settings-nav-item ${activeTab === 'permissions' ? 'active' : ''}`}
            onClick={() => setActiveTab('permissions')}
          >
            <ShieldCheck size={16} style={{ marginRight: '8px', verticalAlign: 'middle' }} />
            Role Permissions
          </button>
        </div>

        <div className="settings-pane">
          {activeTab === 'general' && (
            <form onSubmit={handleGeneralSubmit}>
              <h3 className="settings-pane-title">Display Preferences</h3>

              <div className="form-group">
                <label className="form-label">Platform Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={generalForm.platformName}
                  onChange={(e) => setGeneralForm({ ...generalForm, platformName: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">System Tagline</label>
                <input
                  type="text"
                  className="form-input"
                  value={generalForm.tagline}
                  onChange={(e) => setGeneralForm({ ...generalForm, tagline: e.target.value })}
                  required
                />
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Default Timezone</label>
                  <select
                    className="form-input"
                    value={generalForm.timezone}
                    onChange={(e) => setGeneralForm({ ...generalForm, timezone: e.target.value })}
                  >
                    <option value="UTC/GMT +5:30">UTC/GMT +5:30</option>
                    <option value="UTC/GMT Z">UTC/GMT Z</option>
                    <option value="EST (New York)">EST (New York)</option>
                    <option value="PST (Los Angeles)">PST (Los Angeles)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Date Format</label>
                  <select
                    className="form-input"
                    value={generalForm.dateFormat}
                    onChange={(e) => setGeneralForm({ ...generalForm, dateFormat: e.target.value })}
                  >
                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                    <option value="DD-MM-YYYY">DD-MM-YYYY</option>
                  </select>
                </div>
              </div>

              <button type="submit" className="btn btn-primary" style={{ marginTop: '12px' }}>
                <Save size={16} /> Save Preferences
              </button>
            </form>
          )}

          {activeTab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '32px' }}>
              <form onSubmit={handleProfileSubmit}>
                <h3 className="settings-pane-title">Administrator Profile Details</h3>

                <div className="form-group">
                  <label className="form-label">Full Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={profileForm.name}
                    onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Work Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={profileForm.email}
                    onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Username</label>
                    <input
                      type="text"
                      className="form-input"
                      value={profileForm.username}
                      disabled
                      style={{ backgroundColor: 'var(--bg-main)', cursor: 'not-allowed' }}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Role</label>
                    <input
                      type="text"
                      className="form-input"
                      value={profileForm.role}
                      disabled
                      style={{ backgroundColor: 'var(--bg-main)', cursor: 'not-allowed' }}
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: '8px' }} disabled={savingProfile}>
                  <Save size={16} /> {savingProfile ? 'Saving...' : 'Update Profile'}
                </button>
              </form>

              <form onSubmit={handlePasswordSubmit} style={{ borderTop: '1px solid var(--border-color)', paddingTop: '24px' }}>
                <h3 className="settings-pane-title">Change Password</h3>

                <div className="form-group">
                  <label className="form-label">Current Password</label>
                  <input
                    type="password"
                    className="form-input"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">New Password</label>
                    <input
                      type="password"
                      className="form-input"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Confirm New Password</label>
                    <input
                      type="password"
                      className="form-input"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <button type="submit" className="btn btn-primary" style={{ marginTop: '8px' }} disabled={savingPassword}>
                  <Lock size={16} /> {savingPassword ? 'Updating...' : 'Change Password'}
                </button>
              </form>
            </div>
          )}

          {activeTab === 'permissions' && (
            <div>
              <h3 className="settings-pane-title">RBAC Role Matrix</h3>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)', marginBottom: '24px' }}>
                Backend API access is enforced per authenticated JWT role and company/framework assignment.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {rolePermissionsList.map((item) => (
                  <div
                    key={item.key}
                    style={{
                      border: '1px solid var(--border-color)',
                      borderRadius: 'var(--radius-md)',
                      padding: '16px 20px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '16px',
                      backgroundColor: item.key === 'admin' ? 'var(--bg-hover)' : '#FFFFFF',
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: '700', fontSize: '15px', display: 'block', color: 'var(--text-primary)' }}>{item.role}</span>
                      <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{item.access}</span>
                    </div>
                    <span
                      className={`badge ${item.key === 'admin' ? 'badge-active' : item.key === 'auditor' ? 'badge-in_progress' : 'badge-suspended'}`}
                      style={{ fontSize: '11px', flexShrink: 0 }}
                    >
                      {item.key === 'admin' ? 'Full Access' : item.key === 'auditor' ? 'Audit Access' : 'Client Access'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
