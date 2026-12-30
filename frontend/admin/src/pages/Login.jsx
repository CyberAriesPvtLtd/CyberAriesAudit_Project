import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import logo from '../assets/cyberaries-logo.png';
import { LogIn, ShieldAlert, User, Lock, Eye, EyeOff, Clock } from 'lucide-react';

export default function Login() {
  const { loginAdmin } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');

  useEffect(() => {
    const storedMsg = sessionStorage.getItem('admin_session_expired_message');
    const isExpiredParam =
      (location.search && location.search.includes('expired=1')) ||
      (window.location.hash && window.location.hash.includes('expired=1'));
    if (storedMsg) {
      setSessionExpiredMsg(storedMsg);
      sessionStorage.removeItem('admin_session_expired_message');
    } else if (isExpiredParam) {
      setSessionExpiredMsg('Your admin session has expired. Please log in again to continue.');
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSessionExpiredMsg('');

    if (!username || !password) {
      setError('Please enter both username and password.');
      return;
    }

    setSubmitting(true);
    const result = await loginAdmin(username, password);
    setSubmitting(false);

    if (result.success) {
      if (result.mustChangePassword) {
        navigate('/settings', { state: { forcePasswordChange: true } });
      } else {
        navigate('/dashboard');
      }
    } else {
      setError(result.error || 'Invalid credentials.');
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        <div className="auth-logo-container">
          <img src={logo} alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <h2 className="auth-card-title">Admin Portal</h2>
          <p className="auth-card-subtitle">Manage compliance standards, companies, and auditor registry.</p>
        </div>

        {sessionExpiredMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 14px',
            fontSize: '13px',
            marginBottom: '16px',
            backgroundColor: '#FEF3C7',
            border: '1px solid #FDE68A',
            color: '#92400E',
            borderRadius: '8px',
            lineHeight: '1.4'
          }}>
            <Clock size={16} style={{ flexShrink: 0, color: '#B45309' }} />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {error && (
          <div className="error-message" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', fontSize: '13px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px' }}>
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="auth-input-group">
            <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B' }}>Username or Email</label>
            <div className="auth-input-wrapper">
              <input
                type="text"
                className="auth-input-field"
                placeholder="admin"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
              <User size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group" style={{ marginBottom: '24px' }}>
            <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B' }}>Password</label>
            <div className="auth-input-wrapper">
              <input
                type={showPassword ? 'text' : 'password'}
                className="auth-input-field"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <Lock size={16} className="auth-input-icon" />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-btn-primary" disabled={submitting}>
            <LogIn size={18} /> {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
