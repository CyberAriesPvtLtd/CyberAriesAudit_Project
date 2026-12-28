import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';

const Profile = () => {
  const { user, logout, clientAuditsMapping } = useAuth();
  const navigate = useNavigate();

  const [showPwdForm, setShowPwdForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwdStatus, setPwdStatus] = useState({ type: '', message: '' });
  const [isSavingPwd, setIsSavingPwd] = useState(false);

  const initials = (user?.name || user?.username || 'A')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');

  const totalAuditsCount = Object.values(clientAuditsMapping || {}).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwdStatus({ type: '', message: '' });
    if (newPassword.length < 6) {
      setPwdStatus({ type: 'error', message: 'New password must be at least 6 characters.' });
      return;
    }
    setIsSavingPwd(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setPwdStatus({ type: 'success', message: 'Password updated successfully.' });
      setCurrentPassword('');
      setNewPassword('');
      setShowPwdForm(false);
    } catch (err) {
      setPwdStatus({
        type: 'error',
        message: err.response?.data?.detail || 'Failed to update password.'
      });
    } finally {
      setIsSavingPwd(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="page-container">
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <h1 className="page-title">Profile</h1>
      </div>
      <div className="card" style={{ maxWidth: '600px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '24px', marginBottom: '32px' }}>
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: '#ffe4e6', color: 'var(--primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '28px', fontWeight: 700 }}>
            {initials || 'A'}
          </div>
          <div>
            <h2 style={{ fontSize: '20px', fontWeight: 600, color: 'var(--text-main)', marginBottom: '4px' }}>
              {user?.name || user?.username || 'Auditor'}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '14px', textTransform: 'capitalize' }}>
              {user?.role || 'auditor'} Account
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>Email</label>
            <input
              type="text"
              value={user?.email || ''}
              readOnly
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', color: 'var(--text-secondary)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>Username</label>
            <input
              type="text"
              value={user?.username || ''}
              readOnly
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', color: 'var(--text-secondary)' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>Assigned Audits Count</label>
            <input
              type="text"
              value={`${totalAuditsCount} Active`}
              readOnly
              style={{ width: '100%', padding: '10px 12px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--bg-main)', color: 'var(--text-secondary)' }}
            />
          </div>

          {pwdStatus.message && (
            <div style={{
              padding: '10px 12px',
              borderRadius: '6px',
              fontSize: '13px',
              backgroundColor: pwdStatus.type === 'success' ? '#E6F4EA' : '#FCE8E6',
              color: pwdStatus.type === 'success' ? '#137333' : '#C5221F'
            }}>
              {pwdStatus.message}
            </div>
          )}

          {showPwdForm && (
            <form onSubmit={handlePasswordChange} style={{ display: 'flex', flexDirection: 'column', gap: '12px', padding: '16px', backgroundColor: 'var(--bg-main)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <input
                type="password"
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border-color)', borderRadius: '6px' }}
              />
              <input
                type="password"
                placeholder="New password (min 6 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                style={{ width: '100%', padding: '9px 12px', border: '1px solid var(--border-color)', borderRadius: '6px' }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="submit" className="btn btn-primary" disabled={isSavingPwd}>
                  {isSavingPwd ? 'Updating...' : 'Update Password'}
                </button>
                <button type="button" className="btn btn-secondary" onClick={() => setShowPwdForm(false)}>
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div style={{ marginTop: '8px', display: 'flex', gap: '12px' }}>
            <button className="btn btn-outline" onClick={() => setShowPwdForm(prev => !prev)}>
              Change Password
            </button>
            <button className="btn btn-danger" onClick={handleLogout}>
              Logout
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Profile;
